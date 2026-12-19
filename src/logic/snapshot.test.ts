import { describe, expect, it } from "vitest";
import { buildSnapshot, type ExportBody } from "./snapshot";
import { LIBRARY, SETTINGS } from "./fixtures";
import { DEFAULT_TEMPLATES } from "@/shared/templates";

describe("snapshot from /api/v1/export", () => {
  it("turns nested sessions into replayable workout state", () => {
    const exp: ExportBody = {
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
  });
});
