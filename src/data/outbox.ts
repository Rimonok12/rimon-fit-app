/**
 * The device queue. Every change is stored on the device first (SQLite in the
 * app, memory in tests), then sent to /api/v1/sync in order, in batches of up
 * to 100. Nothing is dropped: failed sends retry with backoff, when the
 * network comes back and when the app returns to the foreground. A 401
 * pauses sending until the owner signs in again. Ops the server refuses move
 * to a separate "failed" list so they can be inspected.
 *
 * Ops the server has applied are kept (marked applied) until a newer server
 * snapshot is cached, so the screen never loses a set between "sent" and
 * "downloaded again", even across an app restart.
 *
 * Same rules as the web outbox (rimon-fit/src/lib/offline/outbox.ts).
 */
import type { Op } from "@/shared/workout-ops";

export interface QueueRecord {
  seq: number;
  op: Op;
  /** ms timestamp when the server confirmed it, or null while pending */
  appliedAt: number | null;
}

export interface OutboxStorage {
  /** Adds an op (ignored when the op id is already queued). */
  add(op: Op): Promise<void>;
  /** Pending ops, oldest first. */
  pending(limit: number): Promise<QueueRecord[]>;
  /** Every queued op (pending and applied-but-unconfirmed), oldest first. */
  all(): Promise<QueueRecord[]>;
  /** Marks ops applied and moves refused ops to the failed list, in one transaction. */
  settle(applied: number[], rejected: { seq: number; op: Op; error: string }[], now: number): Promise<void>;
  /** Forgets applied ops that a snapshot fetched after `before` already contains. */
  prune(before: number): Promise<void>;
  counts(): Promise<{ pending: number; failed: number }>;
  failed(): Promise<{ op: Op; error: string }[]>;
  clearFailed(): Promise<void>;
  /** Forgets every queued and refused op (another account signed in on this phone, or the account was deleted). */
  clearAll(): Promise<void>;
}

export type SendResult =
  | { kind: "ok"; applied: string[]; rejected: { opId: string; error: string }[] }
  | { kind: "auth" }
  | { kind: "network" };

export type Transport = (ops: Op[]) => Promise<SendResult>;

