/**
 * Onboarding: the answers a new lifter gives, and what the app sets up from
 * them (profile, calorie maths, split, rest days, templates).
 */
import { z } from "zod";
import { activityFor, dailyTargets, defaultGoalWeight, GOALS, type BodyProfile, type Goal } from "./calories";
import { EXPERIENCE, PRESET_IDS, TRAINING_PLACES, presetSplit, restDaysSchema, trainingDaysPerWeek, type PresetId, type Split } from "./split";
import { UNIT_SYSTEMS, type UnitSystem } from "./units";

export const LANGS = ["bn", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const onboardingSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sex: z.enum(["male", "female"]),
  birthYear: z.number().int().min(1930).max(2014),
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(30).max(250),
  goal: z.enum(GOALS),
  experience: z.enum(EXPERIENCE),
  place: z.enum(TRAINING_PLACES),
  /** a preset; "custom" is built later in the split builder (Pro) */
  preset: z.enum(PRESET_IDS).exclude(["custom"]),
  restDays: restDaysSchema,
  units: z.enum(UNIT_SYSTEMS),
  language: z.enum(LANGS).optional(),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export interface OnboardingPlan {
  profile: BodyProfile & { startWeightKg: number };
  split: Split;
  restDays: number[];
  units: UnitSystem;
  goal: Goal;
}

/** What the answers set up (pure, so the summary screen and the server agree). */
export function planFromAnswers(a: OnboardingInput): OnboardingPlan {
  const training = trainingDaysPerWeek(a.restDays);
  const profile = {
    sex: a.sex,
    birthYear: a.birthYear,
    heightCm: a.heightCm,
    startWeightKg: a.weightKg,
    goalWeightKg: defaultGoalWeight(a.goal, a.weightKg, a.heightCm),
    activityFactor: activityFor(training),
    deficitKcal: 0,
    proteinPerKgGoal: 2,
    fatPerKgBody: 0.8,
    calorieMode: "goal" as const,
    goal: a.goal,
  };
  return { profile, split: presetSplit(a.preset as Exclude<PresetId, "custom">), restDays: a.restDays, units: a.units, goal: a.goal };
}

/** The daily calorie and protein target the summary shows. */
export function summaryTargets(a: OnboardingInput, year: number) {
  const plan = planFromAnswers(a);
  return dailyTargets(plan.profile, a.weightKg, year);
}
