import { describe, expect, it } from "vitest";
import { e1rm, scanRecords, summarizeSession, weeklyVolume, type DatedSet } from "./strength";

describe("e1RM", () => {
  it("uses Epley", () => {
    expect(e1rm(100, 10)).toBe(133.3);
    expect(e1rm(60, 8)).toBe(76);
    expect(e1rm(140, 1)).toBe(140);
    expect(e1rm(0, 10)).toBe(0);
  });
});

describe("records", () => {
  const set = (id: string, date: string, weightKg: number, reps: number, order = 0, exerciseId = "bench-press"): DatedSet => ({
    id, exerciseId, date, order, weightKg, reps, kind: "working",
  });

  it("sets a baseline, then flags real PRs", () => {
    const sets = [
      set("a", "2026-12-20", 60, 10),
      set("b", "2026-12-20", 60, 9, 1),
      set("c", "2026-12-23", 62.5, 8),
      set("d", "2026-12-26", 60, 12),
    ];
    const { records, prSetIds } = scanRecords(sets, new Map([["bench-press", "weight"]]));
    expect(prSetIds.has("a")).toBe(false);
    expect(prSetIds.has("b")).toBe(false);
    expect(prSetIds.has("c")).toBe(true); // heavier
    expect(prSetIds.has("d")).toBe(true); // 60x12 = 84 > 80
    const r = records.get("bench-press")!;
    expect(r.bestE1rm).toBe(84);
    expect(r.heaviestKg).toBe(62.5);
    expect(r.mostReps).toBe(12);
  });

  it("ignores warm-ups", () => {
    const sets: DatedSet[] = [
      { ...set("w", "2026-12-20", 100, 1), kind: "warmup" },
      set("x", "2026-12-20", 60, 10),
    ];
    const { records } = scanRecords(sets, new Map());
    expect(records.get("bench-press")!.heaviestKg).toBe(60);
  });
});

describe("session summary and weekly volume", () => {
  it("summarises duration, sets and volume", () => {
    const s = summarizeSession(
      [
        { weightKg: 20, reps: 10, kind: "warmup" },
        { weightKg: 60, reps: 10, kind: "working" },
        { weightKg: 60, reps: 8, kind: "failure" },
        { weightKg: -10, reps: 8, kind: "working" },
      ],
      "2026-12-19T10:00:00Z",
      "2026-12-19T11:05:30Z",
    );
    expect(s).toEqual({ durationMin: 66, hardSets: 3, totalReps: 26, volumeKg: 1080 });
  });

  it("counts primary sets fully and other-group secondaries as half", () => {
    const weeks = weeklyVolume([
      { date: "2026-12-19", muscle: "chest", secondary: ["front_delts", "triceps"], weightKg: 60, reps: 10, kind: "working" },
      { date: "2026-12-20", muscle: "chest", secondary: ["front_delts", "triceps"], weightKg: 60, reps: 10, kind: "working" },
      { date: "2026-12-20", muscle: "chest", secondary: [], weightKg: 20, reps: 10, kind: "warmup" },
      { date: "2026-12-26", muscle: "lats", secondary: ["back", "biceps"], weightKg: 50, reps: 10, kind: "working" },
    ]);
    expect(weeks).toHaveLength(2);
    expect(weeks[0]!.weekStart).toBe("2026-12-19");
    expect(weeks[0]!.sets.chest).toBe(2);
    expect(weeks[0]!.sets.triceps).toBe(1);
    expect(weeks[0]!.sets.shoulders).toBe(1);
    expect(weeks[0]!.tonnageKg).toBe(1200);
    // lats + back are the same group: no double count
    expect(weeks[1]!.sets.back).toBe(1);
    expect(weeks[1]!.sets.biceps).toBe(0.5);
  });
});
