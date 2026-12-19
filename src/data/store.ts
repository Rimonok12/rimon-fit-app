/**
 * App state in one small external store: sign-in, the account and its plan,
 * the language, the cached server snapshot, the device queue, sync status,
 * the update check and the upgrade sheet. Screens read it through
 * useApp(selector) and change data only by queueing ops (offline-first) or,
 * for settings, the split, library, templates, measurements, photos and
 * payments, through online API calls followed by a snapshot refresh (same
 * split as the web app).
 */
import * as Crypto from "expo-crypto";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { AppState, type AppStateStatus } from "react-native";
import { useSyncExternalStore } from "react";
import { APP_VERSION } from "@/config/brand";
import { DEFAULT_LANG, isLang, type Lang } from "@/i18n/core";
import type { ProFeature } from "@/shared/entitlements";
import type { OnboardingInput } from "@/shared/onboarding";
import type { Exercise } from "@/shared/plan";
import { opSchema, type Op } from "@/shared/workout-ops";
import { mayUpsell, needsOnboarding, planChanged, planOf, type Account } from "@/logic/account";
import { derive, type Data } from "@/logic/derive";
import { readRequestAnswer, readVerifyAnswer, type RequestCodeResult, type VerifyCodeResult } from "@/logic/sign-in";
import { buildSnapshot, type PhotoMeta, type Snapshot, type SnapshotBody } from "@/logic/snapshot";
import { readVersionInfo, shouldCheck, shouldShowSheet, updateState, type Dismissal, type UpdateState, type VersionInfo } from "@/logic/update";
import { api, onProRequired, onUnauthorized, sendOps, setToken, API_URL, fetchWithTimeout } from "./api";
import { kvDelPrefix, kvDelSync, kvGet, kvGetSync, kvSet, kvSetSync, sqliteStorage } from "./db";
import { Outbox, type OutboxStatus, type QueueRecord } from "./outbox";

// storage keys (the token key keeps its first name so nothing has to migrate)
const TOKEN_KEY = "rf_token";
const SNAPSHOT_KEY = "snapshot";
const ACCOUNT_KEY = "account";
const LAST_ACCOUNT_KEY = "account:last-id";
const LANG_KEY = "lang";
/** a language picked on this phone that the server has not stored yet */
const LANG_DIRTY_KEY = "lang:dirty";
const UPDATE_KEY = "update:last";
const UPDATE_DISMISS_KEY = "update:dismissed";
const PAY_CONFIG_KEY = "pay:config";

export type { RequestCodeResult, VerifyCodeResult } from "@/logic/sign-in";

export interface PayPlan {
  id: "month" | "year";
  days: number;
  price: number;
  perMonth: number;
}

export interface PayConfig {
  plans: PayPlan[];
  prices: { month: number; year: number };
  yearlySavingPct: number;
  bkashNumber: string;
  qrImage: string;
  methods: ("bkash" | "qr")[];
  ready: boolean;
  trialDays: number;
  refundDays: number;
}

export interface OnboardingSummary {
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number; bmr: number; tdee: number; age: number; weightKg: number };
  split: Snapshot["split"];
  restDays: number[];
  first: { dayType: string; variant: "A" | "B"; dayNumber?: number; items: { exerciseId: string; sets: number; group: string | null }[] };
}

export interface AppStore {
  booted: boolean;
  signedIn: boolean;
  /** the server refused the token (expired or revoked); queued ops are kept */
  authExpired: boolean;
  /** the signed-in account from /me (or the cached copy when offline) */
  account: Account | null;
  /** onboarding answered; the summary screen stays until "Start training" */
  onboardingSummary: OnboardingSummary | null;
  lang: Lang;
  snapshot: Snapshot | null;
  loading: boolean;
  loadError: string | null;
  queue: QueueRecord[];
  sync: OutboxStatus;
  data: Data | null;
  update: UpdateState;
  updateSheet: boolean;
  upgrade: { open: boolean; feature?: ProFeature };
  payConfig: PayConfig | null;
}

function initialLang(): Lang {
  const v = kvGetSync<string>(LANG_KEY);
  return isLang(v) ? v : DEFAULT_LANG;
}

