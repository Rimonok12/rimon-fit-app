import { describe, expect, it } from "vitest";
import { heatmap, trainingStreak } from "./streak";

describe("streak", () => {
  it("does not let Friday break the streak", () => {
    // Sat 19 .. Thu 24 trained, Fri 25 rest, Sat 26 trained
    const d = new Set(["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-26"]);
    expect(trainingStreak(d, "2026-12-26")).toEqual({ current: 7, best: 7 });
  });

  it("an untrained today keeps yesterday's streak", () => {
    const d = new Set(["2026-12-19", "2026-12-20"]);
    expect(trainingStreak(d, "2026-12-21").current).toBe(2);
  });

  it("a missed non-Friday breaks it", () => {
    const d = new Set(["2026-12-19", "2026-12-20", "2026-12-22"]);
    const s = trainingStreak(d, "2026-12-22");
    expect(s.current).toBe(1);
    expect(s.best).toBe(2);
  });

  it("is zero with no training", () => {
    expect(trainingStreak(new Set(), "2026-12-22")).toEqual({ current: 0, best: 0 });
  });

  it("builds heatmap levels and marks Fridays", () => {
    const cells = heatmap(new Map([["2026-12-24", 18], ["2026-12-26", 4]]), "2026-12-24", "2026-12-26");
    expect(cells.map((c) => [c.level, c.rest])).toEqual([[3, false], [0, true], [1, false]]);
  });
});
