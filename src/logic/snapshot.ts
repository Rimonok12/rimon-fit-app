/**
 * The server snapshot cached on the device: everything the screens need,
 * downloaded from GET /api/v1/snapshot (the backup shape cut to the plan,
 * plus the account, split, rest days and units), /api/v1/exercises and, with
 * Pro, /api/v1/photos (no bytes). Pure functions only (unit tested).
 */
import type { CalorieMode, Goal } from "@/shared/calories";
import type { ISODate } from "@/shared/dates";
import type { Exercise } from "@/shared/plan";
import type { DayType, Variant } from "@/shared/rotation";
import { readRestDays, readSplit, type Experience, type Split, type TrainingPlace } from "@/shared/split";
import type { SetKind } from "@/shared/strength";
import type { TemplateSet } from "@/shared/templates";
import type { UnitSystem } from "@/shared/units";
import type { SessionExerciseRow, SetRow, WorkoutState } from "@/shared/workout-ops";
import type { Account } from "./account";

export interface Settings {
  sex: "male" | "female";
  birthYear: number;
  heightCm: number;
  startWeightKg: number;
  goalWeightKg: number;
  activityFactor: number;
  deficitKcal: number;
  proteinPerKg: number;
  fatPerKg: number;
  rotationStart: ISODate;
  timezone: string;
  barKg: number;
  plates: number[];
  warmupRamp: boolean;
  lastDeload: ISODate | null;
  goal: Goal;
  calorieMode: CalorieMode;
  experience: Experience;
  place: TrainingPlace;
}

export interface WeightRow {
  date: ISODate;
  weightKg: number;
}

export interface DailyRow {
  date: ISODate;
  kcal: number | null;
  proteinG: number | null;
  steps: number | null;
  waterMl: number | null;
  sleepMin: number | null;
  note: string | null;
}

export interface CardioRow {
  id: string;
  date: ISODate;
  exerciseId: string;
  minutes: number;
  distanceKm: number | null;
  inclinePct: number | null;
  speedKmh: number | null;
  kcal: number | null;
  note: string | null;
}

export type MeasureKey = "waistCm" | "chestCm" | "armsCm" | "thighsCm" | "neckCm" | "hipsCm";
export type MeasurementRow = { date: ISODate } & Record<MeasureKey, number | null>;

export interface PhotoMeta {
  id: string;
  date: ISODate;
  pose: string;
  width: number;
  height: number;
  bytes: number;
}

export interface Snapshot {
  /** device time (ms) when the download started; ops applied before this are included */
  fetchStartedAt: number;
  settings: Settings;
  /** the user's split (server-defined) and rest weekdays */
  split: Split;
  restDays: number[];
  units: UnitSystem;
  /** what the plan holds back (free accounts), e.g. "daily", "measurements" */
  locked: string[];
  /** the account as it was when the snapshot was downloaded (offline fallback for /me) */
  account: Account | null;
  library: Exercise[];
  templates: TemplateSet;
  sessions: WorkoutState[];
  weights: WeightRow[];
  daily: DailyRow[];
  cardio: CardioRow[];
  measurements: MeasurementRow[];
  photos: PhotoMeta[];
}

/* Shapes of /api/v1/snapshot (see rimon-fit/src/app/api/v1/snapshot/route.ts and server/data/backup.ts). */
interface ExportSet {
  id: string;
  position: number;
  weightKg: number;
  reps: number;
  kind: SetKind;
  rpe: number | null;
  distanceKm: number | null;
  inclinePct: number | null;
  speedKmh: number | null;
  doneAt: string;
}
interface ExportSessionExercise {
  id: string;
  exerciseId: string;
  position: number;
  targetSets: number;
  group: string | null;
  swappedFrom: string | null;
  note: string | null;
  sets: ExportSet[];
}
interface ExportSession {
  id: string;
  date: ISODate;
  dayType: DayType;
  variant: Variant;
  status: "active" | "done";
  startedAt: string;
  finishedAt: string | null;
  note: string | null;
  exercises: ExportSessionExercise[];
}
export interface SnapshotBody {
  settings: (Partial<Settings> & Record<string, unknown>) | null;
  templates: TemplateSet;
  sessions: ExportSession[];
  bodyWeights: WeightRow[];
  dailyLogs: DailyRow[];
  cardio: (CardioRow & Record<string, unknown>)[];
  measurements: (MeasurementRow & Record<string, unknown>)[];
  account?: Account | null;
  split?: unknown;
  restDays?: unknown;
  units?: UnitSystem;
  locked?: string[];
}