let state: AppStore = {
  booted: false,
  signedIn: false,
  authExpired: false,
  account: null,
  onboardingSummary: null,
  lang: initialLang(),
  snapshot: null,
  loading: false,
  loadError: null,
  queue: [],
  sync: { pending: 0, failed: 0, syncing: false, online: true, problem: null, lastSyncedAt: null },
  data: null,
  update: { kind: "none" },
  updateSheet: false,
  upgrade: { open: false },
  payConfig: kvGetSync<PayConfig>(PAY_CONFIG_KEY),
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
/* account, plan and language                                        */
/* ---------------------------------------------------------------- */

/** The plan right now (recomputed from the cached expiry dates). */
export function usePlan() {
  const account = useApp((s) => s.account);
  return planOf(account);
}

/** Pro open for this feature? (The owner: always.) */
export function useCan(feature: ProFeature): boolean {
  return usePlan().entitlements[feature];
}

function setAccount(account: Account | null) {
  const prev = state.account;
  set({ account });
  void kvSet(ACCOUNT_KEY, account).catch(() => {});
  if (account) void kvSet(LAST_ACCOUNT_KEY, account.id).catch(() => {});
  // the snapshot is cut to the plan: a new plan (Pro approved, trial over) needs a fresh one
  if (prev && account && planChanged(prev, account) && !needsOnboarding(account)) scheduleRefresh(200);
}

async function pushLanguage(lang: Lang): Promise<boolean> {
  const r = await api("/me", { method: "PATCH", body: { language: lang }, timeoutMs: 8000 });
  if (r.ok) {
    await kvSet(LANG_DIRTY_KEY, null).catch(() => {});
    if (state.account) set({ account: { ...state.account, language: lang } });
  }
  return r.ok;
}

/**
 * The language: a choice made on this phone and not stored on the server yet
 * wins (and is sent); otherwise the account's language from /me; a new
 * account without one gets the phone's language (Bangla by default).
 */
async function reconcileLanguage(serverLang: Lang | null) {
  const dirty = await kvGet<Lang>(LANG_DIRTY_KEY);
  if (isLang(dirty)) {
    if (dirty !== state.lang) applyLang(dirty);
    await pushLanguage(dirty);
    return;
  }
  if (!serverLang) {
    await pushLanguage(state.lang);
    return;
  }
  if (serverLang !== state.lang) applyLang(serverLang);
}

function applyLang(lang: Lang) {
  try {
    kvSetSync(LANG_KEY, lang);
  } catch {}
  set({ lang });
}

/** বাংলা ⇄ English from a toggle: saved on the phone at once and on the account (now, or after the next sign-in). */
export function setLang(lang: Lang) {
  applyLang(lang);
  try {
    kvSetSync(LANG_DIRTY_KEY, lang);
  } catch {}
  if (state.signedIn) void pushLanguage(lang);
}

let meLoading: Promise<Account | null> | null = null;
let lastMeAt = 0;

/** GET /api/v1/me: role, plan, expiry, entitlements, language. Returns null when it could not be read. */
export function refreshMe(): Promise<Account | null> {
  if (!state.signedIn) return Promise.resolve(null);
  if (meLoading) return meLoading;
  meLoading = (async () => {
    const r = await api<{ account: Account }>("/me", { timeoutMs: 12000 });
    if (!r.ok || !r.data?.account) return null;
    lastMeAt = Date.now();
    setAccount(r.data.account);
    void reconcileLanguage(r.data.account.language);
    return r.data.account;
  })().finally(() => {
    meLoading = null;
  });
  return meLoading;
}

/* ---------------------------------------------------------------- */
/* upgrade sheet                                                     */
/* ---------------------------------------------------------------- */

/** Opens the upgrade sheet (a lock was tapped, or an API answered 402). Never for the owner. */
export function openUpgrade(feature?: ProFeature) {
  if (!state.signedIn || !mayUpsell(planOf(state.account))) return;
  set({ upgrade: { open: true, feature } });
  void loadPayConfig();
}

export function closeUpgrade() {
  set({ upgrade: { open: false } });
}

onProRequired((feature) => {
  openUpgrade(feature);
  // the server knows better than the cached plan: read it again
  void refreshMe();
});

/** GET /api/v1/payments/config (plans, prices, bKash number, QR), cached on the phone. */
export async function loadPayConfig(): Promise<PayConfig | null> {
  const r = await api<PayConfig>("/payments/config", { timeoutMs: 12000 });
  if (!r.ok) return state.payConfig;
  set({ payConfig: r.data });
  void kvSet(PAY_CONFIG_KEY, r.data).catch(() => {});
  return r.data;
}

/* ---------------------------------------------------------------- */
/* update check                                                      */
/* ---------------------------------------------------------------- */

let updateChecking = false;

function applyUpdateInfo(info: VersionInfo | null) {
  const update = updateState(APP_VERSION.code, info);
  const dismissed = kvGetSync<Dismissal>(UPDATE_DISMISS_KEY);
  set({ update, updateSheet: shouldShowSheet(update, dismissed, Date.now()) });
}

/** GET /api/v1/app/version: always on launch, then at most every 6 hours when the app comes back. */
export async function checkUpdate(force = false): Promise<void> {
  if (updateChecking) return;
  const last = await kvGet<{ at: number; info: VersionInfo | null }>(UPDATE_KEY);
  if (!shouldCheck(last?.at ?? null, Date.now(), force)) return;
  updateChecking = true;
  try {
    const r = await api<unknown>("/app/version", { auth: false, quiet402: true, fresh: true, timeoutMs: 10000 });
    if (!r.ok) return;
    const info = readVersionInfo(r.data);
    await kvSet(UPDATE_KEY, { at: Date.now(), info });
    applyUpdateInfo(info);
  } finally {
    updateChecking = false;
  }
}

/** "Later" on the new-version sheet: it comes back in a few days, or at once for a newer version. */
export function dismissUpdate() {
  if (state.update.kind !== "optional") return set({ updateSheet: false });
  try {
    kvSetSync(UPDATE_DISMISS_KEY, { versionCode: state.update.info.versionCode, at: Date.now() } satisfies Dismissal);
  } catch {}
  set({ updateSheet: false });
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
  if (needsOnboarding(state.account)) return Promise.resolve(false);
  if (refreshing) return refreshing;
  const run = async () => {
    set({ loading: true });
    await outbox.flush();
    const startedAt = Date.now();
    const photosOpen = planOf(state.account).entitlements.photos;
    const [snap, lib, photos] = await Promise.all([
      api<SnapshotBody>("/snapshot", { timeoutMs: 45000, quiet402: true }),
      api<{ exercises: Exercise[] }>("/exercises", { quiet402: true }),
      photosOpen ? api<{ photos: PhotoMeta[] }>("/photos", { quiet402: true }) : Promise.resolve(null),
    ]);
    // photos are Pro: a 402 (plan just ended) simply means no photos
    const photoList = photos && photos.ok ? photos.data.photos : [];
    const photoFailed = photos && !photos.ok && photos.status !== 402;
    if (!snap.ok || !lib.ok || photoFailed) {
      const offline = [snap, lib, photos].some((r) => r && !r.ok && r.status === 0);
      set({ loading: false, loadError: offline ? "offline" : "server" });
      return false;
    }
    try {
      const snapshot = buildSnapshot(snap.data, lib.data.exercises, photoList, startedAt);
      await kvSet(SNAPSHOT_KEY, snapshot);
      await outbox.prune(startedAt);
      set({ snapshot, loading: false, loadError: null, queue: await mergedQueue() });
      if (snapshot.account && (!state.account || lastMeAt < startedAt)) setAccount(snapshot.account);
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
/* onboarding                                                        */
/* ---------------------------------------------------------------- */

/** POST /api/v1/onboarding (new members). On success the summary shows until "Start training". */
export async function submitOnboarding(answers: OnboardingInput): Promise<{ ok: true; summary: OnboardingSummary } | { ok: false; error: string }> {
  const r = await api<{ ok: boolean; summary: OnboardingSummary }>("/onboarding", { body: answers, timeoutMs: 30000 });
  if (!r.ok) {
    // already done on another device: just carry on
    if (r.status === 409) {
      await refreshMe();
      return { ok: false, error: "already_onboarded" };
    }
    return { ok: false, error: r.error };
  }
  set({ onboardingSummary: r.data.summary });
  if (state.account) setAccount({ ...state.account, onboarded: true, language: answers.language ?? state.account.language });
  void refreshMe();
  void refresh();
  return { ok: true, summary: r.data.summary };
}

/** "Start training" on the summary: into the app. */
export function finishOnboarding() {
  set({ onboardingSummary: null });
  void refresh();
}

/* ---------------------------------------------------------------- */
/* sign-in                                                           */
/* ---------------------------------------------------------------- */

async function postAuth(path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> } | null> {
  try {
    const res = await fetchWithTimeout(`${API_URL}/api/v1/auth/otp/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return null;
  }
}

/** Step 1: ask the server to text a 6-digit code to this number (8801XXXXXXXXX). */
export async function requestCode(phone: string): Promise<RequestCodeResult> {
  const r = await postAuth("request", { phone });
  if (!r) return { ok: false, reason: "offline" };
  return readRequestAnswer(r.status, r.body);
}

/**
 * Step 2: check the code. On success the token goes to secure storage, the
 * account is read, and queued changes start syncing. Changes queued by a
 * different account on this phone are dropped (they belong to that account).
 */
export async function verifyCode(phone: string, code: string): Promise<VerifyCodeResult> {
  const r = await postAuth("verify", { phone, code, client: "native" });
  if (!r) return { ok: false, reason: "offline" };
  const result = readVerifyAnswer(r.status, r.body);
  if (!result.ok) return result;
  await SecureStore.setItemAsync(TOKEN_KEY, result.token);
  setToken(result.token);
  outbox.hold();
  set({ signedIn: true, authExpired: false, account: null, snapshot: null, onboardingSummary: null });
  void afterSignIn();
  return result;
}

async function afterSignIn() {
  const lastId = await kvGet<string>(LAST_ACCOUNT_KEY);
  const account = await refreshMe();
  if (account && lastId && lastId !== account.id) {
    await outbox.discardAll();
    await kvDelPrefix("drafts:");
  }
  outbox.resume();
  // without /me (a blip) the snapshot still brings the account; a new member waits for onboarding
  if (!account || !needsOnboarding(account)) void refresh();
}

/** Token refused by the server (expired or revoked): back to sign-in, keep every queued op. */
async function expireSession() {
  setToken(null);
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  set({ signedIn: false, authExpired: true });
}

onUnauthorized(() => void expireSession());

async function clearLocal() {
  setToken(null);
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  await kvDelPrefix(SNAPSHOT_KEY);
  try {
    kvDelSync(ACCOUNT_KEY);
  } catch {}
  await kvDelPrefix("drafts:");
  await kvDelPrefix("rest");
}

/** Signs out: revokes the token on the server (best effort) and clears cached data. Queued ops stay. */
export async function signOut(): Promise<void> {
  const lastId = state.account?.id ?? null;
  await api("/auth/logout", { method: "POST", timeoutMs: 6000 }).catch(() => {});
  await clearLocal();
  // remember whose queue is left on the phone (a different account signing in drops it)
  if (lastId) await kvSet(LAST_ACCOUNT_KEY, lastId).catch(() => {});
  set({ signedIn: false, authExpired: false, snapshot: null, account: null, onboardingSummary: null, upgrade: { open: false } });
}

/** After POST /account/delete/confirm: the account is gone, so is everything of it on this phone. */
export async function accountDeleted(): Promise<void> {
  await outbox.discardAll();
  await clearLocal();
  await kvDelPrefix(LAST_ACCOUNT_KEY);
  set({ signedIn: false, authExpired: false, snapshot: null, account: null, onboardingSummary: null, upgrade: { open: false } });
}

/* ---------------------------------------------------------------- */
/* boot and triggers                                                 */
/* ---------------------------------------------------------------- */

let lastForegroundRefresh = 0;

/** Loads the token, the cached snapshot, account and queue. Works with no signal. */
export async function boot(): Promise<void> {
  const [token, snapshot, account, lastUpdate] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
    kvGet<Snapshot>(SNAPSHOT_KEY),
    kvGet<Account>(ACCOUNT_KEY),
    kvGet<{ at: number; info: VersionInfo | null }>(UPDATE_KEY),
  ]);
  setToken(token);
  await outbox.refreshCounts();
  if (lastUpdate) applyUpdateInfo(lastUpdate.info);
  set({
    booted: true,
    signedIn: !!token,
    snapshot: token ? snapshot : null,
    account: token ? (account ?? snapshot?.account ?? null) : null,
    queue: await mergedQueue(),
  });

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
      if (state.signedIn) {
        void refreshMe();
        scheduleRefresh(1200);
      }
    }
  });
  AppState.addEventListener("change", (s: AppStateStatus) => {
    if (s !== "active") return;
    void checkUpdate();
    if (!state.signedIn) return;
    void outbox.flush();
    // a payment approved while the app was closed opens Pro right away
    if (Date.now() - lastMeAt > 10_000) void refreshMe();
    if (Date.now() - lastForegroundRefresh > 60_000) {
      lastForegroundRefresh = Date.now();
      scheduleRefresh(300);
    }
  });

  void checkUpdate(true);
  if (token) {
    lastForegroundRefresh = Date.now();
    void outbox.flush();
    void refreshMe().then((a) => {
      if (!a || !needsOnboarding(a)) void refresh();
    });
  }
}

/** For screens: the derived data, or null while the first download runs. */
export function useData(): Data | null {
  return useApp((s) => s.data);
}

/** Retry after the first download failed: the account, then the data. */
export async function retryLoad(): Promise<void> {
  const a = await refreshMe();
  if (a && !needsOnboarding(a)) await refresh();
  else if (!a) await refresh();
}
