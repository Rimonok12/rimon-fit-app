/**
 * Plans and what each one opens. Free covers logging; Pro adds the planning
 * and analysis tools. The owner has everything, always. Data is never
 * deleted on a downgrade: Pro-only parts are only locked.
 */

export const TIERS = ["owner", "pro", "trial", "free"] as const;
export type Tier = (typeof TIERS)[number];

export const PRO_FEATURES = [
  /** custom split builder */
  "custom_split",
  /** editing A/B templates */
  "template_editor",
  "custom_exercises",
  /** +step, stall and deload advice */
  "progression_hints",
  /** history older than 30 days */
  "full_history",
  /** progress charts, records and weekly sets per muscle */
  "charts",
  "records",
  "muscle_volume",
  /** calories and macros */
  "calories",
  /** steps, water, sleep, cardio */
  "daily_log",
  "measurements",
  "photos",
  /** supersets */
  "supersets",
  /** animated exercise demo / video preview */
  "exercise_video",
  "export",
  "import",
] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];

/** How far back free accounts see their history. */
export const FREE_HISTORY_DAYS = 30;
/** Warn before Pro or the trial ends. */
export const EXPIRY_WARN_DAYS = 3;

export interface PlanState {
  role: "owner" | "member";
  /** paid Pro until (ISO), if ever paid or granted */
  proUntil: string | null;
  /** trial ends (ISO), if a trial was given */
  trialEndsAt: string | null;
}

export function tierOf(p: PlanState, now: Date = new Date()): Tier {
  if (p.role === "owner") return "owner";
  const t = now.getTime();
  if (p.proUntil && Date.parse(p.proUntil) > t) return "pro";
  if (p.trialEndsAt && Date.parse(p.trialEndsAt) > t) return "trial";
  return "free";
}

export function hasPro(tier: Tier): boolean {
  return tier !== "free";
}

export function can(tier: Tier, _feature: ProFeature): boolean {
  void _feature;
  return hasPro(tier);
}

export type Entitlements = Record<ProFeature, boolean>;

export function entitlements(tier: Tier): Entitlements {
  return Object.fromEntries(PRO_FEATURES.map((f) => [f, can(tier, f)])) as Entitlements;
}

/** When the current Pro access ends (paid Pro wins over the trial), or null for owner/free. */
export function accessEndsAt(p: PlanState, now: Date = new Date()): string | null {
  const tier = tierOf(p, now);
  if (tier === "pro") return p.proUntil;
  if (tier === "trial") return p.trialEndsAt;
  return null;
}

export type ExpiryNotice =
  | { kind: "none" }
  /** Pro or the trial ends within EXPIRY_WARN_DAYS */
  | { kind: "ending"; source: "pro" | "trial"; endsAt: string; daysLeft: number }
  /** it ended in the last 7 days and nothing replaced it */
  | { kind: "ended"; source: "pro" | "trial"; endedAt: string };

/**
 * The in-app expiry banner: from 3 days before Pro (or the trial) ends, and
 * for a week after it ended. Never for the owner.
 */
export function expiryNotice(p: PlanState, now: Date = new Date()): ExpiryNotice {
  if (p.role === "owner") return { kind: "none" };
  const t = now.getTime();
  const tier = tierOf(p, now);
  const day = 86_400_000;
  if (tier === "pro" || tier === "trial") {
    const endsAt = (tier === "pro" ? p.proUntil : p.trialEndsAt)!;
    const left = Date.parse(endsAt) - t;
    if (left <= EXPIRY_WARN_DAYS * day) return { kind: "ending", source: tier, endsAt, daysLeft: Math.max(0, Math.floor(left / day)) };
    return { kind: "none" };
  }
  const ends = [
    { source: "pro" as const, at: p.proUntil },
    { source: "trial" as const, at: p.trialEndsAt },
  ]
    .filter((e): e is { source: "pro" | "trial"; at: string } => !!e.at && Date.parse(e.at) <= t)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const last = ends[0];
  if (last && t - Date.parse(last.at) < 7 * day) return { kind: "ended", source: last.source, endedAt: last.at };
  return { kind: "none" };
}

/** Error body the API sends when a free account calls a Pro route (HTTP 402). */
export const PRO_REQUIRED = "pro_required";
