/**
 * Sign-in answers from the web app (/api/v1/auth/otp/request and /verify),
 * turned into results and the words the sign-in screen shows. Pure, so it is
 * unit tested; the store does the network calls.
 */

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

/** "42 s", "12 min", "5 h". */
export function formatWait(sec: number): string {
  if (sec < 60) return `${sec} s`;
  const min = Math.ceil(sec / 60);
  return min < 90 ? `${min} min` : `${Math.round(min / 60)} h`;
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

export const BAD_NUMBER: SignInNote = { tone: "danger", text: "Enter your 11-digit mobile number, like 01XXXXXXXXX.", kind: null };

/** What the screen says for a failed answer from either step. */
export function noteFor(result: Exclude<RequestCodeResult | VerifyCodeResult, { ok: true }>): SignInNote {
  switch (result.reason) {
    case "invalid_phone":
      return BAD_NUMBER;
    case "no_access":
      return { tone: "danger", text: "This number doesn't have access.", kind: "phone" };
    case "sms_not_configured":
      return { tone: "warn", text: "SMS sign-in isn't set up yet. Try again once the SMS key is added on the server.", kind: "sms" };
    case "sms_failed":
      return { tone: "danger", text: "The SMS could not be sent. Try again in a minute.", kind: "alert" };
    case "cooldown":
      return { tone: "info", text: "A code was sent less than a minute ago. Enter it, or ask for a new one when the timer ends.", kind: null };
    case "rate_limited":
      return { tone: "danger", text: `Too many codes asked for. Try again in ${formatWait(result.retryAfter)}.`, kind: "lock" };
    case "locked":
      return { tone: "danger", text: `Too many tries. Try again in ${formatWait(result.retryAfter)}.`, kind: "lock" };
    case "wrong_code":
      return { tone: "danger", text: `Wrong code. ${result.triesLeft} ${result.triesLeft === 1 ? "try" : "tries"} left.`, kind: null };
    case "code_burned":
      return { tone: "danger", text: "Too many wrong tries. This code no longer works. Ask for a new one.", kind: "lock" };
    case "expired":
      return { tone: "danger", text: "This code has expired. Ask for a new one.", kind: null };
    case "invalid":
      return { tone: "danger", text: "Enter the 6-digit code from the SMS.", kind: null };
    case "offline":
      return { tone: "danger", text: "No connection. Check your internet and try again.", kind: "offline" };
    default:
      return { tone: "danger", text: "Could not sign in. Try again.", kind: "alert" };
  }
}