function pickSettings(s: Partial<Settings> & Record<string, unknown>): Settings {
  return {
    sex: s.sex ?? "male",
    birthYear: s.birthYear ?? 1998,
    heightCm: s.heightCm ?? 170,
    startWeightKg: s.startWeightKg ?? 70,
    goalWeightKg: s.goalWeightKg ?? s.startWeightKg ?? 70,
    activityFactor: s.activityFactor ?? 1.55,
    deficitKcal: s.deficitKcal ?? 0,
    proteinPerKg: s.proteinPerKg ?? 2,
    fatPerKg: s.fatPerKg ?? 0.8,
    rotationStart: s.rotationStart ?? "2026-01-01",
    timezone: s.timezone || "Asia/Dhaka",
    barKg: s.barKg ?? 20,
    plates: s.plates ?? [25, 20, 15, 10, 5, 2.5, 1.25],
    warmupRamp: s.warmupRamp ?? true,
    lastDeload: s.lastDeload ?? null,
    // accounts from before the goal-based maths keep their fixed deficit
    goal: s.goal ?? "fat_loss",
    calorieMode: s.calorieMode ?? "fixed",
    experience: s.experience ?? "intermediate",
    place: s.place ?? "gym",
  };
}

/** One exported session as the same state shape the op replay works on. */
export function sessionFromExport(s: ExportSession): WorkoutState {
  const exercises: SessionExerciseRow[] = [...s.exercises]
    .sort((a, b) => a.position - b.position)
    .map((e) => ({ id: e.id, sessionId: s.id, exerciseId: e.exerciseId, position: e.position, targetSets: e.targetSets, group: e.group, swappedFrom: e.swappedFrom, note: e.note }));
  const sets: SetRow[] = s.exercises
    .flatMap((e) =>
      e.sets.map((x) => ({
        id: x.id,
        sessionExerciseId: e.id,
        position: x.position,
        weightKg: x.weightKg,
        reps: x.reps,
        kind: x.kind,
        rpe: x.rpe,
        distanceKm: x.distanceKm,
        inclinePct: x.inclinePct,
        speedKmh: x.speedKmh,
        doneAt: x.doneAt,
      })),
    )
    .sort((a, b) => a.position - b.position || a.doneAt.localeCompare(b.doneAt));
  return {
    session: { id: s.id, date: s.date, dayType: s.dayType, variant: s.variant, status: s.status, startedAt: s.startedAt, finishedAt: s.finishedAt, note: s.note },
    exercises,
    sets,
    deleted: false,
  };
}

export function buildSnapshot(body: SnapshotBody, library: Exercise[], photos: PhotoMeta[], fetchStartedAt: number): Snapshot {
  if (!body.settings) throw new Error("settings_missing");
  return {
    fetchStartedAt,
    settings: pickSettings(body.settings),
    // the server sends the parsed split; older payloads fall back to the stored settings copy
    split: readSplit(body.split ?? body.settings.split),
    restDays: readRestDays(body.restDays ?? body.settings.restDays),
    units: body.units === "imperial" ? "imperial" : "metric",
    locked: Array.isArray(body.locked) ? body.locked : [],
    account: body.account ?? null,
    library,
    templates: body.templates,
    sessions: body.sessions.map(sessionFromExport),
    weights: [...body.bodyWeights].sort((a, b) => (a.date < b.date ? -1 : 1)),
    daily: [...body.dailyLogs].sort((a, b) => (a.date < b.date ? 1 : -1)),
    cardio: body.cardio
      .map((c) => ({ id: c.id, date: c.date, exerciseId: c.exerciseId, minutes: c.minutes, distanceKm: c.distanceKm, inclinePct: c.inclinePct, speedKmh: c.speedKmh, kcal: c.kcal, note: c.note }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    measurements: body.measurements
      .map((m) => ({ date: m.date, waistCm: m.waistCm, chestCm: m.chestCm, armsCm: m.armsCm, thighsCm: m.thighsCm, neckCm: m.neckCm, hipsCm: m.hipsCm }))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
    photos,
  };
}
