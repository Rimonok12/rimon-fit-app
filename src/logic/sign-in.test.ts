import { describe, expect, it } from "vitest";
import { clock, formatWait, noteFor, readRequestAnswer, readVerifyAnswer } from "./sign-in";

describe("code request answers", () => {
  it("reads a sent code and the resend wait", () => {
    expect(readRequestAnswer(200, { resendIn: 60 })).toEqual({ ok: true, resendIn: 60 });
    expect(readRequestAnswer(200, {})).toEqual({ ok: true, resendIn: 60 });
  });

  it("reads every refusal", () => {
    expect(readRequestAnswer(429, { error: "cooldown", retryAfter: 42 })).toEqual({ ok: false, reason: "cooldown", retryAfter: 42 });
    expect(readRequestAnswer(429, { error: "rate_limited", retryAfter: 600 })).toEqual({ ok: false, reason: "rate_limited", retryAfter: 600 });
    expect(readRequestAnswer(429, { error: "locked", retryAfter: 900 })).toEqual({ ok: false, reason: "locked", retryAfter: 900 });
    expect(readRequestAnswer(403, { error: "no_access" })).toEqual({ ok: false, reason: "no_access" });
    expect(readRequestAnswer(503, { error: "sms_not_configured" })).toEqual({ ok: false, reason: "sms_not_configured" });
    expect(readRequestAnswer(502, { error: "sms_failed" })).toEqual({ ok: false, reason: "sms_failed" });
    expect(readRequestAnswer(400, { error: "invalid_phone" })).toEqual({ ok: false, reason: "invalid_phone" });
    expect(readRequestAnswer(500, {})).toEqual({ ok: false, reason: "error" });
  });
});

describe("code check answers", () => {
  it("reads the token", () => {
    expect(readVerifyAnswer(200, { token: "t".repeat(43) })).toEqual({ ok: true, token: "t".repeat(43) });
    expect(readVerifyAnswer(200, {})).toEqual({ ok: false, reason: "error" });
  });

  it("reads wrong, burned, expired and locked", () => {
    expect(readVerifyAnswer(401, { error: "wrong_code", triesLeft: 3 })).toEqual({ ok: false, reason: "wrong_code", triesLeft: 3 });
    expect(readVerifyAnswer(401, { error: "code_burned", triesLeft: 0 })).toEqual({ ok: false, reason: "code_burned" });
    expect(readVerifyAnswer(401, { error: "expired" })).toEqual({ ok: false, reason: "expired" });
    expect(readVerifyAnswer(429, { error: "locked", retryAfter: 840 })).toEqual({ ok: false, reason: "locked", retryAfter: 840 });
    expect(readVerifyAnswer(400, { error: "invalid_input" })).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("sign-in words", () => {
  it("formats waits and the countdown", () => {
    expect(formatWait(42)).toBe("42 s");
    expect(formatWait(600)).toBe("10 min");
    expect(formatWait(61)).toBe("2 min");
    expect(formatWait(5 * 3600)).toBe("5 h");
    expect(clock(59)).toBe("0:59");
    expect(clock(60)).toBe("1:00");
    expect(clock(5)).toBe("0:05");
  });

  it("says plainly what happened", () => {
    expect(noteFor({ ok: false, reason: "no_access" }).text).toBe("This number doesn't have access.");
    expect(noteFor({ ok: false, reason: "sms_not_configured" })).toMatchObject({ tone: "warn", text: expect.stringContaining("isn't set up yet") });
    expect(noteFor({ ok: false, reason: "wrong_code", triesLeft: 4 }).text).toBe("Wrong code. 4 tries left.");
    expect(noteFor({ ok: false, reason: "wrong_code", triesLeft: 1 }).text).toBe("Wrong code. 1 try left.");
    expect(noteFor({ ok: false, reason: "rate_limited", retryAfter: 1800 }).text).toBe("Too many codes asked for. Try again in 30 min.");
    expect(noteFor({ ok: false, reason: "expired" }).text).toBe("This code has expired. Ask for a new one.");
    expect(noteFor({ ok: false, reason: "offline" }).kind).toBe("offline");
  });
});
