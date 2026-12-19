/**
 * Warm-up ramps and the plate calculator.
 */
import type { Equipment } from "./library-types";

export interface WarmupSet {
  weightKg: number;
  reps: number;
}

/** Smallest load step for rounding warm-up weights. */
export function loadStep(equipment: Equipment): number {
  switch (equipment) {
    case "dumbbell":
    case "kettlebell":
      return 2;
    case "barbell":
    case "smith":
    case "ez_bar":
    case "trap_bar":
      return 2.5;
    default:
      return 2.5;
  }
}

/** Empty-bar weight for bar-loaded equipment (0 for everything else). */
export function barWeight(equipment: Equipment, olympicBarKg = 20): number {
  switch (equipment) {
    case "barbell":
      return olympicBarKg;
    case "trap_bar":
      return 25;
    case "ez_bar":
      return 10;
    default:
      return 0;
  }
}

const RAMP = [
  { pct: 0.4, reps: 8 },
  { pct: 0.6, reps: 5 },
  { pct: 0.8, reps: 3 },
] as const;

/**
 * Warm-up ramp at 40/60/80% of the first working weight, rounded down to a
 * loadable step and never below the empty bar. Repeated weights and steps at
 * or above the working weight are dropped. Light work (under 2x the bar, or
 * under 20 kg) gets a single easy set.
 */
export function warmupRamp(workingKg: number, equipment: Equipment, olympicBarKg = 20): WarmupSet[] {
  if (workingKg <= 0) return [];
  const step = loadStep(equipment);
  const bar = barWeight(equipment, olympicBarKg);
  const floorTo = (kg: number) => Math.floor(kg / step + 1e-9) * step;
  if (workingKg < Math.max(20, bar * 2)) {
    const light = Math.max(bar, floorTo(workingKg * 0.5));
    return light > 0 && light < workingKg ? [{ weightKg: light, reps: 10 }] : [];
  }
  const out: WarmupSet[] = [];
  if (bar > 0) out.push({ weightKg: bar, reps: 10 });
  for (const r of RAMP) {
    const kg = Math.max(bar, floorTo(workingKg * r.pct));
    if (kg <= 0 || kg >= workingKg) continue;
    if (out.some((s) => s.weightKg === kg)) continue;
    out.push({ weightKg: kg, reps: r.reps });
  }
  return out;
}

export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateLoad {
  /** plates on ONE side, heaviest first */
  perSide: number[];
  /** what the bar actually weighs with those plates */
  totalKg: number;
  /** target minus total (0 when exact) */
  shortKg: number;
}

/**
 * Plates per side for a target weight. Greedy from the heaviest plate, which
 * is exact for standard plate sets. `available` limits how many pairs of each
 * plate exist (omit for unlimited).
 */
export function platesFor(
  targetKg: number,
  barKg = 20,
  plates: readonly number[] = DEFAULT_PLATES,
  available?: Partial<Record<number, number>>,
): PlateLoad {
  const sorted = [...plates].sort((a, b) => b - a);
  // work in grams to keep the maths exact
  let remaining = Math.round(Math.max(0, targetKg - barKg) * 500); // grams per side
  const perSide: number[] = [];
  for (const p of sorted) {
    const g = Math.round(p * 1000);
    let pairs = available?.[p] ?? Infinity;
    while (remaining >= g && pairs > 0) {
      perSide.push(p);
      remaining -= g;
      pairs--;
    }
  }
  const sideKg = perSide.reduce((s, p) => s + Math.round(p * 1000), 0) / 1000;
  const totalKg = Math.round((barKg + sideKg * 2) * 1000) / 1000;
  return { perSide, totalKg, shortKg: Math.round((Math.max(barKg, targetKg) - totalKg) * 1000) / 1000 };
}
