import { describe, expect, it } from "vitest";
import { onboardingSchema, planFromAnswers, summaryTargets } from "./onboarding";

const answers = {
  name: "Test Lifter",
  sex: "female" as const,
  birthYear: 1998,
  heightCm: 160,
  weightKg: 70,
  goal: "fat_loss" as const,
  experience: "beginner" as const,
  place: "home" as const,
  preset: "full_body" as const,
  restDays: [5, 0, 2, 4],
  units: "metric" as const,
};

describe("onboarding", () => {
  it("validates answers and refuses the custom split here", () => {
    expect(onboardingSchema.safeParse(answers).success).toBe(true);
    expect(onboardingSchema.safeParse({ ...answers, preset: "custom" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...answers, restDays: [0, 1, 2, 3, 4, 5, 6] }).success).toBe(false);
    expect(onboardingSchema.parse(answers).restDays).toEqual([0, 2, 4, 5]);
  });

  it("sets up goal-based calories, protein from goal weight and the chosen split", () => {
    const plan = planFromAnswers(onboardingSchema.parse(answers));
    expect(plan.profile.calorieMode).toBe("goal");
    expect(plan.profile.activityFactor).toBe(1.375);
    // BMI 25 at 160 cm = 64 kg
    expect(plan.profile.goalWeightKg).toBe(64);
    expect(plan.split.preset).toBe("full_body");
    const t = summaryTargets(onboardingSchema.parse(answers), 2026);
    // BMR 10*70 + 6.25*160 - 5*28 - 161 = 1399; x1.375 = 1923.6; -17.5% = 1587 -> 1600 (not below BMR 1400)
    expect(t.bmr).toBe(1399);
    expect(t.kcal).toBe(1600);
    expect(t.proteinG).toBe(130);
  });
});
