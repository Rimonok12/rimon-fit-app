/**
 * Strength maths: estimated one-rep max (Epley), personal records, session
 * summaries and weekly hard sets per muscle group.
 */
import { weekStart, type ISODate } from "./dates";
import type { LoadType, Muscle } from "./library-types";
import { groupOf, type VolumeGroup } from "./muscles";

export const SET_KINDS = ["warmup", "working", "drop", "failure"] as const;
export type SetKind = (typeof SET_KINDS)[number];

export interface LoggedSet {
  weightKg: number;
  reps: number;
  kind: SetKind;
  rpe?: number | null;
}

/** Sets that count toward weekly volume (everything except warm-ups). */
export function isHardSet(set: LoggedSet): boolean {
  return set.kind !== "warmup" && set.reps > 0;
}

/** Sets that drive progression: straight working sets and sets to failure. */
export function isTopSet(set: LoggedSet): boolean {
  return (set.kind === "working" || set.kind === "failure") && set.reps > 0;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Epley: 1RM = w x (1 + reps / 30). A single is its own 1RM. */
export function e1rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return round1(weightKg * (1 + reps / 30));
}

export function setE1rm(set: LoggedSet, loadType: LoadType): number {
  if (loadType !== "weight" || !isHardSet(set)) return 0;
  return e1rm(set.weightKg, set.reps);
}

export interface DatedSet extends LoggedSet {
  id: string;
  exerciseId: string;
  date: ISODate;
  /** order within the day (session start time + position) */
  order: number;
}

export interface ExerciseRecord {
  exerciseId: string;
  bestE1rm: number;
  bestE1rmDate: ISODate | null;
  bestE1rmSet: { weightKg: number; reps: number } | null;
  heaviestKg: number;
  heaviestDate: ISODate | null;
  mostReps: number;
}

export interface PrScan {
  records: Map<string, ExerciseRecord>;
  /** ids of sets that beat the previous best e1RM or heaviest weight */
  prSetIds: Set<string>;
}

/**
 * Walks every hard set in time order. A set is a PR when it beats an earlier
 * record for that exercise (first-ever sets only set the baseline).
 */
export function scanRecords(sets: DatedSet[], loadTypes: Map<string, LoadType>): PrScan {
  const sorted = [...sets].filter(isHardSet).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order));
  const records = new Map<string, ExerciseRecord>();
  const prSetIds = new Set<string>();
  for (const s of sorted) {
    const loadType = loadTypes.get(s.exerciseId) ?? "weight";
    if (loadType === "cardio" || loadType === "duration") continue;
    const est = setE1rm(s, loadType);
    let rec = records.get(s.exerciseId);
    if (!rec) {
      rec = {
        exerciseId: s.exerciseId,
        bestE1rm: est,
        bestE1rmDate: est > 0 ? s.date : null,
        bestE1rmSet: est > 0 ? { weightKg: s.weightKg, reps: s.reps } : null,
        heaviestKg: s.weightKg,
        heaviestDate: s.date,
        mostReps: s.reps,
      };
      records.set(s.exerciseId, rec);
      continue;
    }
    let pr = false;
    if (est > rec.bestE1rm) {
      pr = rec.bestE1rm > 0;
      rec.bestE1rm = est;
      rec.bestE1rmDate = s.date;
      rec.bestE1rmSet = { weightKg: s.weightKg, reps: s.reps };
    }
    if (s.weightKg > rec.heaviestKg) {
      pr = true;
      rec.heaviestKg = s.weightKg;
      rec.heaviestDate = s.date;
    }
    if (loadType === "bodyweight" && s.weightKg >= rec.heaviestKg && s.reps > rec.mostReps) pr = true;
    if (s.reps > rec.mostReps) rec.mostReps = s.reps;
    if (pr) prSetIds.add(s.id);
  }
  return { records, prSetIds };
}

export interface SessionSummary {
  durationMin: number | null;
  hardSets: number;
  totalReps: number;
  /** kg x reps over hard sets with positive load */
  volumeKg: number;
}

export function summarizeSession(sets: LoggedSet[], startedAt: string | null, finishedAt: string | null): SessionSummary {
  const hard = sets.filter(isHardSet);
  const durationMin =
    startedAt && finishedAt ? Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 60000)) : null;
  return {
    durationMin,
    hardSets: hard.length,
    totalReps: hard.reduce((s, x) => s + x.reps, 0),
    volumeKg: Math.round(hard.reduce((s, x) => s + Math.max(0, x.weightKg) * x.reps, 0)),
  };
}

export interface VolumeSet extends LoggedSet {
  date: ISODate;
  muscle: Muscle;
  secondary: Muscle[];
}

export interface WeekVolume {
  weekStart: ISODate;
  sets: Record<VolumeGroup, number>;
  tonnageKg: number;
}

function emptyGroups(): Record<VolumeGroup, number> {
  return { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, quads: 0, hamstrings: 0, glutes: 0, calves: 0, core: 0 };
}

/**
 * Hard sets per muscle group per training week (Saturday to Friday). The
 * primary muscle counts a full set; each secondary muscle in a different group
 * counts half a set (fractional counting).
 */
export function weeklyVolume(sets: VolumeSet[]): WeekVolume[] {
  const weeks = new Map<ISODate, WeekVolume>();
  for (const s of sets) {
    if (!isHardSet(s)) continue;
    const key = weekStart(s.date);
    let w = weeks.get(key);
    if (!w) {
      w = { weekStart: key, sets: emptyGroups(), tonnageKg: 0 };
      weeks.set(key, w);
    }
    const primary = groupOf(s.muscle);
    if (primary) w.sets[primary] += 1;
    const seen = new Set<VolumeGroup>(primary ? [primary] : []);
    for (const m of s.secondary) {
      const g = groupOf(m);
      if (!g || seen.has(g)) continue;
      seen.add(g);
      w.sets[g] += 0.5;
    }
    w.tonnageKg += Math.max(0, s.weightKg) * s.reps;
  }
  return [...weeks.values()]
    .map((w) => ({ ...w, tonnageKg: Math.round(w.tonnageKg) }))
    .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));
}
