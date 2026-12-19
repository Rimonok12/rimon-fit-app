/**
 * App state in one small external store: sign-in, the cached server
 * snapshot, the device queue and sync status. Screens read it through
 * useApp(selector) and change data only by queueing ops (offline-first) or,
 * for settings, library, templates, measurements and photos, through online
 * API calls followed by a snapshot refresh (same split as the web app).
 */
import * as Crypto from "expo-crypto";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { AppState, type AppStateStatus } from "react-native";
import { useSyncExternalStore } from "react";
import { opSchema, type Op } from "@/shared/workout-ops";
import { derive, type Data } from "@/logic/derive";
import { buildSnapshot, type ExportBody, type PhotoMeta, type Snapshot } from "@/logic/snapshot";
import type { Exercise } from "@/shared/plan";
import { api, onUnauthorized, sendOps, setToken, API_URL, fetchWithTimeout } from "./api";
import { kvDelPrefix, kvGet, kvSet, sqliteStorage } from "./db";
import { Outbox, type OutboxStatus, type QueueRecord } from "./outbox";

const TOKEN_KEY = "rf_token";
const SNAPSHOT_KEY = "snapshot";

export type SignInResult =
  | { ok: true }
  | { ok: false; reason: "pin_not_set" }
  | { ok: false; reason: "locked"; until: string }
  | { ok: false; reason: "wrong_pin"; triesLeft: number }
  | { ok: false; reason: "offline" }
  | { ok: false; reason: "error" };

export interface AppStore {
  booted: boolean;
  signedIn: boolean;
  /** the server refused the token (expired or revoked); queued ops are kept */
  authExpired: boolean;
  snapshot: Snapshot | null;
  loading: boolean;
  loadError: string | null;
  queue: QueueRecord[];
  sync: OutboxStatus;
  data: Data | null;
}

let state: AppStore = {
  booted: false,
  signedIn: false,
  authExpired: false,
  snapshot: null,
  loading: false,
  loadError: null,
  queue: [],
  sync: { pending: 0, failed: 0, syncing: false, online: true, problem: null, lastSyncedAt: null },
  data: null,
};

const listeners = new Set<() => void>();

function set(patch: Partial<AppStore>) {
  const next = { ...state, ...patch };
  if (patch.snapshot !== undefined || patch.queue !== undefined) {
    next.data = next.snapshot ? derive(next.snapshot, next.queue.map((q) => q.op)) : null;
  }
  state = next;
  listeners.forEach((l) => l());
}

export function getState(): AppStore {
  return state;
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useApp<T>(selector: (s: AppStore) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/* ---------------------------------------------------------------- */
/* queue                                                             */
/* ---------------------------------------------------------------- */

export const outbox = new Outbox(sqliteStorage, sendOps);

/** Ops made on this device that are not stored yet (shown right away). */
const inflight = new Map<string, Op>();

async function mergedQueue(): Promise<QueueRecord[]> {
  const rows = await outbox.ops();
  const stored = new Set(rows.map((r) => r.op.opId));
  const extra = [...inflight.values()].filter((o) => !stored.has(o.opId)).map((op, i) => ({ seq: Number.MAX_SAFE_INTEGER - 1000 + i, op, appliedAt: null }));
  return [...rows, ...extra];
}

async function reloadQueue() {
  set({ queue: await mergedQueue() });
}

outbox.onChange(() => void reloadQueue());
outbox.subscribe((s) => {
  if (s !== state.sync) set({ sync: s });
  if (s.problem === "auth" && state.signedIn) void expireSession();
});

export function uuid(): string {
  return Crypto.randomUUID();
}

export const nowIso = () => new Date().toISOString();

type OpInput = { [T in Op["type"]]: { type: T; data: Extract<Op, { type: T }>["data"] } }[Op["type"]];

/** Validates and queues one change. Shows immediately, sends when it can. */
export function dispatch(input: OpInput): boolean {
  const parsed = opSchema.safeParse({ opId: uuid(), at: nowIso(), ...input });
  if (!parsed.success) {
    console.warn("Invalid change, not saved", parsed.error.issues.slice(0, 3));
    return false;
  }
  const op = parsed.data;
  // show it right away; the stored copy takes its place once saved
  inflight.set(op.opId, op);
  set({ queue: [...state.queue, { seq: Number.MAX_SAFE_INTEGER - 1000 + inflight.size, op, appliedAt: null }] });
  void outbox
    .enqueue(op)
    .catch(() => {})
    .finally(() => {
      inflight.delete(op.opId);
      void reloadQueue();
      if (op.type === "session.update" && op.data.status === "done") scheduleRefresh(1500);
    });
  return true;
}

/* ---------------------------------------------------------------- */
/* snapshot                                                          */
/* ---------------------------------------------------------------- */

let refreshing: Promise<boolean> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleRefresh(ms = 800) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void refresh();
  }, ms);
}

