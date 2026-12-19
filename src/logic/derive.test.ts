import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { doneSession, iso, op, snapshot } from "./fixtures";

const sid = randomUUID();
const sx = randomUUID();
const start = op("session.start", {
  session: { id: sid, date: "2026-12-19", dayType: "back_biceps", variant: "A", status: "active", startedAt: iso("2026-12-19"), finishedAt: null, note: null },
  exercises: [{ id: sx, sessionId: sid, exerciseId: "lat-pulldown", position: 0, targetSets: 3, group: null, swappedFrom: null, note: null }],
});
const set = (n: number, kg = 60, reps = 10) =>
  op("set.upsert", { id: `00000000-0000-4000-8000-00000000000${n}`, sessionExerciseId: sx, position: n, weightKg: kg, reps, kind: "working", rpe: null, distanceKm: null, inclinePct: null, speedKmh: null, doneAt: iso("2026-12-19", n) });

describe("derive: snapshot + queued ops", () => {
  it("shows a workout started and logged offline", () => {
    const d = derive(snapshot(), [start, set(1), set(2), set(3, 62.5, 8)]);
    const s = d.sessionById.get(sid)!;
    expect(s.session?.status).toBe("active");
    expect(s.sets.map((x) => [x.weightKg, x.reps])).toEqual([
      [60, 10],
      [60, 10],
      [62.5, 8],
    ]);
  });

  it("is idempotent: replaying ops the snapshot already has changes nothing", () => {
    const once = derive(snapshot(), [start, set(1), set(2)]);
    const again = derive(snapshot({ sessions: once.sessions }), [start, set(1), set(2)]);
    expect(again.sessions).toEqual(once.sessions);
  });

  it("applies edits, deletes and finishing in order", () => {
    const finish = op("session.update", { id: sid, status: "done", finishedAt: iso("2026-12-19", 70) });
    const d = derive(snapshot(), [start, set(1), set(2), op("set.delete", { id: "00000000-0000-4000-8000-000000000001" }), set(2, 65, 9), finish]);
    const s = d.sessionById.get(sid)!;
    expect(s.session?.status).toBe("done");
    expect(s.sets.map((x) => [x.weightKg, x.reps])).toEqual([[65, 9]]);
  });

  it("touches sets of sessions already in the snapshot", () => {
    const base = doneSession("2026-12-18", "bench-press", [[60, 10]]);
    const setRow = base.sets[0]!;
    const d = derive(snapshot({ sessions: [base] }), [op("set.upsert", { ...setRow, reps: 11 })]);
    expect(d.sessionById.get(base.session!.id)!.sets[0]!.reps).toBe(11);
  });

  it("drops a deleted session", () => {
    const base = doneSession("2026-12-18", "bench-press", [[60, 10]]);
    const d = derive(snapshot({ sessions: [base] }), [op("session.delete", { id: base.session!.id })]);
    expect(d.sessions).toHaveLength(0);
  });

  it("replays weigh-ins, daily logs and exercise notes", () => {
    const d = derive(snapshot({ weights: [{ date: "2026-12-18", weightKg: 86 }], daily: [{ date: "2026-12-19", kcal: 2000, proteinG: 150, steps: null, waterMl: null, sleepMin: null, note: null }] }), [
      op("bodyweight.upsert", { date: "2026-12-19", weightKg: 85.6 }),
      op("bodyweight.delete", { date: "2026-12-18" }),
      op("daily.upsert", { date: "2026-12-19", steps: 9000 }),
      op("daily.upsert", { date: "2026-12-20", kcal: 2300 }),
      op("exercise.prefs", { exerciseId: "bench-press", machineSetting: "bench 3", injured: true }),
    ]);
    expect(d.weights).toEqual([{ date: "2026-12-19", weightKg: 85.6 }]);
    expect(d.daily.find((x) => x.date === "2026-12-19")).toMatchObject({ kcal: 2000, proteinG: 150, steps: 9000 });
    expect(d.daily.find((x) => x.date === "2026-12-20")).toMatchObject({ kcal: 2300, steps: null });
    expect(d.libraryById.get("bench-press")).toMatchObject({ machineSetting: "bench 3", injured: true });
  });
});
