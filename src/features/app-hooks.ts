/**
 * Hooks for the signed-in screens: the user's units, split and day names in
 * the current language (the same helpers as the web app's app-context).
 */
import { useMemo } from "react";
import { useApp } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { dayTypeLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { OWNER_SPLIT, type Split } from "@/shared/split";
import { formatWeight, kgTo, stepIn, toKg, weightUnit, type WeightUnit } from "@/shared/units";

export interface Units {
  unit: WeightUnit;
  /** "kg" or "lb" in the reader's language */
  label: string;
  /** kg -> number in the display unit */
  toDisplay: (kg: number) => number;
  /** display unit -> kg */
  toKg: (value: number) => number;
  /** "42.5" in the display unit */
  w: (kg: number) => string;
  /** a kg step as the step in the display unit */
  step: (kgStep: number) => number;
}

/** Weight display in the lifter's units (stored values are always kg). */
export function useUnits(): Units {
  const system = useApp((s) => s.snapshot?.units ?? "metric");
  const t = useT(common);
  const unit = weightUnit(system);
  return useMemo(
    () => ({
      unit,
      label: t(unit === "lb" ? "unit.lb" : "unit.kg"),
      toDisplay: (kg: number) => kgTo(kg, unit),
      toKg: (v: number) => toKg(v, unit),
      w: (kg: number) => formatWeight(kg, unit),
      step: (kgStep: number) => stepIn(kgStep, unit),
    }),
    [unit, t],
  );
}

/** The user's split (server-defined; the 3-Day Rotation until the first download). */
export function useSplit(): { split: Split; restDays: number[] } {
  const split = useApp((s) => s.snapshot?.split ?? OWNER_SPLIT);
  const restDays = useApp((s) => s.snapshot?.restDays ?? [5]);
  return { split, restDays };
}

/** Names day types from the user's split, in the current language. */
export function useDayLabel(): (key: string) => string {
  const { split } = useSplit();
  const { lang } = useLang();
  return useMemo(() => (key: string) => dayTypeLabel(key, split, lang), [split, lang]);
}