/** Downloads a fresh snapshot (after sending what is queued). Returns false when offline. */
export function refresh(): Promise<boolean> {
  if (!state.signedIn) return Promise.resolve(false);
  if (refreshing) return refreshing;
  const run = async () => {
    set({ loading: true });
    await outbox.flush();
    const startedAt = Date.now();
    const [exp, lib, photos] = await Promise.all([
      api<ExportBody>("/export?format=json", { timeoutMs: 45000 }),
      api<{ exercises: Exercise[] }>("/exercises"),
      api<{ photos: PhotoMeta[] }>("/photos"),
    ]);
    if (!exp.ok || !lib.ok || !photos.ok) {
      const offline = [exp, lib, photos].some((r) => !r.ok && r.status === 0);
      set({ loading: false, loadError: offline ? "offline" : "server" });
      return false;
    }
    try {
      const snapshot = buildSnapshot(exp.data, lib.data.exercises, photos.data.photos, startedAt);
      await kvSet(SNAPSHOT_KEY, snapshot);
      await outbox.prune(startedAt);
      set({ snapshot, loading: false, loadError: null, queue: await mergedQueue() });
      return true;
    } catch {
      set({ loading: false, loadError: "server" });
      return false;
    }
  };
  refreshing = run().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/* ---------------------------------------------------------------- */
/* sign-in                                                           */
/* ---------------------------------------------------------------- */

export async function signIn(pin: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetchWithTimeout(`${API_URL}/api/v1/auth/token`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ pin }),
    });
  } catch {
    return { ok: false, reason: "offline" };
  }
  const body = (await res.json().catch(() => ({}))) as { token?: string; error?: string; triesLeft?: number; until?: string };
  if (res.ok && body.token) {
    await SecureStore.setItemAsync(TOKEN_KEY, body.token);
    setToken(body.token);
    set({ signedIn: true, authExpired: false });
    outbox.resume();
    void refresh();
    return { ok: true };
  }
  if (body.error === "pin_not_set") return { ok: false, reason: "pin_not_set" };
  if (body.error === "locked" && body.until) return { ok: false, reason: "locked", until: body.until };
  if (body.error === "wrong_pin") return { ok: false, reason: "wrong_pin", triesLeft: body.triesLeft ?? 0 };
  return { ok: false, reason: "error" };
}

/** Token refused by the server: back to the PIN pad, keep every queued op. */
async function expireSession() {
  setToken(null);
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  set({ signedIn: false, authExpired: true });
}

onUnauthorized(() => void expireSession());

/** Signs out: revokes the token on the server (best effort) and clears cached data. Queued ops stay. */
export async function signOut(): Promise<void> {
  await api("/auth/logout", { method: "POST", timeoutMs: 6000 }).catch(() => {});
  setToken(null);
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  await kvDelPrefix(SNAPSHOT_KEY);
  await kvDelPrefix("drafts:");
  await kvDelPrefix("rest");
  set({ signedIn: false, authExpired: false, snapshot: null });
}

/* ---------------------------------------------------------------- */
/* boot and triggers                                                 */
/* ---------------------------------------------------------------- */

let lastForegroundRefresh = 0;

/** Loads the token, the cached snapshot and the queue. Works with no signal. */
export async function boot(): Promise<void> {
  const [token, snapshot] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY).catch(() => null), kvGet<Snapshot>(SNAPSHOT_KEY)]);
  setToken(token);
  await outbox.refreshCounts();
  set({ booted: true, signedIn: !!token, snapshot: token ? snapshot : null, queue: await mergedQueue() });

  try {
    const net = await Network.getNetworkStateAsync();
    outbox.setOnline(net.isInternetReachable !== false && net.isConnected !== false);
  } catch {}
  Network.addNetworkStateListener((s) => {
    const online = s.isInternetReachable !== false && s.isConnected !== false;
    const was = state.sync.online;
    outbox.setOnline(online);
    if (online && !was) {
      void outbox.flush();
      if (state.signedIn) scheduleRefresh(1200);
    }
  });
  AppState.addEventListener("change", (s: AppStateStatus) => {
    if (s !== "active" || !state.signedIn) return;
    void outbox.flush();
    if (Date.now() - lastForegroundRefresh > 60_000) {
      lastForegroundRefresh = Date.now();
      scheduleRefresh(300);
    }
  });

  if (token) {
    lastForegroundRefresh = Date.now();
    void outbox.flush();
    void refresh();
  }
}

/** For screens: the derived data, or null while the first download runs. */
export function useData(): Data | null {
  return useApp((s) => s.data);
}
