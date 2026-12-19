import { describe, expect, it } from "vitest";
import { platesFor, warmupRamp } from "./warmup";

describe("warm-up ramp", () => {
  it("ramps a barbell lift at 40/60/80% from the empty bar", () => {
    expect(warmupRamp(100, "barbell")).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 40, reps: 8 },
      { weightKg: 60, reps: 5 },
      { weightKg: 80, reps: 3 },
    ]);
  });

  it("rounds down to loadable steps and drops repeats", () => {
    expect(warmupRamp(62.5, "barbell")).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 25, reps: 8 },
      { weightKg: 37.5, reps: 5 },
      { weightKg: 50, reps: 3 },
    ]);
    expect(warmupRamp(45, "barbell").map((s) => s.weightKg)).toEqual([20, 25, 35]);
  });

  it("uses 2 kg steps for dumbbells and no bar", () => {
    expect(warmupRamp(30, "dumbbell")).toEqual([
      { weightKg: 12, reps: 8 },
      { weightKg: 18, reps: 5 },
      { weightKg: 24, reps: 3 },
    ]);
  });

  it("gives light work a single easy set", () => {
    expect(warmupRamp(16, "dumbbell")).toEqual([{ weightKg: 8, reps: 10 }]);
    expect(warmupRamp(0, "barbell")).toEqual([]);
  });
});

describe("plate calculator", () => {
  it("loads 100 kg on a 20 kg bar", () => {
    expect(platesFor(100)).toEqual({ perSide: [25, 15], totalKg: 100, shortKg: 0 });
  });

  it("handles small plates exactly", () => {
    expect(platesFor(62.5).perSide).toEqual([20, 1.25]);
    expect(platesFor(142.5).perSide).toEqual([25, 25, 10, 1.25]);
  });

  it("reports what it cannot make", () => {
    const r = platesFor(61, 20);
    expect(r.perSide).toEqual([20]);
    expect(r.totalKg).toBe(60);
    expect(r.shortKg).toBe(1);
  });

  it("respects a custom plate set and limited pairs", () => {
    const r = platesFor(120, 20, [20, 10, 5], { 20: 1, 10: 2 });
    expect(r.perSide).toEqual([20, 10, 10, 5, 5]);
    expect(r.totalKg).toBe(120);
  });

  it("an empty bar needs no plates", () => {
    expect(platesFor(20)).toEqual({ perSide: [], totalKg: 20, shortKg: 0 });
    expect(platesFor(10)).toEqual({ perSide: [], totalKg: 20, shortKg: 0 });
  });
});
