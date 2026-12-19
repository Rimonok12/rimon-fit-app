/**
 * Double progression. Work inside a rep range (8-12 by default). When every
 * working set reaches the top of the range at one weight, add the increment
 * next time and start again at the bottom of the range.
 */
import { daysBetween, type ISODate } from "./dates";
import type { LoadType } from "./library-types";
import { e1rm, isTopSet, type LoggedSet } from "./strength";

export interface ProgressionRule {
  repMin: number;
  repMax: number;
  increment: number;
  loadType: LoadType;
}

export type SuggestionReason = "start" | "increase" | "repeat" | "reduce" | "none";

export interface Suggestion {
  reason: SuggestionReason;
  /** suggested load in kg (added load for bodyweight moves); null = choose */
  weightKg: number | null;
  /** rep target per working set, same length as the last session's top sets */
  repTargets: number[];
  message: string;
}

/** Avoid float drift: loads are kept to 0.25 kg steps. */
export function roundLoad(kg: number): number {
  return Math.round(kg * 4) / 4;
}

/** 40 -> "40", 42.5 -> "42.5", 41.25 -> "41.25" */
export function formatKg(kg: number): string {
  return String(roundLoad(kg));
}

/**
 * @param last the most recent session's sets for this exercise
 * @param before the session before that (used to confirm a stall before reducing)
 */
export function suggestNext(rule: ProgressionRule, last: LoggedSet[], before: LoggedSet[] = []): Suggestion {
  if (rule.loadType === "cardio") return { reason: "none", weightKg: null, repTargets: [], message: "" };
  const top = last.filter(isTopSet);
  if (top.length === 0) {
    return {
      reason: "start",
      weightKg: null,
      repTargets: [],
      message:
        rule.loadType === "duration"
          ? `Hold for ${rule.repMin}-${rule.repMax} s`
          : `Pick a load you can lift for ${rule.repMin}-${rule.repMax} clean reps`,
    };
  }
  const topKg = Math.max(...top.map((s) => s.weightKg));
  const atTop = top.filter((s) => s.weightKg === topKg);
  const allAtTop = atTop.length === top.length;

  if (rule.loadType === "duration") {
    const done = top.every((s) => s.reps >= rule.repMax);
    return {
      reason: done ? "increase" : "repeat",
      weightKg: topKg,
      repTargets: top.map((s) => (done ? s.reps + 5 : Math.min(rule.repMax, s.reps + 5))),
      message: done ? "Every hold hit the top of the range: add 5 s" : "Add a few seconds to each hold",
    };
  }

  if (allAtTop && atTop.every((s) => s.reps >= rule.repMax) && rule.increment > 0) {
    const next = roundLoad(topKg + rule.increment);
    return {
      reason: "increase",
      weightKg: next,
      repTargets: top.map(() => rule.repMin),
      message: `All sets hit ${rule.repMax}: go up to ${formatKg(next)} kg`,
    };
  }

  const prevTop = before.filter(isTopSet);
  const prevAtSame = prevTop.filter((s) => s.weightKg === topKg);
  const failing = atTop.every((s) => s.reps < rule.repMin);
  const failedBefore = prevAtSame.length > 0 && prevAtSame.every((s) => s.reps < rule.repMin);
  if (failing && failedBefore && rule.increment > 0) {
    const next = roundLoad(topKg - rule.increment);
    return {
      reason: "reduce",
      weightKg: next,
      repTargets: top.map(() => rule.repMin),
      message: `Under ${rule.repMin} reps twice: drop to ${formatKg(next)} kg and build back up`,
    };
  }

  return {
    reason: "repeat",
    weightKg: topKg,
    repTargets: top.map((s) => (s.weightKg === topKg ? Math.min(rule.repMax, Math.max(rule.repMin, s.reps + 1)) : rule.repMin)),
    message: `Stay at ${formatKg(topKg)} kg and beat last time's reps`,
  };
}

/** One number per session for spotting stalls. */
export function sessionScore(sets: LoggedSet[], loadType: LoadType): number {
  const top = sets.filter(isTopSet);
  if (top.length === 0) return 0;
  if (loadType === "weight") return Math.max(...top.map((s) => e1rm(s.weightKg, s.reps)));
  // bodyweight / duration: total reps (or seconds) plus credit for added load
  const maxAdded = Math.max(...top.map((s) => s.weightKg));
  return top.reduce((sum, s) => sum + s.reps, 0) + Math.max(0, maxAdded) * 2;
}

export const STALL_SESSIONS = 3;

/**
 * Stalled: the last 3 sessions never beat the best score from before them.
 * `scores` is oldest first.
 */
export function isStalled(scores: number[], window = STALL_SESSIONS): boolean {
  if (scores.length < window + 1) return false;
  const earlierBest = Math.max(...scores.slice(0, scores.length - window));
  const recentBest = Math.max(...scores.slice(-window));
  return earlierBest > 0 && recentBest <= earlierBest;
}

export type DeloadAdvice = { kind: "none" } | { kind: "soon"; weeks: number } | { kind: "now"; weeks: number; stalled: number };

/**
 * A lighter week every 6-8 weeks, or sooner when several lifts stall.
 * `since` is the later of the rotation start and the last deload.
 */
export function deloadAdvice(since: ISODate, today: ISODate, stalledLifts: number): DeloadAdvice {
  const weeks = Math.floor(daysBetween(since, today) / 7);
  if (weeks >= 8 || (stalledLifts >= 3 && weeks >= 3)) return { kind: "now", weeks, stalled: stalledLifts };
  if (weeks >= 6) return { kind: "soon", weeks };
  return { kind: "none" };
}
