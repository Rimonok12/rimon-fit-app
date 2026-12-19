/**
 * Training rotation. A split is an ordered list of day types (for example
 * Back + Biceps, then Chest + Triceps, then Shoulders + Legs). The rotation
 * is not tied to weekdays: it only moves when a session is completed, so a
 * missed day brings the same workout back the next day. Rest weekdays come
 * from the user's rest rule (Friday by default in Bangladesh; several days
 * or none are allowed). Each day type alternates its A and B template, so
 * the exercises change every cycle.
 */
import { addDays, compareDates, weekday, type ISODate } from "./dates";

/** A day type key from the user's split (lowercase letters, digits, underscores). */
export type DayType = string;
export type Variant = "A" | "B";

export const DAY_KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;

/** The owner's original three day types, in order (the "3-Day Rotation" preset). */
export const DAY_TYPES = ["back_biceps", "chest_triceps", "shoulders_legs"] as const;

/** Weekdays: 0 = Sunday ... 5 = Friday, 6 = Saturday. */
export const DEFAULT_REST_DAYS: readonly number[] = [5];

export interface Rotation {
  /** day type keys in training order */
  days: readonly DayType[];
  /** weekdays that are rest days */
  restDays: readonly number[];
}

/** The owner's rotation (and the fallback when a user has no split saved). */
export const DEFAULT_ROTATION: Rotation = { days: DAY_TYPES, restDays: DEFAULT_REST_DAYS };

export function isRestDay(date: ISODate, restDays: readonly number[] = DEFAULT_REST_DAYS): boolean {
  return restDays.includes(weekday(date));
}

/** 1-based position of a day type in the split (0 when it is not part of it). */
export function dayNumber(dayType: DayType, days: readonly DayType[] = DAY_TYPES): number {
  return days.indexOf(dayType) + 1;
}

export function flip(variant: Variant): Variant {
  return variant === "A" ? "B" : "A";
}

export interface SessionRecord {
  id: string;
  date: ISODate;
  dayType: DayType;
  variant: Variant;
  status: "active" | "done";
  /** ISO timestamp; breaks ties between sessions on the same date */
  finishedAt?: string | null;
}

export interface NextWorkout {
  dayType: DayType;
  variant: Variant;
  dayNumber: number;
}

function byCompletion(a: SessionRecord, b: SessionRecord): number {
  return compareDates(a.date, b.date) || (a.finishedAt ?? "").localeCompare(b.finishedAt ?? "");
}

/** Completed sessions on or after the rotation start, oldest first. */
export function completedSince(history: SessionRecord[], rotationStart: ISODate): SessionRecord[] {
  return history.filter((s) => s.status === "done" && s.date >= rotationStart).sort(byCompletion);
}

/**
 * The workout that comes next, given everything completed so far. Sessions of
 * a day type that is no longer in the split are skipped when finding where
 * the rotation stands.
 */
export function nextWorkout(history: SessionRecord[], rotationStart: ISODate, rotation: Rotation = DEFAULT_ROTATION): NextWorkout {
  const days = rotation.days.length ? rotation.days : DAY_TYPES;
  const done = completedSince(history, rotationStart).filter((s) => days.includes(s.dayType));
  const last = done.at(-1);
  const dayType = last ? days[(days.indexOf(last.dayType) + 1) % days.length]! : days[0]!;
  const lastOfType = done.filter((s) => s.dayType === dayType).at(-1);
  const variant: Variant = lastOfType ? flip(lastOfType.variant) : "A";
  return { dayType, variant, dayNumber: dayNumber(dayType, days) };
}

export interface PlannedDay {
  date: ISODate;
  rest: boolean;
  workout?: NextWorkout;
}

/**
 * Projects the next `days` days from `today`, assuming every planned workout
 * gets done. Rest weekdays are rest. If a session was already completed
 * today, the projection starts with tomorrow's workout.
 */
export function projectSchedule(
  history: SessionRecord[],
  rotationStart: ISODate,
  today: ISODate,
  days = 7,
  rotation: Rotation = DEFAULT_ROTATION,
): PlannedDay[] {
  const sim = [...history];
  const out: PlannedDay[] = [];
  const doneToday = history.some((s) => s.status === "done" && s.date === today);
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    if (isRestDay(date, rotation.restDays)) {
      out.push({ date, rest: true });
      continue;
    }
    if (i === 0 && doneToday) {
      const todays = completedSince(history, rotationStart).filter((s) => s.date === today).at(-1);
      if (todays) {
        out.push({ date, rest: false, workout: { dayType: todays.dayType, variant: todays.variant, dayNumber: dayNumber(todays.dayType, rotation.days) } });
        continue;
      }
    }
    const workout = nextWorkout(sim, rotationStart, rotation);
    out.push({ date, rest: false, workout });
    sim.push({ id: `sim-${i}`, date, dayType: workout.dayType, variant: workout.variant, status: "done", finishedAt: `${date}T23:59:59Z` });
  }
  return out;
}

export type TodayState =
  | { kind: "active"; sessionId: string }
  | { kind: "rest"; next: NextWorkout }
  | { kind: "done"; sessionId: string; next: NextWorkout }
  | { kind: "train"; next: NextWorkout };

/**
 * What the Today screen shows: an unfinished session wins (whatever its
 * date), then a rest day, then "done for today", then the next workout.
 */
export function todayState(history: SessionRecord[], rotationStart: ISODate, today: ISODate, rotation: Rotation = DEFAULT_ROTATION): TodayState {
  const active = history.filter((s) => s.status === "active").sort(byCompletion).at(-1);
  if (active) return { kind: "active", sessionId: active.id };
  const next = nextWorkout(history, rotationStart, rotation);
  if (isRestDay(today, rotation.restDays)) return { kind: "rest", next };
  const doneToday = completedSince(history, rotationStart).filter((s) => s.date === today).at(-1);
  if (doneToday) return { kind: "done", sessionId: doneToday.id, next };
  return { kind: "train", next };
}
