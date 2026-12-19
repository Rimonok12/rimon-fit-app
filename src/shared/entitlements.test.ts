import { describe, expect, it } from "vitest";
import { accessEndsAt, can, entitlements, expiryNotice, PRO_FEATURES, tierOf } from "./entitlements";

const NOW = new Date("2026-12-20T06:00:00Z");
const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();

describe("entitlements", () => {
  it("the owner has everything, whatever the dates say", () => {
    const owner = { role: "owner" as const, proUntil: null, trialEndsAt: null };
    expect(tierOf(owner, NOW)).toBe("owner");
    expect(Object.values(entitlements("owner")).every(Boolean)).toBe(true);
    expect(expiryNotice(owner, NOW)).toEqual({ kind: "none" });
  });

  it("trial, paid Pro and free", () => {
    expect(tierOf({ role: "member", proUntil: null, trialEndsAt: at(5) }, NOW)).toBe("trial");
    expect(tierOf({ role: "member", proUntil: at(20), trialEndsAt: at(5) }, NOW)).toBe("pro");
    expect(tierOf({ role: "member", proUntil: at(-1), trialEndsAt: at(-2) }, NOW)).toBe("free");
    expect(can("trial", "calories")).toBe(true);
    expect(can("free", "calories")).toBe(false);
    for (const f of PRO_FEATURES) expect(entitlements("free")[f]).toBe(false);
    expect(accessEndsAt({ role: "member", proUntil: at(20), trialEndsAt: at(5) }, NOW)).toBe(at(20));
  });

  it("warns 3 days before the end and for a week after", () => {
    expect(expiryNotice({ role: "member", proUntil: at(10), trialEndsAt: null }, NOW)).toEqual({ kind: "none" });
    expect(expiryNotice({ role: "member", proUntil: at(2.5), trialEndsAt: null }, NOW)).toMatchObject({ kind: "ending", source: "pro", daysLeft: 2 });
    expect(expiryNotice({ role: "member", proUntil: null, trialEndsAt: at(0.2) }, NOW)).toMatchObject({ kind: "ending", source: "trial", daysLeft: 0 });
    expect(expiryNotice({ role: "member", proUntil: at(-1), trialEndsAt: at(-9) }, NOW)).toMatchObject({ kind: "ended", source: "pro" });
    expect(expiryNotice({ role: "member", proUntil: null, trialEndsAt: at(-8) }, NOW)).toEqual({ kind: "none" });
  });
});
