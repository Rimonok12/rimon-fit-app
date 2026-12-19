import { describe, expect, it } from "vitest";
import { applyOp, emptyWorkout, opSchema, replay, syncRequestSchema, type Op } from "./workout-ops";

const S = "11111111-1111-4111-8111-111111111111";
const X1 = "22222222-2222-4222-8222-222222222222";
const X2 = "33333333-3333-4333-8333-333333333333";
const SET1 = "44444444-4444-4444-8444-444444444444";
let k = 0;
const op = (type: Op["type"], data: unknown): Op =>
  opSchema.parse({ opId: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++k).padStart(12, "0")}`, at: "2026-12-19T10:00:00+06:00", type, data });

const start = () =>
  op("session.start", {
    session: { id: S, date: "2026-12-19", dayType: "back_biceps", variant: "A", status: "active", startedAt: "2026-12-19T10:00:00+06:00", finishedAt: null, note: null },
    exercises: [
      { id: X1, sessionId: S, exerciseId: "lat-pulldown", position: 0, targetSets: 4, group: null, swappedFrom: null },
      { id: X2, sessionId: S, exerciseId: "barbell-row", position: 1, targetSets: 3, group: null, swappedFrom: null },
    ],
  });

const set = (weightKg: number, reps: number) =>
  op("set.upsert", { id: SET1, sessionExerciseId: X1, position: 0, weightKg, reps, kind: "working", rpe: null, doneAt: "2026-12-19T10:05:00+06:00" });

describe("workout ops", () => {
  it("validates ops strictly", () => {
    expect(() => op("set.upsert", { id: "nope" })).toThrow();
    expect(syncRequestSchema.safeParse({ ops: [] }).success).toBe(false);
    expect(() =>
      op("set.upsert", { id: SET1, sessionExerciseId: X1, position: 0, weightKg: 40, reps: 10, kind: "working", rpe: 8.3, doneAt: "2026-12-19T10:05:00+06:00" }),
    ).toThrow();
  });

  it("starts a session and logs a set", () => {
    const s = replay(emptyWorkout(), [start(), set(40, 12)]);
    expect(s.session?.id).toBe(S);
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(["lat-pulldown", "barbell-row"]);
    expect(s.sets).toHaveLength(1);
  });

  it("is idempotent: replaying the same ops gives the same state", () => {
    const ops = [start(), set(40, 12), set(42.5, 10)];
    const once = replay(emptyWorkout(), ops);
    const twice = replay(once, ops);
    expect(twice).toEqual(once);
    expect(twice.sets).toHaveLength(1);
    expect(twice.sets[0]!.weightKg).toBe(42.5);
  });

  it("overlays pending ops on a server snapshot that already has the session", () => {
    const snapshot = replay(emptyWorkout(), [start()]);
    const s = replay(snapshot, [start(), set(40, 10)]);
    expect(s.sets).toHaveLength(1);
  });

  it("swaps an exercise, deletes sets, finishes", () => {
    let s = replay(emptyWorkout(), [start(), set(40, 12)]);
    s = applyOp(s, op("sx.upsert", { id: X2, sessionId: S, exerciseId: "t-bar-row", position: 1, targetSets: 3, group: null, swappedFrom: "barbell-row" }));
    expect(s.exercises[1]!.exerciseId).toBe("t-bar-row");
    s = applyOp(s, op("set.delete", { id: SET1 }));
    expect(s.sets).toHaveLength(0);
    s = applyOp(s, op("session.update", { id: S, status: "done", finishedAt: "2026-12-19T11:00:00+06:00", date: "2026-12-18" }));
    expect(s.session).toMatchObject({ status: "done", date: "2026-12-18" });
  });

  it("ignores ops for other sessions", () => {
    const s = replay(emptyWorkout(), [start()]);
    const other = applyOp(s, op("session.update", { id: SET1, status: "done" }));
    expect(other).toBe(s);
  });

  it("removing an exercise removes its sets", () => {
    const s = replay(emptyWorkout(), [start(), set(40, 12), op("sx.delete", { id: X1 })]);
    expect(s.exercises).toHaveLength(1);
    expect(s.sets).toHaveLength(0);
  });

  it("marks a deleted session", () => {
    const s = replay(emptyWorkout(), [start(), op("session.delete", { id: S })]);
    expect(s.deleted).toBe(true);
    expect(s.session).toBeNull();
  });
});