export interface OutboxStatus {
  pending: number;
  failed: number;
  syncing: boolean;
  online: boolean;
  /** "auth" when the session expired; "network" when offline or the server is down */
  problem: "auth" | "network" | null;
  lastSyncedAt: number | null;
}

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const BATCH = 100;
export const RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000] as const;

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export class Outbox {
  private status: OutboxStatus = { pending: 0, failed: 0, syncing: false, online: true, problem: null, lastSyncedAt: null };
  private listeners = new Set<(s: OutboxStatus) => void>();
  private changeListeners = new Set<() => void>();
  private appliedListeners = new Set<(opIds: string[]) => void>();
  private retryHandle: unknown = null;
  private backoff = 0;
  private flushing: Promise<void> | null = null;
  /** a flush was asked for while one was running: run once more after it */
  private again = false;
  private paused = false;

  constructor(
    private storage: OutboxStorage,
    private transport: Transport,
    private clock: Clock = realClock,
  ) {}

  current(): OutboxStatus {
    return this.status;
  }

  subscribe(listener: (s: OutboxStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  /** Called whenever the queue contents change (new op, applied, refused, pruned). */
  onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  onApplied(listener: (opIds: string[]) => void): () => void {
    this.appliedListeners.add(listener);
    return () => this.appliedListeners.delete(listener);
  }

  private emit(patch: Partial<OutboxStatus>) {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((l) => l(this.status));
  }

  private changed() {
    this.changeListeners.forEach((l) => l());
  }

  async refreshCounts(): Promise<void> {
    this.emit(await this.storage.counts());
  }

  /** Queues an op and starts sending. Resolves once it is safely stored. */
  async enqueue(op: Op): Promise<void> {
    await this.storage.add(op);
    await this.refreshCounts();
    this.changed();
    void this.flush();
  }

  ops(): Promise<QueueRecord[]> {
    return this.storage.all();
  }

  async prune(before: number): Promise<void> {
    await this.storage.prune(before);
    this.changed();
  }

  /** Stops sending after a 401 until resume() (after the next sign-in). */
  isPaused(): boolean {
    return this.paused;
  }

  /** Holds sending (no error shown) until resume(), e.g. until the signed-in account is known. */
  hold(): void {
    this.paused = true;
  }

  /** Drops every queued and refused op. Used when a different account signs in, or after account deletion. */
  async discardAll(): Promise<void> {
    if (this.retryHandle !== null) this.clock.clearTimeout(this.retryHandle);
    this.retryHandle = null;
    await this.storage.clearAll();
    await this.refreshCounts();
    this.changed();
  }

  resume(): void {
    this.paused = false;
    this.backoff = 0;
    this.emit({ problem: null });
    void this.flush();
  }

  setOnline(online: boolean): void {
    const was = this.status.online;
    this.emit({ online, problem: online ? (this.status.problem === "network" ? null : this.status.problem) : this.status.problem ?? "network" });
    if (online && !was) {
      this.backoff = 0;
      void this.flush();
    }
  }

  /** Delay before the next retry, growing with each failure. */
  nextDelay(): number {
    return RETRY_DELAYS[Math.min(this.backoff, RETRY_DELAYS.length - 1)]!;
  }

  private scheduleRetry() {
    if (this.retryHandle !== null) this.clock.clearTimeout(this.retryHandle);
    const delay = this.nextDelay();
    this.backoff++;
    this.retryHandle = this.clock.setTimeout(() => {
      this.retryHandle = null;
      void this.flush();
    }, delay);
  }

  private async sendBatch(): Promise<"done" | "more" | "stop"> {
    const batch = await this.storage.pending(BATCH);
    if (batch.length === 0) return "done";
    let result: SendResult;
    try {
      result = await this.transport(batch.map((b) => b.op));
    } catch {
      result = { kind: "network" };
    }
    if (result.kind === "auth") {
      this.paused = true;
      this.emit({ problem: "auth" });
      return "stop";
    }
    if (result.kind === "network") {
      this.emit({ problem: "network" });
      this.scheduleRetry();
      return "stop";
    }
    const applied = new Set(result.applied);
    const rejected = new Map(result.rejected.map((r) => [r.opId, r.error]));
    await this.storage.settle(
      batch.filter((b) => applied.has(b.op.opId)).map((b) => b.seq),
      batch.filter((b) => !applied.has(b.op.opId) && rejected.has(b.op.opId)).map((b) => ({ seq: b.seq, op: b.op, error: rejected.get(b.op.opId)! })),
      this.clock.now(),
    );
    this.backoff = 0;
    this.emit({ problem: null, lastSyncedAt: this.clock.now() });
    await this.refreshCounts();
    this.changed();
    if (result.applied.length) this.appliedListeners.forEach((l) => l(result.applied));
    // ops neither applied nor refused stay queued; try again later
    if (batch.some((b) => !applied.has(b.op.opId) && !rejected.has(b.op.opId))) {
      this.scheduleRetry();
      return "stop";
    }
    return batch.length === BATCH ? "more" : "done";
  }

  /** Sends everything queued, one batch at a time. Only one flush runs at once. */
  flush(): Promise<void> {
    if (this.paused) return Promise.resolve();
    if (this.flushing) {
      this.again = true;
      return this.flushing;
    }
    const run = async () => {
      this.emit({ syncing: true });
      try {
        for (let i = 0; i < 50; i++) {
          this.again = false;
          const r = await this.sendBatch();
          if (r === "stop") break;
          // ops queued while the last batch was in flight go out right away
          if (r === "done" && !this.again) break;
        }
      } catch {
        this.scheduleRetry();
      } finally {
        this.emit({ syncing: false });
      }
    };
    this.flushing = run().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  failed() {
    return this.storage.failed();
  }

  async clearFailed() {
    await this.storage.clearFailed();
    await this.refreshCounts();
  }

  dispose() {
    if (this.retryHandle !== null) this.clock.clearTimeout(this.retryHandle);
    this.retryHandle = null;
  }
}

/** In-memory storage (tests, and a fallback if SQLite cannot open). */
export class MemoryStorage implements OutboxStorage {
  rows: QueueRecord[] = [];
  failedRows: { op: Op; error: string }[] = [];
  private seq = 0;

  async add(op: Op) {
    if (this.rows.some((r) => r.op.opId === op.opId)) return;
    this.rows.push({ seq: ++this.seq, op, appliedAt: null });
  }
  async pending(limit: number) {
    return this.rows.filter((r) => r.appliedAt === null).slice(0, limit);
  }
  async all() {
    return [...this.rows];
  }
  async settle(applied: number[], rejected: { seq: number; op: Op; error: string }[], now: number) {
    const a = new Set(applied);
    const r = new Set(rejected.map((x) => x.seq));
    this.rows = this.rows.filter((row) => !r.has(row.seq)).map((row) => (a.has(row.seq) ? { ...row, appliedAt: now } : row));
    this.failedRows.push(...rejected.map((x) => ({ op: x.op, error: x.error })));
  }
  async prune(before: number) {
    this.rows = this.rows.filter((r) => r.appliedAt === null || r.appliedAt > before);
  }
  async counts() {
    return { pending: this.rows.filter((r) => r.appliedAt === null).length, failed: this.failedRows.length };
  }
  async failed() {
    return [...this.failedRows];
  }
  async clearFailed() {
    this.failedRows = [];
  }
  async clearAll() {
    this.rows = [];
    this.failedRows = [];
  }
}
