import { describe, expect, it } from "vitest";
import { bmr, cardioKcal, dailyTargets, DEFAULT_PROFILE, movingAverageSeries, roundTo, sevenDayAverage, waistToHeight } from "./calories";

describe("calories", () => {
  it("matches the owner's numbers at 86 kg in 2026", () => {
    const t = dailyTargets(DEFAULT_PROFILE, 86, 2026);
    expect(t.age).toBe(27);
    expect(bmr("male", 86, 172.7, 27)).toBeCloseTo(1809.375, 6);
    expect(t.bmr).toBe(1809);
    expect(t.tdee).toBe(2805);
    expect(t.kcal).toBe(2250);
    expect(t.proteinG).toBe(160);
    expect(t.fatG).toBe(70);
    expect(t.carbsG).toBe(245);
    // macros add up to the target
    expect(t.proteinG * 4 + t.fatG * 9 + t.carbsG * 4).toBe(2250);
  });

  it("recalculates as body weight drops", () => {
    const t = dailyTargets(DEFAULT_PROFILE, 80, 2027);
    expect(t.age).toBe(28);
    // 10*80 + 6.25*172.7 - 5*28 + 5 = 1744.375; x1.55 = 2703.78; -550 = 2153.78 -> 2150
    expect(t.kcal).toBe(2150);
    expect(t.fatG).toBe(65);
    expect(t.proteinG).toBe(160);
    expect(t.carbsG).toBe(roundTo((2150 - 640 - 585) / 4, 5));
  });

  it("never sets the target below BMR", () => {
    const t = dailyTargets({ ...DEFAULT_PROFILE, deficitKcal: 2000 }, 86, 2026);
    expect(t.kcal).toBe(1800);
  });

  it("uses the female constant", () => {
    expect(bmr("female", 60, 165, 30)).toBeCloseTo(600 + 1031.25 - 150 - 161, 6);
  });

  it("averages the last seven days of weigh-ins", () => {
    const entries = [
      { date: "2026-12-10", weightKg: 90 },
      { date: "2026-12-13", weightKg: 87 },
      { date: "2026-12-15", weightKg: 86 },
      { date: "2026-12-19", weightKg: 85 },
    ];
    expect(sevenDayAverage(entries, "2026-12-19")).toBe(86);
    // nothing in the window -> latest earlier weigh-in
    expect(sevenDayAverage(entries, "2026-12-30")).toBe(85);
    expect(sevenDayAverage([], "2026-12-30")).toBeNull();
    const series = movingAverageSeries(entries);
    expect(series.map((s) => s.avgKg)).toEqual([90, 88.5, 87.67, 86]);
  });

  it("computes waist-to-height and cardio estimates", () => {
    expect(waistToHeight(90, 172.7)).toBe(0.521);
    expect(cardioKcal(8, 86, 30)).toBe(361);
  });
});

describe("cardio MET", () => {
  it("has a value for known machines and a fallback", async () => {
    const { metFor } = await import("./calories");
    expect(metFor("rowing-machine")).toBe(7);
    expect(metFor("unknown")).toBe(6);
  });
});
