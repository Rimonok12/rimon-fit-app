/**
 * Calorie and macro targets (Mifflin-St Jeor). An estimate to steer a
 * recomposition, not medical advice.
 */
import { addDays, type ISODate } from "./dates";

export type Sex = "male" | "female";

export interface BodyProfile {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  /** goal body weight, kg: protein is set from this */
  goalWeightKg: number;
  /** 1.2 desk job ... 1.55 training 6 days ... 1.725 very active */
  activityFactor: number;
  /** daily deficit below maintenance, kcal (negative = surplus) */
  deficitKcal: number;
  proteinPerKgGoal: number;
  fatPerKgBody: number;
}

export const DEFAULT_PROFILE: BodyProfile = {
  sex: "male",
  birthYear: 1999,
  heightCm: 172.7,
  goalWeightKg: 80,
  activityFactor: 1.55,
  deficitKcal: 550,
  proteinPerKgGoal: 2,
  fatPerKgBody: 0.8,
};

export interface Targets {
  age: number;
  weightKg: number;
  bmr: number;
  tdee: number;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function ageInYear(birthYear: number, year: number): number {
  return year - birthYear;
}

/** Mifflin-St Jeor basal metabolic rate, kcal/day. */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "male" ? base + 5 : base - 161;
}

/**
 * Daily targets. kcal rounds to the nearest 50, macros to the nearest 5 g;
 * carbs take whatever energy is left after protein and fat. The target never
 * drops below the BMR.
 */
export function dailyTargets(profile: BodyProfile, weightKg: number, year: number): Targets {
  const age = ageInYear(profile.birthYear, year);
  const b = bmr(profile.sex, weightKg, profile.heightCm, age);
  const tdee = b * profile.activityFactor;
  const kcal = Math.max(roundTo(tdee - profile.deficitKcal, 50), roundTo(b, 50));
  const proteinG = roundTo(profile.proteinPerKgGoal * profile.goalWeightKg, 5);
  const fatG = roundTo(profile.fatPerKgBody * weightKg, 5);
  const carbsG = Math.max(0, roundTo((kcal - proteinG * 4 - fatG * 9) / 4, 5));
  return {
    age,
    weightKg,
    bmr: Math.round(b),
    tdee: Math.round(tdee),
    kcal,
    proteinG,
    fatG,
    carbsG,
  };
}

export interface WeightEntry {
  date: ISODate;
  weightKg: number;
}

/**
 * Mean of the weigh-ins in the 7 days ending on `date` (inclusive). Falls back
 * to the latest weigh-in on or before the date, then to null.
 */
export function sevenDayAverage(entries: WeightEntry[], date: ISODate): number | null {
  const from = addDays(date, -6);
  const window = entries.filter((e) => e.date >= from && e.date <= date);
  if (window.length > 0) {
    const sum = window.reduce((s, e) => s + e.weightKg, 0);
    return Math.round((sum / window.length) * 100) / 100;
  }
  const earlier = entries.filter((e) => e.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1));
  return earlier[0]?.weightKg ?? null;
}

/** 7-day moving average for every date that has a weigh-in (for the trend chart). */
export function movingAverageSeries(entries: WeightEntry[]): { date: ISODate; weightKg: number; avgKg: number }[] {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.map((e) => ({ date: e.date, weightKg: e.weightKg, avgKg: sevenDayAverage(sorted, e.date) ?? e.weightKg }));
}

/** Waist-to-height ratio; under 0.5 is the usual healthy guide. */
export function waistToHeight(waistCm: number, heightCm: number): number {
  return Math.round((waistCm / heightCm) * 1000) / 1000;
}

/**
 * Rough cardio energy estimate from MET minutes:
 * kcal = MET x 3.5 x kg / 200 per minute.
 */
export function cardioKcal(met: number, weightKg: number, minutes: number): number {
  return Math.round(((met * 3.5 * weightKg) / 200) * minutes);
}

/** Typical MET values at a moderate, steady effort (Compendium of Physical Activities ranges). */
export const CARDIO_MET: Record<string, number> = {
  "treadmill-incline-walk": 6,
  "treadmill-run": 9.8,
  "outdoor-run": 9.8,
  "stationary-bike": 7,
  "recumbent-bike": 5.5,
  "air-bike": 8.5,
  "rowing-machine": 7,
  elliptical: 5,
  "stair-climber": 9,
  "ski-erg": 7.5,
  "jump-rope": 11,
  "sled-push": 8,
};

export function metFor(exerciseId: string): number {
  return CARDIO_MET[exerciseId] ?? 6;
}
