import { describe, expect, it } from "vitest";
import { entitlements, PRO_FEATURES } from "@/shared/entitlements";
import { can, mayUpsell, needsOnboarding, planChanged, planOf, type Account } from "./account";

const NOW = new Date("2026-12-20T06:00:00Z");
const day = 86_400_000;
const iso = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

function account(patch: Partial<Account> = {}): Account {
  return {
    id: "u1",
    name: "Rafi",
    phone: "8801700000000",
    role: "member",
    language: "bn",
    onboarded: true,
    tier: "free",
    plan: "free",
    proUntil: null,
    trialEndsAt: null,
    accessEndsAt: null,
    expiry: { kind: "none" },
    entitlements: entitlements("free"),
    ...patch,
  };
}

describe("plan and entitlement gating on the phone", () => {
  it("the owner has every feature, forever, and never sees upsells", () => {
    const p = planOf(account({ role: "owner", tier: "owner" }), NOW);
    expect(p.tier).toBe("owner");
    expect(PRO_FEATURES.every((f) => can(p, f))).toBe(true);
    expect(mayUpsell(p)).toBe(false);
    expect(p.expiry.kind).toBe("none");
  });

  it("a member on the trial has Pro, with the countdown", () => {
    const p = planOf(account({ trialEndsAt: iso(6.5 * day) }), NOW);
    expect(p.tier).toBe("trial");
    expect(can(p, "calories")).toBe(true);
    expect(can(p, "custom_split")).toBe(true);
    expect(p.trialDaysLeft).toBe(7);
    expect(mayUpsell(p)).toBe(true);
  });

  it("a trial that ended while offline locks Pro parts at once (from the cached dates, not the cached tier)", () => {
    // the cached account still says "trial" with every entitlement true
    const stale = account({ tier: "trial", plan: "pro", trialEndsAt: iso(-2 * 3600_000), entitlements: entitlements("trial") });
    const p = planOf(stale, NOW);
    expect(p.tier).toBe("free");
    expect(can(p, "calories")).toBe(false);
    expect(can(p, "supersets")).toBe(false);
    expect(can(p, "photos")).toBe(false);
    expect(p.expiry).toMatchObject({ kind: "ended", source: "trial" });
  });

  it("paid Pro wins over the trial and warns 3 days before it ends", () => {
    const p = planOf(account({ proUntil: iso(2.5 * day), trialEndsAt: iso(-10 * day) }), NOW);
    expect(p.tier).toBe("pro");
    expect(p.trialDaysLeft).toBeNull();
    expect(p.expiry).toMatchObject({ kind: "ending", source: "pro", daysLeft: 2 });
  });

  it("free keeps logging but not the Pro list", () => {
    const p = planOf(account(), NOW);
    expect(p.pro).toBe(false);
    for (const f of PRO_FEATURES) expect(can(p, f)).toBe(false);
  });

  it("no account yet: nothing open and no upsell surprises", () => {
    const p = planOf(null, NOW);
    expect(p.pro).toBe(false);
    expect(p.owner).toBe(false);
  });

  it("only new members see onboarding; never the owner", () => {
    expect(needsOnboarding(account({ onboarded: false }))).toBe(true);
    expect(needsOnboarding(account({ onboarded: true }))).toBe(false);
    expect(needsOnboarding(account({ role: "owner", onboarded: false }))).toBe(false);
    expect(needsOnboarding(null)).toBe(false);
  });

  it("a payment approval or a trial end means a fresh snapshot", () => {
    const free = account();
    expect(planChanged(free, { ...free, tier: "pro", proUntil: iso(30 * day) })).toBe(true);
    expect(planChanged(free, { ...free, name: "Other" })).toBe(false);
    expect(planChanged(free, { ...free, onboarded: false })).toBe(true);
  });
});
