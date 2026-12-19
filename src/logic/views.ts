/**
 * Screen data computed on the device from the replayed sessions. These mirror
 * the web app's server queries (rimon-fit/src/server/data/workouts.ts and
 * src/server/views/workout-context.ts) so phone and web show the same numbers.
 * All maths comes from the shared domain modules.
 */
import { movingAverageSeries, sevenDayAverage, waistToHeight, dailyTargets, type Targets } from "@/shared/calories";
import { addDays, todayIn, weekStart, yearOf, type ISODate } from "@/shared/dates";
import type { LoadType } from "@/shared/library-types";
import { VOLUME_GROUPS, type VolumeGroup } from "@/shared/muscles";
import type { Exercise } from "@/shared/plan";
import { deloadAdvice, isStalled, sessionScore, type DeloadAdvice } from "@/shared/progression";
import { isRestDay, projectSchedule, todayState, type DayType, type PlannedDay, type Rotation, type SessionRecord, type TodayState, type Variant } from "@/shared/rotation";
import { rotationOf } from "@/shared/split";
import { e1rm, scanRecords, setE1rm, weeklyVolume, type DatedSet, type LoggedSet, type SetKind, type VolumeSet } from "@/shared/strength";
import { heatmap, trainingStreak, type HeatCell, type Streak } from "@/shared/streak";
import type { WorkoutState } from "@/shared/workout-ops";
import type { Data } from "./derive";
import type { MeasurementRow, Settings, WeightRow } from "./snapshot";

export interface PastSession {
  sessionId: string;
  date: ISODate;
  sets: (LoggedSet & { position: number })[];
}

export interface WorkoutContext {
  library: Exercise[];
  /** most recent completed sessions per exercise (newest first, max 2) */
  last: Record<string, PastSession[]>;
  /** best e1RM and heaviest load per exercise before this session */
  best: Record<string, { e1rm: number; heaviest: number }>;
  stalled: string[];
  settings: { barKg: number; plates: number[]; warmupRamp: boolean; timezone: string };
  today: ISODate;
}

/** Small rows for the rotation: every session. */
export function historyOf(sessions: WorkoutState[]): SessionRecord[] {
  return sessions.map((s) => ({
    id: s.session!.id,
    date: s.session!.date,
    dayType: s.session!.dayType,
    variant: s.session!.variant,
    status: s.session!.status,
    finishedAt: s.session!.finishedAt,
  }));
}

function byNewest(a: WorkoutState, b: WorkoutState) {
  const sa = a.session!;
  const sb = b.session!;
  return sa.date < sb.date ? 1 : sa.date > sb.date ? -1 : sb.startedAt.localeCompare(sa.startedAt);
}

/**
 * For every exercise: the most recent completed sessions that have sets for
 * it (newest first, up to `perExercise`), skipping `excludeSessionId`.
 */
export function lastPerformance(sessions: WorkoutState[], excludeSessionId: string | null, perExercise = 6): Record<string, PastSession[]> {
  const out: Record<string, PastSession[]> = {};
  const done = sessions.filter((s) => s.session!.status === "done" && s.session!.id !== excludeSessionId).sort(byNewest);
  for (const s of done) {
    for (const sx of s.exercises) {
      const sets = s.sets
        .filter((x) => x.sessionExerciseId === sx.id)
        .sort((a, b) => a.position - b.position || a.doneAt.localeCompare(b.doneAt));
      if (sets.length === 0) continue;
      const list = (out[sx.exerciseId] ??= []);
      if (list.length >= perExercise) continue;
      list.push({ sessionId: s.session!.id, date: s.session!.date, sets: sets.map((x) => ({ weightKg: x.weightKg, reps: x.reps, kind: x.kind, rpe: x.rpe, position: x.position })) });
    }
  }
  return out;
}

/** Best e1RM (Epley) and heaviest load per exercise, ignoring warm-ups and one session. */
export function bestByExercise(sessions: WorkoutState[], excludeSessionId: string | null): Record<string, { e1rm: number; heaviest: number }> {
  const out: Record<string, { e1rm: number; heaviest: number }> = {};
  for (const s of sessions) {
    if (s.session!.id === excludeSessionId) continue;
    const exOf = new Map(s.exercises.map((e) => [e.id, e.exerciseId]));
    for (const x of s.sets) {
      if (x.kind === "warmup") continue;
      const id = exOf.get(x.sessionExerciseId);
      if (!id) continue;
      const cur = (out[id] ??= { e1rm: 0, heaviest: 0 });
      cur.e1rm = Math.max(cur.e1rm, e1rm(x.weightKg, x.reps));
      cur.heaviest = Math.max(cur.heaviest, x.weightKg);
    }
  }
  return out;
}

