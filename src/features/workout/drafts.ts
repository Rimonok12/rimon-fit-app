/**
 * Unfinished set values (weight and reps typed but not ticked yet), kept on
 * the device per workout so they survive leaving the screen or a restart.
 */
import { useCallback, useState } from "react";
import { kvGetSync, kvSetSync, kvDelSync } from "@/data/db";
import type { Exercise } from "@/shared/plan";
import type { Suggestion } from "@/shared/progression";
import { isTopSet, type SetKind } from "@/shared/strength";
import { suggestNextIn, type WeightUnit } from "@/shared/units";
import type { PastSession } from "@/logic/views";

export interface Draft {
  weightKg: number;
  reps: number;
  kind: SetKind;
  distanceKm?: number | null;
  touched?: boolean;
}

export type Drafts = Record<string, Draft[]>;

export function useDrafts(sessionId: string) {
  const key = `drafts:${sessionId}`;
  const [drafts, setDrafts] = useState<Drafts>(() => kvGetSync<Drafts>(key) ?? {});
  const save = useCallback(
    (update: (d: Drafts) => Drafts) => {
      setDrafts((prev) => {
        const next = update(prev);
        try {
          kvSetSync(key, next);
        } catch {}
        return next;
      });
    },
    [key],
  );
  const clear = useCallback(() => {
    try {
      kvDelSync(key);
    } catch {}
  }, [key]);
  return [drafts, save, clear] as const;
}

/** The next load and reps by double progression, in the lifter's unit (same as the web app). */
export function suggestionFor(ex: Exercise, last: PastSession[], unit: WeightUnit = "kg"): Suggestion {
  return suggestNextIn(unit, { repMin: ex.repMin, repMax: ex.repMax, increment: ex.increment, loadType: ex.loadType }, last[0]?.sets ?? [], last[1]?.sets ?? []);
}

/**
 * Default values for the i-th working set still to do (same rules as the web
 * app). With progression hints (Pro) the suggested next load and reps;
 * without them the same weight and reps as last time.
 */
export function defaultDraft(ex: Exercise, last: PastSession[], index: number, carryKg: number | null, hints = true, unit: WeightUnit = "kg"): Draft {
  const s: Pick<Suggestion, "weightKg" | "repTargets"> = hints ? suggestionFor(ex, last, unit) : { weightKg: null, repTargets: [] };
  const prevTop = (last[0]?.sets ?? []).filter(isTopSet);
  const weight = carryKg ?? s.weightKg ?? prevTop[index]?.weightKg ?? prevTop[0]?.weightKg ?? (ex.loadType === "weight" ? 20 : 0);
  const reps = ex.loadType === "cardio" ? (prevTop[0]?.reps ?? 20) : (s.repTargets[index] ?? prevTop[index]?.reps ?? ex.repMin);
  return { weightKg: weight, reps, kind: "working", distanceKm: null };
}
