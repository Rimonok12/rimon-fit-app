import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { Op } from "@/shared/workout-ops";
import { BATCH, MemoryStorage, Outbox, RETRY_DELAYS, type Clock, type SendResult } from "./outbox";

function op(n = 0): Op {
  return { opId: randomUUID(), at: new Date(Date.UTC(2026, 11, 19, 6, n)).toISOString(), type: "bodyweight.upsert", data: { date: "2026-12-19", weightKg: 80 + n / 10 } };
}

/** A fake clock: timers run only when the test advances time. */
function fakeClock() {
  let now = 1_000_000;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let id = 0;
  const clock: Clock = {
    now: () => now,
    setTimeout: (fn, ms) => {
      timers.push({ at: now + ms, fn, id: ++id });
      return id;
    },
    clearTimeout: (h) => {
      timers = timers.filter((t) => t.id !== h);
    },
  };
  return {
    clock,
    pendingDelays: () => timers.map((t) => t.at - now),
    async advance(ms: number) {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      for (const t of due) t.fn();
      await new Promise((r) => setTimeout(r, 0));
    },
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("outbox", () => {
  it("sends ops in order and marks them applied (kept until a newer snapshot)", async () => {
    const storage = new MemoryStorage();
    const sent: string[][] = [];
    const box = new Outbox(storage, async (ops) => {
      sent.push(ops.map((o) => o.opId));
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, fakeClock().clock);
    const a = op(1);
    const b = op(2);
    await box.enqueue(a);
    await box.enqueue(b);
    await box.flush();
    await settle();
    expect(sent.flat()).toEqual([a.opId, b.opId]);
    expect(box.current().pending).toBe(0);
    // still visible for replay until pruned by a snapshot fetched after it
    expect((await box.ops()).map((r) => r.op.opId)).toEqual([a.opId, b.opId]);
    const appliedAt = (await box.ops())[0]!.appliedAt!;
    await box.prune(appliedAt - 1);
    expect(await box.ops()).toHaveLength(2);
    await box.prune(appliedAt);
    expect(await box.ops()).toHaveLength(0);
  });

  it("ignores an op queued twice", async () => {
    const storage = new MemoryStorage();
    const box = new Outbox(storage, async () => ({ kind: "network" }), fakeClock().clock);
    const a = op();
    await box.enqueue(a);
    await box.enqueue(a);
    expect((await storage.pending(10)).length).toBe(1);
  });

  it("batches by 100 in queue order", async () => {
    const storage = new MemoryStorage();
    const sizes: number[] = [];
    const box = new Outbox(storage, async (ops) => {
      sizes.push(ops.length);
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, fakeClock().clock);
    for (let i = 0; i < 230; i++) await storage.add(op(i % 50));
    await box.flush();
    expect(sizes).toEqual([BATCH, BATCH, 30]);
    expect((await box.ops()).every((r) => r.appliedAt !== null)).toBe(true);
  });

  it("keeps ops when the network fails and retries with growing delays", async () => {
    const t = fakeClock();
    const storage = new MemoryStorage();
    let calls = 0;
    let online = false;
    const box = new Outbox(storage, async (ops): Promise<SendResult> => {
      calls++;
      return online ? { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] } : { kind: "network" };
    }, t.clock);
    await box.enqueue(op());
    await settle();
    expect(calls).toBe(1);
    expect(box.current().problem).toBe("network");
    expect(t.pendingDelays()).toEqual([RETRY_DELAYS[0]]);
    await t.advance(RETRY_DELAYS[0]);
    expect(calls).toBe(2);
    expect(t.pendingDelays()).toEqual([RETRY_DELAYS[1]]);
    await t.advance(RETRY_DELAYS[1]);
    expect(t.pendingDelays()).toEqual([RETRY_DELAYS[2]]);
    expect(box.current().pending).toBe(1);
    online = true;
    await t.advance(RETRY_DELAYS[2]);
    expect(calls).toBe(4);
    expect(box.current().pending).toBe(0);
    expect(box.current().problem).toBeNull();
    expect(t.pendingDelays()).toEqual([]);
  });

  it("caps the backoff at 60 seconds", async () => {
    const t = fakeClock();
    const box = new Outbox(new MemoryStorage(), async () => ({ kind: "network" }), t.clock);
    await box.enqueue(op());
    await settle();
    for (const d of [...RETRY_DELAYS, 60000, 60000]) {
      expect(t.pendingDelays()).toEqual([d]);
      await t.advance(d);
    }
  });

  it("sends right away when the network comes back", async () => {
    const t = fakeClock();
    const transport = vi.fn(async (ops: Op[]): Promise<SendResult> => ({ kind: "ok", applied: ops.map((o) => o.opId), rejected: [] }));
    const box = new Outbox(new MemoryStorage(), transport, t.clock);
    box.setOnline(false);
    transport.mockResolvedValueOnce({ kind: "network" });
    await box.enqueue(op());
    await settle();
    expect(box.current().pending).toBe(1);
    box.setOnline(true);
    await box.flush();
    expect(box.current().pending).toBe(0);
  });

  it("pauses on 401 without dropping anything, and resumes after sign-in", async () => {
    const t = fakeClock();
    let authed = false;
    const transport = vi.fn(async (ops: Op[]): Promise<SendResult> => (authed ? { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] } : { kind: "auth" }));
    const box = new Outbox(new MemoryStorage(), transport, t.clock);
    await box.enqueue(op(1));
    await settle();
    expect(box.current().problem).toBe("auth");
    expect(box.isPaused()).toBe(true);
    // no retry timer while paused, and new ops wait
    expect(t.pendingDelays()).toEqual([]);
    await box.enqueue(op(2));
    await settle();
    expect(transport).toHaveBeenCalledTimes(1);
    expect(box.current().pending).toBe(2);
    authed = true;
    box.resume();
    await box.flush();
    expect(box.current().pending).toBe(0);
    expect(box.current().problem).toBeNull();
  });

  it("moves refused ops to the failed list and keeps going", async () => {
    const bad = op(1);
    const box = new Outbox(new MemoryStorage(), async (ops) => ({
      kind: "ok",
      applied: ops.filter((o) => o.opId !== bad.opId).map((o) => o.opId),
      rejected: ops.filter((o) => o.opId === bad.opId).map((o) => ({ opId: o.opId, error: "invalid" })),
    }), fakeClock().clock);
    await box.enqueue(bad);
    await box.enqueue(op(2));
    await box.flush();
    expect(box.current()).toMatchObject({ pending: 0, failed: 1 });
    expect((await box.failed())[0]).toEqual({ op: bad, error: "invalid" });
    expect((await box.ops()).map((r) => r.op.opId)).not.toContain(bad.opId);
    await box.clearFailed();
    expect(box.current().failed).toBe(0);
  });

  it("resends the same op ids after a lost response (the server applies each once)", async () => {
    const t = fakeClock();
    const serverApplied = new Set<string>();
    const seen: string[] = [];
    let dropResponse = true;
    const box = new Outbox(new MemoryStorage(), async (ops): Promise<SendResult> => {
      for (const o of ops) {
        seen.push(o.opId);
        serverApplied.add(o.opId);
      }
      if (dropResponse) {
        dropResponse = false;
        return { kind: "network" };
      }
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, t.clock);
    const a = op();
    await box.enqueue(a);
    await settle();
    await t.advance(RETRY_DELAYS[0]);
    expect(seen).toEqual([a.opId, a.opId]);
    expect(serverApplied.size).toBe(1);
    expect(box.current().pending).toBe(0);
  });

  it("runs one flush at a time", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const box = new Outbox(new MemoryStorage(), async (ops) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, fakeClock().clock);
    await Promise.all([box.enqueue(op(1)), box.enqueue(op(2)), box.enqueue(op(3))]);
    await Promise.all([box.flush(), box.flush()]);
    await new Promise((r) => setTimeout(r, 30));
    expect(maxInFlight).toBe(1);
    expect(box.current().pending).toBe(0);
  });

  it("holds sending until the signed-in account is known, without showing an error", async () => {
    const sent: string[] = [];
    const box = new Outbox(new MemoryStorage(), async (ops) => {
      sent.push(...ops.map((o) => o.opId));
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, fakeClock().clock);
    box.hold();
    const a = op(1);
    await box.enqueue(a);
    await box.flush();
    await settle();
    expect(sent).toEqual([]);
    expect(box.current().problem).toBeNull();
    expect(box.current().pending).toBe(1);
    box.resume();
    await settle();
    await settle();
    expect(sent).toEqual([a.opId]);
  });

  it("drops another account's queue (and refused ops) when a different account signs in", async () => {
    const storage = new MemoryStorage();
    const sent: string[] = [];
    const box = new Outbox(storage, async (ops) => {
      sent.push(...ops.map((o) => o.opId));
      return { kind: "ok", applied: ops.map((o) => o.opId), rejected: [] };
    }, fakeClock().clock);
    box.hold();
    await box.enqueue(op(1));
    await box.enqueue(op(2));
    storage.failedRows.push({ op: op(3), error: "pro_required" });
    await box.discardAll();
    expect(box.current().pending).toBe(0);
    expect(box.current().failed).toBe(0);
    expect(await box.ops()).toEqual([]);
    box.resume();
    await settle();
    expect(sent).toEqual([]);
    // new changes after that go out normally
    const b = op(4);
    await box.enqueue(b);
    await settle();
    await settle();
    expect(sent).toEqual([b.opId]);
  });

  it("a daily log refused with pro_required moves to the failed list, the rest is applied", async () => {
    const daily: Op = { opId: randomUUID(), at: new Date().toISOString(), type: "daily.upsert", data: { date: "2026-12-19", kcal: 2000 } };
    const box = new Outbox(new MemoryStorage(), async (ops) => ({
      kind: "ok",
      applied: ops.filter((o) => o.type !== "daily.upsert").map((o) => o.opId),
      rejected: ops.filter((o) => o.type === "daily.upsert").map((o) => ({ opId: o.opId, error: "pro_required" })),
    }), fakeClock().clock);
    await box.enqueue(op(1));
    await box.enqueue(daily);
    await box.flush();
    await settle();
    expect(box.current().pending).toBe(0);
    expect(box.current().failed).toBe(1);
    expect((await box.failed())[0]!.error).toBe("pro_required");
  });
});

