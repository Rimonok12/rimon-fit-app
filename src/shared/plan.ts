/**
 * Turning a template into today's exercise list, and finding swaps.
 */
import type { ExerciseDef } from "./library-types";
import { groupOf } from "./muscles";
import type { TemplateItem } from "./templates";

export const DEFAULT_REP_RANGE = { min: 8, max: 12 } as const;

/** A library exercise merged with the owner's own settings for it. */
export interface Exercise extends Omit<ExerciseDef, "repMin" | "repMax"> {
  custom: boolean;
  archived: boolean;
  /** pain/injury flag: swapped out of plans until cleared */
  injured: boolean;
  note: string | null;
  machineSetting: string | null;
  repMin: number;
  repMax: number;
}

export interface ExercisePrefs {
  increment?: number | null;
  repMin?: number | null;
  repMax?: number | null;
  restSec?: number | null;
  note?: string | null;
  machineSetting?: string | null;
  injured?: boolean;
  archived?: boolean;
}

export function resolveExercise(def: ExerciseDef, prefs: ExercisePrefs = {}, custom = false): Exercise {
  const repMin = prefs.repMin ?? def.repMin ?? DEFAULT_REP_RANGE.min;
  const repMax = Math.max(repMin, prefs.repMax ?? def.repMax ?? DEFAULT_REP_RANGE.max);
  return {
    ...def,
    increment: prefs.increment ?? def.increment,
    restSec: prefs.restSec ?? def.restSec,
    repMin,
    repMax,
    custom,
    archived: prefs.archived ?? false,
    injured: prefs.injured ?? false,
    note: prefs.note ?? null,
    machineSetting: prefs.machineSetting ?? null,
  };
}

/**
 * Candidates to replace `target`: same muscle group, strength work only,
 * not archived, not flagged for pain, not already in the session. Ranked:
 * same pattern and muscle, same pattern, same muscle, same group; then
 * same equipment, then name.
 */
export function swapOptions(target: Exercise, all: Iterable<Exercise>, exclude: Set<string> = new Set()): Exercise[] {
  const group = groupOf(target.muscle);
  const scored: { ex: Exercise; score: number }[] = [];
  for (const ex of all) {
    if (ex.id === target.id || exclude.has(ex.id) || ex.archived || ex.injured) continue;
    if (ex.category !== target.category) continue;
    const sameMuscle = ex.muscle === target.muscle;
    const sameGroup = group !== null && groupOf(ex.muscle) === group;
    if (!sameMuscle && !sameGroup) continue;
    const samePattern = ex.pattern === target.pattern;
    let score = sameMuscle && samePattern ? 40 : samePattern ? 30 : sameMuscle ? 20 : 10;
    if (ex.equipment === target.equipment) score += 1;
    scored.push({ ex, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name)).map((s) => s.ex);
}

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  group: string | null;
  /** set when the template exercise was replaced automatically */
  swappedFrom: string | null;
}

/**
 * Today's list from a template. Exercises flagged for pain (or archived, or
 * missing) are replaced by their best swap so the session still covers the
 * muscle; if nothing fits, the slot is dropped.
 */
export function planSession(items: TemplateItem[], library: Map<string, Exercise>): PlannedExercise[] {
  const chosen = new Set<string>();
  const out: PlannedExercise[] = [];
  for (const item of items) {
    const ex = library.get(item.exerciseId);
    if (ex && !ex.injured && !ex.archived && !chosen.has(ex.id)) {
      chosen.add(ex.id);
      out.push({ exerciseId: ex.id, sets: item.sets, group: item.group ?? null, swappedFrom: null });
      continue;
    }
    if (!ex) continue;
    const reserved = new Set([...chosen, ...items.map((i) => i.exerciseId)]);
    const alt = swapOptions(ex, library.values(), reserved)[0];
    if (!alt) continue;
    chosen.add(alt.id);
    out.push({ exerciseId: alt.id, sets: item.sets, group: item.group ?? null, swappedFrom: ex.id });
  }
  return out;
}
