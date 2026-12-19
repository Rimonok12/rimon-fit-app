/**
 * What the screens show: the last server snapshot with every op from the
 * device queue replayed on top, oldest first. Workouts use the web app's own
 * `replay` reducer (shared/workout-ops); body weight, daily logs and exercise
 * notes follow the same last-write-wins rules the server applies.
 */
import type { Exercise } from "@/shared/plan";
import { emptyWorkout, replay, type Op, type WorkoutState } from "@/shared/workout-ops";
import type { DailyRow, Snapshot, WeightRow } from "./snapshot";

export interface Data {
  snapshot: Snapshot;
  /** every known workout, newest state, deleted ones removed */
  sessions: WorkoutState[];
  sessionById: Map<string, WorkoutState>;
  weights: WeightRow[];
  daily: DailyRow[];
  library: Exercise[];
  libraryById: Map<string, Exercise>;
}

const SESSION_OPS = new Set<Op["type"]>(["session.start", "session.update", "session.delete", "sx.upsert", "sx.delete", "set.upsert", "set.delete"]);

/** Which sessions an op can touch (by id), given where each session exercise lives. */
function touchedSession(op: Op, sxToSession: Map<string, string>, setToSx: Map<string, string>): string | null {
  switch (op.type) {
    case "session.start":
      for (const e of op.data.exercises) sxToSession.set(e.id, op.data.session.id);
      return op.data.session.id;
    case "session.update":
    case "session.delete":
      return op.data.id;
    case "sx.upsert":
      sxToSession.set(op.data.id, op.data.sessionId);
      return op.data.sessionId;
    case "sx.delete":
      return sxToSession.get(op.data.id) ?? null;
    case "set.upsert":
      setToSx.set(op.data.id, op.data.sessionExerciseId);
      return sxToSession.get(op.data.sessionExerciseId) ?? null;
    case "set.delete": {
      const sx = setToSx.get(op.data.id);
      return sx ? (sxToSession.get(sx) ?? null) : null;
    }
    default:
      return null;
  }
}

export function replaySessions(base: WorkoutState[], ops: Op[]): WorkoutState[] {
  const workoutOps = ops.filter((o) => SESSION_OPS.has(o.type));
  if (workoutOps.length === 0) return base;
  const sxToSession = new Map<string, string>();
  const setToSx = new Map<string, string>();
  for (const s of base) {
    for (const e of s.exercises) sxToSession.set(e.id, s.session!.id);
    for (const x of s.sets) setToSx.set(x.id, x.sessionExerciseId);
  }
  const touched = new Map<string, Op[]>();
  for (const op of workoutOps) {
    const sid = touchedSession(op, sxToSession, setToSx);
    if (!sid) continue;
    (touched.get(sid) ?? touched.set(sid, []).get(sid)!).push(op);
  }
  const byId = new Map(base.map((s) => [s.session!.id, s]));
  for (const [sid, list] of touched) {
    const next = replay(byId.get(sid) ?? emptyWorkout(), list);
    byId.set(sid, next);
  }
  return [...byId.values()].filter((s) => s.session && !s.deleted);
}

export function replayWeights(base: WeightRow[], ops: Op[]): WeightRow[] {
  const m = new Map(base.map((w) => [w.date, w.weightKg]));
  for (const op of ops) {
    if (op.type === "bodyweight.upsert") m.set(op.data.date, op.data.weightKg);
    else if (op.type === "bodyweight.delete") m.delete(op.data.date);
  }
  return [...m.entries()].map(([date, weightKg]) => ({ date, weightKg })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function replayDaily(base: DailyRow[], ops: Op[]): DailyRow[] {
  const m = new Map(base.map((d) => [d.date, d]));
  for (const op of ops) {
    if (op.type !== "daily.upsert") continue;
    const { date, ...fields } = op.data;
    const prev = m.get(date) ?? { date, kcal: null, proteinG: null, steps: null, waterMl: null, sleepMin: null, note: null };
    const patch = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
    m.set(date, { ...prev, ...patch });
  }
  return [...m.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function replayPrefs(library: Exercise[], ops: Op[]): Exercise[] {
  const patches = new Map<string, Partial<Exercise>>();
  for (const op of ops) {
    if (op.type !== "exercise.prefs") continue;
    const { exerciseId, ...prefs } = op.data;
    const p = { ...patches.get(exerciseId) };
    if (prefs.note !== undefined) p.note = prefs.note;
    if (prefs.machineSetting !== undefined) p.machineSetting = prefs.machineSetting;
    if (prefs.injured !== undefined) p.injured = prefs.injured;
    patches.set(exerciseId, p);
  }
  if (patches.size === 0) return library;
  return library.map((e) => (patches.has(e.id) ? { ...e, ...patches.get(e.id) } : e));
}

export function derive(snapshot: Snapshot, ops: Op[]): Data {
  const sessions = replaySessions(snapshot.sessions, ops);
  const library = replayPrefs(snapshot.library, ops);
  return {
    snapshot,
    sessions,
    sessionById: new Map(sessions.map((s) => [s.session!.id, s])),
    weights: replayWeights(snapshot.weights, ops),
    daily: replayDaily(snapshot.daily, ops),
    library,
    libraryById: new Map(library.map((e) => [e.id, e])),
  };
}
