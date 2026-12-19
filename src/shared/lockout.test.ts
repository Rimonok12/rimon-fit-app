import { describe, expect, it } from "vitest";
import { afterFailure, afterSuccess, emptyLockState, isLocked, LOCK_RULES, lockMinutes, triesLeft } from "./lockout";

const rule = LOCK_RULES.ip;
const t0 = new Date("2026-12-19T10:00:00Z");
const plus = (min: number) => new Date(t0.getTime() + min * 60000);

describe("lockout", () => {
  it("locks for 15 minutes after ten wrong codes from one IP", () => {
    let s = emptyLockState(t0);
    for (let i = 0; i < 9; i++) s = afterFailure(s, rule, t0);
    expect(isLocked(s, t0)).toBe(false);
    expect(triesLeft(s, rule)).toBe(1);
    s = afterFailure(s, rule, t0);
    expect(isLocked(s, t0)).toBe(true);
    expect(s.lockedUntil!.getTime() - t0.getTime()).toBe(15 * 60000);
    expect(isLocked(s, plus(15))).toBe(false);
  });

  it("doubles each later lock up to a day", () => {
    expect([1, 2, 3, 4].map((l) => lockMinutes(l, rule))).toEqual([15, 30, 60, 120]);
    expect(lockMinutes(20, rule)).toBe(1440);
    let s = emptyLockState(t0);
    for (let i = 0; i < 10; i++) s = afterFailure(s, rule, t0);
    for (let i = 0; i < 10; i++) s = afterFailure(s, rule, plus(16));
    expect(s.lockLevel).toBe(2);
    expect(s.lockedUntil!.getTime() - plus(16).getTime()).toBe(30 * 60000);
  });

  it("forgets old failures after a quiet day", () => {
    let s = emptyLockState(t0);
    for (let i = 0; i < 4; i++) s = afterFailure(s, rule, t0);
    s = afterFailure(s, rule, plus(25 * 60));
    expect(s.failures).toBe(1);
    expect(isLocked(s, plus(25 * 60))).toBe(false);
  });

  it("a correct code clears everything", () => {
    expect(afterSuccess(t0)).toEqual(emptyLockState(t0));
  });

  it("the global rule allows more tries", () => {
    let s = emptyLockState(t0);
    for (let i = 0; i < 29; i++) s = afterFailure(s, LOCK_RULES.global, t0);
    expect(isLocked(s, t0)).toBe(false);
    s = afterFailure(s, LOCK_RULES.global, t0);
    expect(isLocked(s, t0)).toBe(true);
  });

  it("requests for numbers without access lock an IP after ten", () => {
    let s = emptyLockState(t0);
    for (let i = 0; i < 9; i++) s = afterFailure(s, LOCK_RULES.request, t0);
    expect(isLocked(s, t0)).toBe(false);
    s = afterFailure(s, LOCK_RULES.request, t0);
    expect(isLocked(s, t0)).toBe(true);
  });
});
