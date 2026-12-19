/** Test helpers: a small snapshot and op builders. */
import { randomUUID } from "node:crypto";
import { EXERCISES } from "@/shared/library";
import { resolveExercise } from "@/shared/plan";
import type { DayType } from "@/shared/rotation";
import { OWNER_SPLIT } from "@/shared/split";
import { DEFAULT_TEMPLATES } from "@/shared/templates";
import type { Op, WorkoutState } from "@/shared/workout-ops";
import type { Settings, Snapshot } from "./snapshot";

export const SETTINGS: Settings = {
  sex: "male",
  birthYear: 1999,
  heightCm: 172.7,
  startWeightKg: 86,
  goalWeightKg: 80,
  activityFactor: 1.55,
  deficitKcal: 550,
  proteinPerKg: 2,
  fatPerKg: 0.8,
  rotationStart: "2026-12-19",
  timezone: "Asia/Dhaka",
  barKg: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  warmupRamp: true,
  lastDeload: null,
  goal: "fat_loss",
  calorieMode: "fixed",
  experience: "intermediate",
  place: "gym",
};

export const LIBRARY = EXERCISES.map((e) => resolveExercise(e));

export function snapshot(patch: Partial<Snapshot> = {}): Snapshot {
  return {
    fetchStartedAt: 0,
    settings: SETTINGS,
    split: OWNER_SPLIT,
    restDays: [5],
    units: "metric",
    locked: [],
    account: null,
    library: LIBRARY,
    templates: DEFAULT_TEMPLATES,
    sessions: [],
    weights: [],
    daily: [],
    cardio: [],
    measurements: [],
    photos: [],
    ...patch,
  };
}

export const iso = (day: string, min = 0) => new Date(Date.parse(`${day}T04:00:00Z`) + min * 60000).toISOString();

export function op<T extends Op["type"]>(type: T, data: Extract<Op, { type: T }>["data"], at = iso("2026-12-19")): Op {
  return { opId: randomUUID(), at, type, data } as Op;
}

/** A finished session with one exercise and the given (kg, reps) working sets. */
export function doneSession(date: string, exerciseId: string, sets: [number, number][], opts: { dayType?: DayType; variant?: "A" | "B"; status?: "active" | "done" } = {}): WorkoutState {
  const id = randomUUID();
  const sx = randomUUID();
  return {
    session: { id, date, dayType: opts.dayType ?? "back_biceps", variant: opts.variant ?? "A", status: opts.status ?? "done", startedAt: iso(date), finishedAt: opts.status === "active" ? null : iso(date, 60), note: null },
    exercises: [{ id: sx, sessionId: id, exerciseId, position: 0, targetSets: sets.length, group: null, swappedFrom: null, note: null }],
    sets: sets.map(([kg, reps], i) => ({ id: randomUUID(), sessionExerciseId: sx, position: i, weightKg: kg, reps, kind: "working", rpe: null, distanceKm: null, inclinePct: null, speedKmh: null, doneAt: iso(date, 5 + i * 3) })),
    deleted: false,
  };
}
