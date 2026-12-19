import { describe, expect, it } from "vitest";
import { buildSnapshot, type SnapshotBody } from "./snapshot";
import { LIBRARY, SETTINGS } from "./fixtures";
import { DEFAULT_TEMPLATES } from "@/shared/templates";

describe("snapshot from /api/v1/snapshot", () => {
  it("turns nested sessions into replayable workout state", () => {
    const exp: SnapshotBody = {
      settings: { ...SETTINGS, updatedAt: undefined },
      templates: DEFAULT_TEMPLATES,
      sessions: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          date: "2026-12-19",
          dayType: "back_biceps",
          variant: "A",
          status: "done",
          startedAt: "2026-12-19T04:00:00.000Z",
          finishedAt: "2026-12-19T05:00:00.000Z",
          note: null,
          exercises: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              exerciseId: "lat-pulldown",
              position: 0,
              targetSets: 3,
              group: null,
              swappedFrom: null,
              note: null,
              sets: [
                { id: "33333333-3333-4333-8333-333333333332", position: 1, weightKg: 60, reps: 9, kind: "working", rpe: 8, distanceKm: null, inclinePct: null, speedKmh: null, doneAt: "2026-12-19T04:10:00.000Z" },
                { id: "33333333-3333-4333-8333-333333333331", position: 0, weightKg: 60, reps: 10, kind: "working", rpe: null, distanceKm: null, inclinePct: null, speedKmh: null, doneAt: "2026-12-19T04:05:00.000Z" },
              ],
            },
          ],
        },
      ],
      bodyWeights: [{ date: "2026-12-19", weightKg: 86 }, { date: "2026-12-17", weightKg: 86.4 }],
      dailyLogs: [],
      cardio: [],
      measurements: [],
    };
    const s = buildSnapshot(exp, LIBRARY, [], 123);
    expect(s.fetchStartedAt).toBe(123);
    expect(s.settings.timezone).toBe("Asia/Dhaka");
    const w = s.sessions[0]!;
    expect(w.session?.id).toBe("11111111-1111-4111-8111-111111111111");
    expect(w.exercises[0]?.sessionId).toBe(w.session?.id);
    expect(w.sets.map((x) => x.reps)).toEqual([10, 9]);
    expect(s.weights.map((x) => x.date)).toEqual(["2026-12-17", "2026-12-19"]);
    // no split sent: the 3-Day Rotation with Friday rest
    expect(s.split.preset).toBe("rotation3");
    expect(s.restDays).toEqual([5]);
    expect(s.units).toBe("metric");
  });

  it("keeps the server-defined split, rest days, units, plan locks and account", () => {
    const body: SnapshotBody = {
      settings: { ...SETTINGS, goal: "muscle_gain", calorieMode: "goal" },
      templates: {},
      sessions: [],
      bodyWeights: [],
      dailyLogs: [],
      cardio: [],
      measurements: [],
      split: { preset: "upper_lower", days: [{ key: "upper", muscles: ["chest", "back"] }, { key: "lower", muscles: ["quads"] }] },
      restDays: [2, 4, 5],
      units: "imperial",
      locked: ["daily", "cardio", "measurements"],
    };
    const s = buildSnapshot(body, LIBRARY, [], 1);
    expect(s.split.days.map((d) => d.key)).toEqual(["upper", "lower"]);
    expect(s.restDays).toEqual([2, 4, 5]);
    expect(s.units).toBe("imperial");
    expect(s.locked).toContain("daily");
    expect(s.settings.calorieMode).toBe("goal");
  });

  it("an invalid split falls back instead of breaking the app", () => {
    const s = buildSnapshot(
      { settings: { ...SETTINGS }, templates: DEFAULT_TEMPLATES, sessions: [], bodyWeights: [], dailyLogs: [], cardio: [], measurements: [], split: { preset: "nope", days: [] }, restDays: [9] },
      LIBRARY,
      [],
      1,
    );
    expect(s.split.preset).toBe("rotation3");
    expect(s.restDays).toEqual([5]);
  });
});
