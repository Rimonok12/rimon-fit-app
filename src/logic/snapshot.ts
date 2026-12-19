/**
 * The server snapshot cached on the device: everything the screens need,
 * downloaded from /api/v1/export (JSON, no photo bytes), /api/v1/exercises and
 * /api/v1/photos. Pure functions only (unit tested).
 */
import type { ISODate } from "@/shared/dates";
import type { Exercise } from "@/shared/plan";
import type { DayType, Variant } from "@/shared/rotation";
import type { SetKind } from "@/shared/strength";
import type { TemplateSet } from "@/shared/templates";
import type { SessionExerciseRow, SetRow, WorkoutState } from "@/shared/workout-ops";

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
  library: Exercise[];
  templates: TemplateSet;
  sessions: WorkoutState[];
  weights: WeightRow[];
  daily: DailyRow[];
  cardio: CardioRow[];
  measurements: MeasurementRow[];
  photos: PhotoMeta[];
}

/* Shapes of /api/v1/export (see rimon-fit/src/server/data/backup.ts). */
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
export interface ExportBody {
  settings: (Settings & Record<string, unknown>) | null;
  templates: TemplateSet;
  sessions: ExportSession[];
  bodyWeights: WeightRow[];
  dailyLogs: DailyRow[];
  cardio: (CardioRow & Record<string, unknown>)[];
  measurements: (MeasurementRow & Record<string, unknown>)[];
}

function pickSettings(s: Settings & Record<string, unknown>): Settings {
  return {
    sex: s.sex,
    birthYear: s.birthYear,
    heightCm: s.heightCm,
    startWeightKg: s.startWeightKg,
    goalWeightKg: s.goalWeightKg,
    activityFactor: s.activityFactor,
    deficitKcal: s.deficitKcal,
    proteinPerKg: s.proteinPerKg,
    fatPerKg: s.fatPerKg,
    rotationStart: s.rotationStart,
    timezone: s.timezone || "Asia/Dhaka",
    barKg: s.barKg,
    plates: s.plates,
    warmupRamp: s.warmupRamp,
    lastDeload: s.lastDeload ?? null,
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

export function buildSnapshot(exp: ExportBody, library: Exercise[], photos: PhotoMeta[], fetchStartedAt: number): Snapshot {
  if (!exp.settings) throw new Error("settings_missing");
  return {
    fetchStartedAt,
    settings: pickSettings(exp.settings),
    library,
    templates: exp.templates,
    sessions: exp.sessions.map(sessionFromExport),
    weights: [...exp.bodyWeights].sort((a, b) => (a.date < b.date ? -1 : 1)),
    daily: [...exp.dailyLogs].sort((a, b) => (a.date < b.date ? 1 : -1)),
    cardio: exp.cardio
      .map((c) => ({ id: c.id, date: c.date, exerciseId: c.exerciseId, minutes: c.minutes, distanceKm: c.distanceKm, inclinePct: c.inclinePct, speedKmh: c.speedKmh, kcal: c.kcal, note: c.note }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    measurements: exp.measurements
      .map((m) => ({ date: m.date, waistCm: m.waistCm, chestCm: m.chestCm, armsCm: m.armsCm, thighsCm: m.thighsCm, neckCm: m.neckCm, hipsCm: m.hipsCm }))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
    photos,
  };
}