/** Library, recent performance, records and settings for the workout screen. */
export function workoutContext(data: Data, excludeSessionId: string | null, now: Date = new Date()): WorkoutContext {
  const settings = data.snapshot.settings;
  const last = lastPerformance(data.sessions, excludeSessionId, 6);
  const loadTypes = new Map(data.library.map((e) => [e.id, e.loadType]));
  const stalled: string[] = [];
  const recent: WorkoutContext["last"] = {};
  for (const [exerciseId, list] of Object.entries(last)) {
    recent[exerciseId] = list.slice(0, 2);
    const lt = loadTypes.get(exerciseId) ?? "weight";
    if (lt === "cardio") continue;
    const scores = [...list].reverse().map((s) => sessionScore(s.sets, lt));
    if (isStalled(scores)) stalled.push(exerciseId);
  }
  return {
    library: data.library,
    last: recent,
    best: bestByExercise(data.sessions, excludeSessionId),
    stalled,
    settings: { barKg: settings.barKg, plates: settings.plates, warmupRamp: settings.warmupRamp, timezone: settings.timezone },
    today: todayIn(settings.timezone, now),
  };
}

export type GreetingKey = "greet.night" | "greet.morning" | "greet.afternoon" | "greet.evening" | "greet.rest";

/** The greeting on Today (a key of the today dictionary). */
export function greetingFor(hour: number): GreetingKey {
  if (hour < 5) return "greet.night";
  if (hour < 12) return "greet.morning";
  if (hour < 17) return "greet.afternoon";
  return "greet.evening";
}

/** The user's rotation: the server-defined split's day order and rest weekdays. */
export function rotationFor(data: Data): Rotation {
  return rotationOf(data.snapshot.split, data.snapshot.restDays);
}

export function hourIn(timeZone: string, now: Date): number {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  return Number.isFinite(h) ? h : now.getHours();
}

export interface TodayView {
  ctx: WorkoutContext;
  state: TodayState;
  active: WorkoutState | null;
  doneToday: WorkoutState | null;
  schedule: PlannedDay[];
  weighIn: { today: number | null; latest: number | null; avg7: number | null };
  streak: Streak;
  deload: DeloadAdvice;
  greeting: GreetingKey;
  rotation: Rotation;
}

/**
 * Everything the Today screen needs (same as the web Today page), from the
 * user's own split and rest days. Without progression hints (free) there is
 * no stall list and no lighter-week advice.
 */
export function todayView(data: Data, now: Date = new Date(), opts: { hints?: boolean } = {}): TodayView {
  const hints = opts.hints ?? true;
  const settings = data.snapshot.settings;
  const rotation = rotationFor(data);
  const history = historyOf(data.sessions);
  const activeId = history.find((s) => s.status === "active")?.id ?? null;
  const full = workoutContext(data, activeId, now);
  const ctx = hints ? full : { ...full, stalled: [] };
  const today = ctx.today;
  const state = todayState(history, settings.rotationStart, today, rotation);
  const recentWeights = data.weights.filter((w) => w.date >= addDays(today, -30));
  const trained = new Set(history.filter((s) => s.status === "done").map((s) => s.date));
  const since = settings.lastDeload && settings.lastDeload > settings.rotationStart ? settings.lastDeload : settings.rotationStart;
  return {
    ctx,
    state,
    active: state.kind === "active" ? (data.sessionById.get(state.sessionId) ?? null) : null,
    doneToday: state.kind === "done" ? (data.sessionById.get(state.sessionId) ?? null) : null,
    schedule: projectSchedule(history, settings.rotationStart, today, 7, rotation),
    weighIn: {
      today: recentWeights.find((w) => w.date === today)?.weightKg ?? null,
      latest: recentWeights.at(-1)?.weightKg ?? settings.startWeightKg,
      avg7: sevenDayAverage(recentWeights, today),
    },
    streak: trainingStreak(trained, today, rotation.restDays),
    deload: hints ? deloadAdvice(since, today, full.stalled.length) : { kind: "none" },
    greeting: isRestDay(today, rotation.restDays) ? "greet.rest" : greetingFor(hourIn(settings.timezone, now)),
    rotation,
  };
}

export interface SessionListItem {
  id: string;
  date: ISODate;
  dayType: DayType;
  variant: Variant;
  status: "active" | "done";
  startedAt: string;
  finishedAt: string | null;
  exercises: number;
  hardSets: number;
  volumeKg: number;
}

