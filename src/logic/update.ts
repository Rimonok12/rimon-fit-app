/**
 * App update check (GET /api/v1/app/version, public). Below minVersionCode
 * the app must update (blocking screen); below versionCode it may (a sheet
 * the user can close). The check runs on launch and when the app comes back
 * to the foreground, at most every 6 hours. Pure (unit tested).
 */
import type { Lang } from "@/i18n/core";

export interface VersionInfo {
  versionCode: number;
  versionName: string;
  minVersionCode: number;
  /** https link to the APK or its release page; null or "" when not set */
  apkUrl: string | null;
  notes: { bn: string; en: string };
}

export type UpdateState = { kind: "none" } | { kind: "optional"; info: VersionInfo } | { kind: "required"; info: VersionInfo };

export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** A closed "new version" sheet comes back after this long (or for a newer version at once). */
export const REMIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** Reads the server answer; anything malformed counts as "no information". */
export function readVersionInfo(body: unknown): VersionInfo | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  const versionCode = num(b.versionCode);
  const minVersionCode = num(b.minVersionCode);
  if (versionCode === null || minVersionCode === null) return null;
  const notes = (b.notes && typeof b.notes === "object" ? b.notes : {}) as Record<string, unknown>;
  const url = typeof b.apkUrl === "string" && /^https:\/\/\S+$/.test(b.apkUrl.trim()) ? b.apkUrl.trim() : null;
  return {
    versionCode,
    versionName: typeof b.versionName === "string" ? b.versionName : "",
    minVersionCode,
    apkUrl: url,
    notes: { bn: typeof notes.bn === "string" ? notes.bn : "", en: typeof notes.en === "string" ? notes.en : "" },
  };
}

export function updateState(installedCode: number, info: VersionInfo | null): UpdateState {
  if (!info) return { kind: "none" };
  if (info.minVersionCode > installedCode) return { kind: "required", info };
  if (info.versionCode > installedCode) return { kind: "optional", info };
  return { kind: "none" };
}

/** Whether to ask the server again (launch and foreground, at most every 6 h). */
export function shouldCheck(lastCheckedAt: number | null, now: number, force = false): boolean {
  if (force || lastCheckedAt === null) return true;
  return now - lastCheckedAt >= CHECK_EVERY_MS || now < lastCheckedAt;
}

export interface Dismissal {
  versionCode: number;
  at: number;
}

/** Show the optional sheet unless this same version was closed recently. The required screen always shows. */
export function shouldShowSheet(state: UpdateState, dismissed: Dismissal | null, now: number): boolean {
  if (state.kind === "required") return true;
  if (state.kind !== "optional") return false;
  if (!dismissed || dismissed.versionCode !== state.info.versionCode) return true;
  return now - dismissed.at >= REMIND_AFTER_MS;
}

/** Release notes in the reader's language, falling back to the other one. */
export function notesFor(info: VersionInfo, lang: Lang): string {
  const own = info.notes[lang]?.trim();
  return own || info.notes[lang === "bn" ? "en" : "bn"]?.trim() || "";
}
