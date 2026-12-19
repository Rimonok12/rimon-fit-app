/**
 * The signed-in account (GET /api/v1/me → account) and what it may use. The
 * server decides (every Pro route answers 402), but the phone recomputes the
 * tier from the cached expiry dates with the shared rules, so a trial that
 * ends while offline locks the same parts the server would. Pure (unit tested).
 */
import { entitlements, expiryNotice, tierOf, type Entitlements, type ExpiryNotice, type ProFeature, type Tier } from "@/shared/entitlements";
import type { Lang } from "@/i18n/core";

export interface Account {
  id: string;
  name: string;
  phone: string | null;
  role: "owner" | "member";
  language: Lang | null;
  onboarded: boolean;
  tier: Tier;
  plan: "pro" | "free";
  proUntil: string | null;
  trialEndsAt: string | null;
  accessEndsAt: string | null;
  expiry: ExpiryNotice;
  entitlements: Entitlements;
}

export interface Plan {
  tier: Tier;
  owner: boolean;
  pro: boolean;
  entitlements: Entitlements;
  expiry: ExpiryNotice;
  /** whole days left of the trial (null when not on a trial) */
  trialDaysLeft: number | null;
}

const NOTHING = entitlements("free");

/** The plan right now, from the account's role and expiry dates (null account: nothing open, no upsells). */
export function planOf(account: Account | null, now: Date = new Date()): Plan {
  if (!account) return { tier: "free", owner: false, pro: false, entitlements: NOTHING, expiry: { kind: "none" }, trialDaysLeft: null };
  const p = { role: account.role, proUntil: account.proUntil, trialEndsAt: account.trialEndsAt };
  const tier = tierOf(p, now);
  const trialDaysLeft = tier === "trial" && account.trialEndsAt ? Math.max(0, Math.ceil((Date.parse(account.trialEndsAt) - now.getTime()) / 86_400_000)) : null;
  return { tier, owner: tier === "owner", pro: tier !== "free", entitlements: entitlements(tier), expiry: expiryNotice(p, now), trialDaysLeft };
}

export function can(plan: Plan, feature: ProFeature): boolean {
  return plan.entitlements[feature];
}

/** The owner and onboarded members go straight to the app; new members answer the onboarding first. */
export function needsOnboarding(account: Account | null): boolean {
  return !!account && account.role === "member" && !account.onboarded;
}

/** Whether the upgrade sheet may open: never for the owner or a paying member. */
export function mayUpsell(plan: Plan): boolean {
  return !plan.owner;
}

/** A change that needs a fresh snapshot (the snapshot is cut to the plan). */
export function planChanged(a: Account | null, b: Account | null): boolean {
  if (!a || !b) return a !== b;
  return a.tier !== b.tier || a.proUntil !== b.proUntil || a.trialEndsAt !== b.trialEndsAt || a.onboarded !== b.onboarded;
}
