/**
 * JSON calls to the web app's /api/v1 with the bearer token. The base URL is
 * baked in at build time (EXPO_PUBLIC_API_URL, default the live site).
 */
import Constants from "expo-constants";
import { DEFAULT_API_URL } from "@/config/brand";
import type { ProFeature } from "@/shared/entitlements";
import type { Op } from "@/shared/workout-ops";
import type { SendResult } from "./outbox";

export const API_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ||
  DEFAULT_API_URL
).replace(/\/+$/, "");

let token: string | null = null;
const unauthorizedListeners = new Set<() => void>();
const proRequiredListeners = new Set<(feature: ProFeature | undefined) => void>();

export function setToken(value: string | null) {
  token = value;
}

export function currentToken() {
  return token;
}

/** Fires when the server answers 401 to a signed-in call (token revoked or expired). */
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function unauthorized() {
  unauthorizedListeners.forEach((l) => l());
}

/** Fires when a call answers 402 pro_required (a Pro feature on a free account): the app shows the upgrade sheet. */
export function onProRequired(listener: (feature: ProFeature | undefined) => void): () => void {
  proRequiredListeners.add(listener);
  return () => proRequiredListeners.delete(listener);
}

export function proRequired(feature?: ProFeature) {
  proRequiredListeners.forEach((l) => l(feature));
}

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; error: string; status: number; body?: Record<string, unknown> };

export async function fetchWithTimeout(url: string, init: RequestInit, ms = 20000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** One API call. Network failures come back as `{ ok: false, error: "offline", status: 0 }`. */
export async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData; timeoutMs?: number; auth?: boolean; /** background reads: a 402 is expected, no sheet */ quiet402?: boolean; /** skip the HTTP cache (the version check) */ fresh?: boolean } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.auth !== false && token) headers.authorization = `Bearer ${token}`;
  // the native HTTP client keeps a small cache; a public answer with max-age would otherwise be reused
  if (init.fresh) headers["cache-control"] = "no-cache";
  let body: BodyInit | undefined;
  if (init.form) body = init.form;
  else if (init.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.body);
  }
  let res: Response;
  try {
    res = await fetchWithTimeout(`${API_URL}/api/v1${path}`, { method: init.method ?? (body ? "POST" : "GET"), headers, body }, init.timeoutMs ?? 20000);
  } catch (err) {
    if (init.form) console.warn("upload failed", err instanceof Error ? err.message : String(err));
    return { ok: false, error: "offline", status: 0 };
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && init.auth !== false && token) unauthorized();
    if (res.status === 402 && !init.quiet402) proRequired((data as { feature?: ProFeature })?.feature);
    return { ok: false, error: data?.error ?? "error", status: res.status, body: data as Record<string, unknown> };
  }
  return { ok: true, data, status: res.status };
}

/** Transport for the outbox: POST /api/v1/sync. */
export async function sendOps(ops: Op[]): Promise<SendResult> {
  const r = await api<{ applied: string[]; rejected: { opId: string; error: string }[] }>("/sync", { body: { ops }, timeoutMs: 30000 });
  if (r.ok) {
    const rejected = r.data.rejected ?? [];
    // a daily log made while Pro was open, sent after it ended: the data is refused, show the upgrade sheet
    if (rejected.some((x) => x.error === "pro_required")) proRequired("daily_log");
    return { kind: "ok", applied: r.data.applied ?? [], rejected };
  }
  if (r.status === 401) return { kind: "auth" };
  return { kind: "network" };
}

/** URL and headers for an authenticated image (progress photos are never public). */
export function photoSource(id: string) {
  return { uri: `${API_URL}/api/v1/photos/${id}`, headers: token ? { authorization: `Bearer ${token}` } : undefined };
}
