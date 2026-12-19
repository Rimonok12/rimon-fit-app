/**
 * Sign-in answers from the web app (/api/v1/auth/otp/request and /verify),
 * turned into results and the words the sign-in screen shows. Pure, so it is
 * unit tested; the store does the network calls. The words come from the
 * web app's sign-in dictionary, in the reader's language.
 */
import type { T } from "@/i18n/core";
import type { auth } from "@/i18n/dict/auth";

export type RequestCodeResult =
  | { ok: true; resendIn: number }
  | { ok: false; reason: "cooldown"; retryAfter: number }
  | { ok: false; reason: "rate_limited" | "locked"; retryAfter: number }
  | { ok: false; reason: "invalid_phone" | "no_access" | "sms_not_configured" | "sms_failed" | "offline" | "error" };

export type VerifyCodeResult =
  | { ok: true; token: string }
  | { ok: false; reason: "wrong_code"; triesLeft: number }
  | { ok: false; reason: "locked"; retryAfter: number }
  | { ok: false; reason: "code_burned" | "expired" | "no_access" | "invalid" | "offline" | "error" };

interface Answer {
  error?: string;
  retryAfter?: number;
  triesLeft?: number;
  resendIn?: number;
  token?: string;
}

const seconds = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.ceil(v) : fallback);

export function readRequestAnswer(status: number, body: Answer): RequestCodeResult {
  if (status >= 200 && status < 300) return { ok: true, resendIn: seconds(body.resendIn, 60) };
  switch (body.error) {
    case "cooldown":
      return { ok: false, reason: "cooldown", retryAfter: seconds(body.retryAfter, 60) };
    case "rate_limited":
    case "locked":
      return { ok: false, reason: body.error, retryAfter: seconds(body.retryAfter, 60) };
    case "invalid_phone":
    case "invalid_input":
      return { ok: false, reason: "invalid_phone" };
    case "no_access":
    case "sms_not_configured":
    case "sms_failed":
      return { ok: false, reason: body.error };
    default:
      return { ok: false, reason: "error" };
  }
}

export function readVerifyAnswer(status: number, body: Answer): VerifyCodeResult {
  if (status >= 200 && status < 300 && typeof body.token === "string" && body.token) return { ok: true, token: body.token };
  switch (body.error) {
    case "wrong_code":
      return { ok: false, reason: "wrong_code", triesLeft: typeof body.triesLeft === "number" ? body.triesLeft : 0 };
    case "locked":
      return { ok: false, reason: "locked", retryAfter: seconds(body.retryAfter, 900) };
    case "code_burned":
    case "expired":
    case "no_access":
      return { ok: false, reason: body.error };
    case "invalid_input":
    case "invalid_phone":
      return { ok: false, reason: "invalid" };
    default:
      return { ok: false, reason: "error" };
  }
}

export type AuthT = T<(typeof auth)["en"]>;

/** "42 s", "12 min", "5 h" (in the reader's language). */
export function formatWait(sec: number, t: AuthT): string {
  if (sec < 60) return t("wait.s", { n: sec });
  const min = Math.ceil(sec / 60);
  return min < 90 ? t("wait.min", { n: min }) : t("wait.h", { n: Math.round(min / 60) });
}

/** "0:59" for the resend countdown. */
export function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export type NoteTone = "danger" | "warn" | "info" | "ok";
export interface SignInNote {
  tone: NoteTone;
  text: string;
  kind: "phone" | "lock" | "sms" | "offline" | "alert" | "done" | null;
}

export function badNumber(t: AuthT): SignInNote {
  return { tone: "danger", text: t("invalidPhone"), kind: null };
}

/** What the screen says for a failed answer from either step (same words as the web sign-in). */
export function noteFor(result: Exclude<RequestCodeResult | VerifyCodeResult, { ok: true }>, t: AuthT): SignInNote {
  switch (result.reason) {
    case "invalid_phone":
      return badNumber(t);
    case "no_access":
      return { tone: "danger", text: t("noAccess"), kind: "phone" };
    case "sms_not_configured":
      return { tone: "warn", text: t("smsNotConfigured"), kind: "sms" };
    case "sms_failed":
      return { tone: "danger", text: t("smsFailed"), kind: "alert" };
    case "cooldown":
      return { tone: "info", text: t("cooldown"), kind: null };
    case "rate_limited":
      return { tone: "danger", text: t("rateLimited", { wait: formatWait(result.retryAfter, t) }), kind: "lock" };
    case "locked":
      return { tone: "danger", text: t("locked", { wait: formatWait(result.retryAfter, t) }), kind: "lock" };
    case "wrong_code":
      return { tone: "danger", text: t(result.triesLeft === 1 ? "wrongCodeOne" : "wrongCodeMany", { n: result.triesLeft }), kind: null };
    case "code_burned":
      return { tone: "danger", text: t("codeBurned"), kind: "lock" };
    case "expired":
      return { tone: "danger", text: t("expired"), kind: null };
    case "invalid":
      return { tone: "danger", text: t("codeFormLabel"), kind: null };
    case "offline":
      return { tone: "danger", text: t("offline"), kind: "offline" };
    default:
      return { tone: "danger", text: t("couldNotSignIn"), kind: "alert" };
  }
}