/** Newest first, with set counts and volume (same numbers as the web History). */
export function sessionList(sessions: WorkoutState[]): SessionListItem[] {
  return [...sessions].sort(byNewest).map((s) => {
    const hard = s.sets.filter((x) => x.kind !== "warmup");
    return {
      id: s.session!.id,
      date: s.session!.date,
      dayType: s.session!.dayType,
      variant: s.session!.variant,
      status: s.session!.status,
      startedAt: s.session!.startedAt,
      finishedAt: s.session!.finishedAt,
      exercises: s.exercises.length,
      hardSets: hard.length,
      volumeKg: Math.round(hard.reduce((n, x) => n + Math.max(0, x.weightKg) * x.reps, 0)),
    };
  });
}

export interface FlatSet {
  id: string;
  sessionId: string;
  exerciseId: string;
  date: ISODate;
  startedAt: string;
  position: number;
  sxPosition: number;
  weightKg: number;
  reps: number;
  kind: SetKind;
  rpe: number | null;
}

/** Every logged set, oldest first (date, session start, exercise order, set order). */
export function allSets(sessions: WorkoutState[]): FlatSet[] {
  const out: FlatSet[] = [];
  for (const s of sessions) {
    const sxById = new Map(s.exercises.map((e) => [e.id, e]));
    for (const x of s.sets) {
      const sx = sxById.get(x.sessionExerciseId);
      if (!sx) continue;
      out.push({
        id: x.id,
        sessionId: s.session!.id,
        exerciseId: sx.exerciseId,
        date: s.session!.date,
        startedAt: s.session!.startedAt,
        position: x.position,
        sxPosition: sx.position,
        weightKg: x.weightKg,
        reps: x.reps,
        kind: x.kind,
        rpe: x.rpe,
      });
    }
  }
  return out.sort(
    (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.startedAt.localeCompare(b.startedAt) || a.sxPosition - b.sxPosition || a.position - b.position,
  );
}

export interface PrRow {
  exerciseId: string;
  name: string;
  e1rm: number;
  set: { weightKg: number; reps: number } | null;
  date: string | null;
  heaviest: number;
  sessions: number;
}

const emptyGroups = (): Record<VolumeGroup, number> => Object.fromEntries(VOLUME_GROUPS.map((g) => [g, 0])) as Record<VolumeGroup, number>;

export interface ProgressView {
  today: ISODate;
  weights: { date: string; value: number; raw: number }[];
  avgNow: number | null;
  avgChange: number | null;
  volume: { current: Record<VolumeGroup, number>; last: Record<VolumeGroup, number>; before: Record<VolumeGroup, number> };
  tonnage: { date: string; value: number }[];
  prs: PrRow[];
  series: Record<string, { date: string; value: number }[]>;
  heat: HeatCell[];
  streak: Streak;
  workouts: { total: number; thisWeek: number };
  measurements: MeasurementRow[];
  whtr: number | null;
  /** the basic weekly summary free accounts see: this training week's hard sets and volume */
  week: { start: ISODate; hardSets: number; volumeKg: number };
  /** latest weigh-ins, newest first */
  weighIns: WeightRow[];
}

/** The Progress screen (same maths as the web Progress page). */
export function progressView(data: Data, now: Date = new Date()): ProgressView {
  const settings = data.snapshot.settings;
  const today = todayIn(settings.timezone, now);
  const lib = data.libraryById;
  const loadTypes = new Map<string, LoadType>(data.library.map((e) => [e.id, e.loadType]));
  const sets = allSets(data.sessions);
  const history = historyOf(data.sessions);

  const dated: DatedSet[] = sets.map((s, i) => ({ ...s, order: i }));
  const { records } = scanRecords(dated, loadTypes);
  const series: Record<string, { date: string; value: number }[]> = {};
  const bestPerSession = new Map<string, { exerciseId: string; date: string; value: number }>();
  for (const s of sets) {
    const v = setE1rm(s, loadTypes.get(s.exerciseId) ?? "weight");
    if (v <= 0) continue;
    const key = `${s.sessionId}:${s.exerciseId}`;
    const cur = bestPerSession.get(key);
    if (!cur || v > cur.value) bestPerSession.set(key, { exerciseId: s.exerciseId, date: s.date, value: v });
  }
  for (const b of bestPerSession.values()) (series[b.exerciseId] ??= []).push({ date: b.date, value: b.value });
  for (const list of Object.values(series)) list.sort((a, b) => (a.date < b.date ? -1 : 1));

  const prs: PrRow[] = [...records.values()]
    .filter((r) => r.bestE1rm > 0 && lib.has(r.exerciseId))
    .sort((a, b) => b.bestE1rm - a.bestE1rm)
    .map((r) => ({
      exerciseId: r.exerciseId,
      name: lib.get(r.exerciseId)!.name,
      e1rm: r.bestE1rm,
      set: r.bestE1rmSet,
      date: r.bestE1rmDate,
      heaviest: r.heaviestKg,
      sessions: series[r.exerciseId]?.length ?? 0,
    }));

  const vol: VolumeSet[] = sets
    .filter((s) => lib.get(s.exerciseId)?.category === "strength")
    .map((s) => ({ ...s, muscle: lib.get(s.exerciseId)!.muscle, secondary: lib.get(s.exerciseId)!.secondary }));
  const weeks = weeklyVolume(vol);
  const thisWeek = weekStart(today);
  const weekSets = (start: string) => weeks.find((w) => w.weekStart === start)?.sets ?? emptyGroups();
  const tonnage = weeks.slice(-12).map((w) => ({ date: w.weekStart, value: w.tonnageKg / 1000 }));

  const done = history.filter((s) => s.status === "done");
  const setsByDate = new Map<string, number>();
  for (const s of sets) if (s.kind !== "warmup") setsByDate.set(s.date, (setsByDate.get(s.date) ?? 0) + 1);
  for (const s of done) if (!setsByDate.has(s.date)) setsByDate.set(s.date, 1);
  const start = weekStart(addDays(today, -7 * 17));

  const avgNow = sevenDayAverage(data.weights, today);
  const avgThen = sevenDayAverage(data.weights, addDays(today, -28));
  const measurements = data.snapshot.measurements;
  const latestM = measurements.at(-1);
  const weekHard = sets.filter((s) => s.date >= thisWeek && s.kind !== "warmup");

  return {
    today,
    weights: movingAverageSeries(data.weights).map((w) => ({ date: w.date, value: w.avgKg, raw: w.weightKg })),
    avgNow,
    avgChange: avgNow !== null && avgThen !== null ? Math.round((avgNow - avgThen) * 10) / 10 : null,
    volume: { current: weekSets(thisWeek), last: weekSets(addDays(thisWeek, -7)), before: weekSets(addDays(thisWeek, -14)) },
    tonnage,
    prs,
    series,
    heat: heatmap(setsByDate, start, today, data.snapshot.restDays),
    streak: trainingStreak(new Set(done.map((s) => s.date)), today, data.snapshot.restDays),
    workouts: { total: done.length, thisWeek: done.filter((s) => s.date >= thisWeek).length },
    measurements,
    whtr: latestM?.waistCm ? waistToHeight(latestM.waistCm, settings.heightCm) : null,
    week: { start: thisWeek, hardSets: weekHard.length, volumeKg: Math.round(weekHard.reduce((n, s) => n + Math.max(0, s.weightKg) * s.reps, 0)) },
    weighIns: [...data.weights].reverse().slice(0, 10),
  };
}

export interface CaloriesView {
  today: ISODate;
  targets: Targets;
  /** a key of the calories dictionary */
  basedOn: "basedOn.avg" | "basedOn.start";
}

/** Calorie targets from the 7-day average weight (same as the web Calories page). */
export function caloriesView(settings: Settings, weights: WeightRow[], now: Date = new Date()): CaloriesView {
  const today = todayIn(settings.timezone, now);
  const recent = weights.filter((w) => w.date >= addDays(today, -120));
  const avg = sevenDayAverage(recent, today);
  const weightKg = avg ?? settings.startWeightKg;
  const targets = dailyTargets(
    {
      sex: settings.sex,
      birthYear: settings.birthYear,
      heightCm: settings.heightCm,
      goalWeightKg: settings.goalWeightKg,
      activityFactor: settings.activityFactor,
      deficitKcal: settings.deficitKcal,
      proteinPerKgGoal: settings.proteinPerKg,
      fatPerKgBody: settings.fatPerKg,
      calorieMode: settings.calorieMode,
      goal: settings.goal,
    },
    weightKg,
    yearOf(today),
  );
  return { today, targets, basedOn: avg !== null ? "basedOn.avg" : "basedOn.start" };
}

/** Per-session history for one exercise (exercise detail screen). */
export function exerciseHistory(sessions: WorkoutState[], ex: Exercise) {
  const rows = new Map<string, { sessionId: string; date: string; sets: { weightKg: number; reps: number; kind: string }[]; best: number }>();
  for (const s of allSets(sessions)) {
    if (s.exerciseId !== ex.id) continue;
    const row = rows.get(s.sessionId) ?? { sessionId: s.sessionId, date: s.date, sets: [], best: 0 };
    row.sets.push({ weightKg: s.weightKg, reps: s.reps, kind: s.kind });
    row.best = Math.max(row.best, setE1rm(s, ex.loadType));
    rows.set(s.sessionId, row);
  }
  return [...rows.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}
