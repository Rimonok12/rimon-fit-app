/**
 * Units. Everything is stored in kilograms and centimetres; people may see and
 * type pounds and feet/inches instead.
 */
import type { LoggedSet } from "./strength";
import { suggestNext, type ProgressionRule, type Suggestion } from "./progression";

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];
export type WeightUnit = "kg" | "lb";

export const LB_PER_KG = 2.2046226218;

export function weightUnit(system: UnitSystem): WeightUnit {
  return system === "imperial" ? "lb" : "kg";
}

/** kg to the display unit: kg keep their 0.01 precision (41.25 stays 41.25), pounds round to 0.1. */
export function kgTo(kg: number, unit: WeightUnit): number {
  if (unit === "kg") return Math.round(kg * 100) / 100;
  return Math.round(kg * LB_PER_KG * 10) / 10;
}

/** A display value back to kg, rounded to 0.01 kg (the database keeps 2 decimals). */
export function toKg(value: number, unit: WeightUnit): number {
  const kg = unit === "lb" ? value / LB_PER_KG : value;
  return Math.round(kg * 100) / 100;
}

/** "42.5", "41.25" or "93.7" (no trailing zeros). */
export function formatWeight(kg: number, unit: WeightUnit): string {
  return String(kgTo(kg, unit));
}

/** Weight step in pounds for a kg step: 2.5 kg plates become 5 lb, small steps 2.5 lb. */
export function lbStepFor(kgStep: number): number {
  if (kgStep <= 0) return 0;
  return kgStep >= 1.75 ? 5 : 2.5;
}

/** The step a weight stepper uses in the display unit. */
export function stepIn(kgStep: number, unit: WeightUnit): number {
  return unit === "lb" ? lbStepFor(kgStep) : kgStep;
}

export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const total = cm / 2.54;
  let ft = Math.floor(total / 12);
  let inch = Math.round(total - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
}

export function ftInToCm(ft: number, inch: number): number {
  return Math.round((ft * 12 + inch) * 2.54 * 10) / 10;
}

/**
 * Progression in the lifter's own unit: in pounds the next weight moves in
 * 5 lb (or 2.5 lb) steps and lands on whole pounds, then goes back to kg.
 */
export function suggestNextIn(unit: WeightUnit, rule: ProgressionRule, last: LoggedSet[], before: LoggedSet[] = []): Suggestion {
  if (unit === "kg") return suggestNext(rule, last, before);
  const conv = (s: LoggedSet): LoggedSet => ({ ...s, weightKg: kgTo(s.weightKg, "lb") });
  const s = suggestNext({ ...rule, increment: lbStepFor(rule.increment) }, last.map(conv), before.map(conv));
  return { ...s, weightKg: s.weightKg === null ? null : toKg(s.weightKg, "lb") };
}
