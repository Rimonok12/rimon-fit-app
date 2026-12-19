/**
 * Every change the app makes is an "op" with a client-made id. Ops are queued
 * on the device, sent in order, and applied by the server exactly once
 * (op ids are remembered). Rows carry client-made UUIDs, so a retried op can
 * never create a duplicate. The same reducer replays queued ops over the last
 * server snapshot, so a reload while offline still shows everything logged.
 */
import { z } from "zod";
import { isISODate } from "./dates";
import { DAY_KEY_RE } from "./rotation";
import { SET_KINDS } from "./strength";

const date = z.string().refine(isISODate, "Invalid date");
const uuid = z.uuid();
const stamp = z.iso.datetime({ offset: true });
const exerciseId = z.string().min(1).max(80);
const kg = z.number().min(-300).max(1000);
const note = z.string().max(500).nullable();

export const sessionExerciseSchema = z.object({
  id: uuid,
  sessionId: uuid,
  exerciseId,
  position: z.number().int().min(0).max(100),
  targetSets: z.number().int().min(0).max(20),
  group: z.string().max(20).nullable(),
  swappedFrom: exerciseId.nullable(),
  note: note.optional().default(null),
});
export type SessionExerciseRow = z.infer<typeof sessionExerciseSchema>;

export const setSchema = z.object({
  id: uuid,
  sessionExerciseId: uuid,
  position: z.number().int().min(0).max(100),
  weightKg: kg,
  /** reps, or seconds for duration moves, or minutes for cardio */
  reps: z.number().int().min(0).max(10000),
  kind: z.enum(SET_KINDS),
  rpe: z.number().min(1).max(10).multipleOf(0.5).nullable(),
  /** cardio extras */
  distanceKm: z.number().min(0).max(500).nullable().optional().default(null),
  inclinePct: z.number().min(-10).max(40).nullable().optional().default(null),
  speedKmh: z.number().min(0).max(60).nullable().optional().default(null),
  doneAt: stamp,
});
export type SetRow = z.infer<typeof setSchema>;

export const sessionSchema = z.object({
  id: uuid,
  date,
  /** a day type key of the split the session was started from */
  dayType: z.string().regex(DAY_KEY_RE),
  variant: z.enum(["A", "B"]),
  status: z.enum(["active", "done"]),
  startedAt: stamp,
  finishedAt: stamp.nullable(),
  note,
});
export type SessionRow = z.infer<typeof sessionSchema>;

const base = { opId: uuid, at: stamp };

export const opSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("session.start"),
    data: z.object({ session: sessionSchema, exercises: z.array(sessionExerciseSchema).max(40) }),
  }),
  z.object({
    ...base,
    type: z.literal("session.update"),
    data: z.object({
      id: uuid,
      date: date.optional(),
      status: z.enum(["active", "done"]).optional(),
      finishedAt: stamp.nullable().optional(),
      note: note.optional(),
    }),
  }),
  z.object({ ...base, type: z.literal("session.delete"), data: z.object({ id: uuid }) }),
  z.object({ ...base, type: z.literal("sx.upsert"), data: sessionExerciseSchema }),
  z.object({ ...base, type: z.literal("sx.delete"), data: z.object({ id: uuid }) }),
  z.object({ ...base, type: z.literal("set.upsert"), data: setSchema }),
  z.object({ ...base, type: z.literal("set.delete"), data: z.object({ id: uuid }) }),
  z.object({
    ...base,
    type: z.literal("bodyweight.upsert"),
    data: z.object({ date, weightKg: z.number().min(20).max(400) }),
  }),
  z.object({ ...base, type: z.literal("bodyweight.delete"), data: z.object({ date }) }),
  z.object({
    ...base,
    type: z.literal("daily.upsert"),
    data: z.object({
      date,
      kcal: z.number().int().min(0).max(20000).nullable().optional(),
      proteinG: z.number().int().min(0).max(1000).nullable().optional(),
      steps: z.number().int().min(0).max(200000).nullable().optional(),
      waterMl: z.number().int().min(0).max(20000).nullable().optional(),
      sleepMin: z.number().int().min(0).max(1440).nullable().optional(),
      note: note.optional(),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("exercise.prefs"),
    data: z.object({
      exerciseId,
      note: note.optional(),
      machineSetting: z.string().max(120).nullable().optional(),
      injured: z.boolean().optional(),
    }),
  }),
]);
export type Op = z.infer<typeof opSchema>;
export type OpType = Op["type"];

export const syncRequestSchema = z.object({ ops: z.array(opSchema).min(1).max(200) });

/* ------------------------------------------------------------------ */
/* Client-side replay                                                  */
/* ------------------------------------------------------------------ */

export interface WorkoutState {
  session: SessionRow | null;
  exercises: SessionExerciseRow[];
  sets: SetRow[];
  deleted: boolean;
}

export function emptyWorkout(): WorkoutState {
  return { session: null, exercises: [], sets: [], deleted: false };
}

function upsertById<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((x) => x.id === row.id);
  if (i === -1) return [...list, row];
  const next = list.slice();
  next[i] = row;
  return next;
}

function sortRows(state: WorkoutState): WorkoutState {
  return {
    ...state,
    exercises: [...state.exercises].sort((a, b) => a.position - b.position),
    sets: [...state.sets].sort((a, b) => a.position - b.position || a.doneAt.localeCompare(b.doneAt)),
  };
}

/**
 * Applies one op to a session's state. Ops for other sessions are ignored,
 * so the whole pending queue can be replayed over any snapshot.
 */
export function applyOp(state: WorkoutState, op: Op): WorkoutState {
  const sid = state.session?.id;
  switch (op.type) {
    case "session.start": {
      if (sid && sid !== op.data.session.id) return state;
      if (sid === op.data.session.id) return state; // already known: start is idempotent
      return sortRows({ session: op.data.session, exercises: op.data.exercises, sets: [], deleted: false });
    }
    case "session.update": {
      if (!state.session || sid !== op.data.id) return state;
      const s = { ...state.session };
      if (op.data.date !== undefined) s.date = op.data.date;
      if (op.data.status !== undefined) s.status = op.data.status;
      if (op.data.finishedAt !== undefined) s.finishedAt = op.data.finishedAt;
      if (op.data.note !== undefined) s.note = op.data.note;
      return { ...state, session: s };
    }
    case "session.delete":
      return sid === op.data.id ? { ...emptyWorkout(), deleted: true } : state;
    case "sx.upsert":
      return sid === op.data.sessionId ? sortRows({ ...state, exercises: upsertById(state.exercises, op.data) }) : state;
    case "sx.delete": {
      if (!state.exercises.some((e) => e.id === op.data.id)) return state;
      return {
        ...state,
        exercises: state.exercises.filter((e) => e.id !== op.data.id),
        sets: state.sets.filter((s) => s.sessionExerciseId !== op.data.id),
      };
    }
    case "set.upsert":
      return state.exercises.some((e) => e.id === op.data.sessionExerciseId)
        ? sortRows({ ...state, sets: upsertById(state.sets, op.data) })
        : state;
    case "set.delete":
      return { ...state, sets: state.sets.filter((s) => s.id !== op.data.id) };
    default:
      return state;
  }
}

export function replay(state: WorkoutState, ops: Op[]): WorkoutState {
  return ops.reduce(applyOp, state);
}
