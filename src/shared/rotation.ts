/**
 * Training rotation. Not tied to weekdays: Back + Biceps, then Chest +
 * Triceps, then Shoulders + Legs, then repeat. The rotation only moves when a
 * session is completed, so a missed day brings the same workout back the next
 * day. Friday is always a rest day. Each day type alternates its A and B
 * template, so the exercises change every cycle.
 */
import { addDays, compareDates, isFriday, type ISODate } from "./dates";

export const DAY_TYPES = ["back_biceps", "chest_triceps", "shoulders_legs"] as const;
export type DayType = (typeof DAY_TYPES)[number];
export type Variant = "A" | "B";

export const DAY_LABELS: Record<DayType, string> = {
  back_biceps: "Back + Biceps",
  chest_triceps: "Chest + Triceps",
  shoulders_legs: "Shoulders + Legs",
};

export function dayNumber(dayType: DayType): 1 | 2 | 3 {
  return (DAY_TYPES.indexOf(dayType) + 1) as 1 | 2 | 3;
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
  dayNumber: 1 | 2 | 3;
}

function byCompletion(a: SessionRecord, b: SessionRecord): number {
  return compareDates(a.date, b.date) || (a.finishedAt ?? "").localeCompare(b.finishedAt ?? "");
}

/** Completed sessions on or after the rotation start, oldest first. */
export function completedSince(history: SessionRecord[], rotationStart: ISODate): SessionRecord[] {
  return history.filter((s) => s.status === "done" && s.date >= rotationStart).sort(byCompletion);
}

/** The workout that comes next, given everything completed so far. */
export function nextWorkout(history: SessionRecord[], rotationStart: ISODate): NextWorkout {
  const done = completedSince(history, rotationStart);
  const last = done.at(-1);
  const dayType = last ? DAY_TYPES[(DAY_TYPES.indexOf(last.dayType) + 1) % DAY_TYPES.length]! : DAY_TYPES[0];
  const lastOfType = done.filter((s) => s.dayType === dayType).at(-1);
  const variant: Variant = lastOfType ? flip(lastOfType.variant) : "A";
  return { dayType, variant, dayNumber: dayNumber(dayType) };
}

export interface PlannedDay {
  date: ISODate;
  rest: boolean;
  workout?: NextWorkout;
}

/**
 * Projects the next `days` days from `today`, assuming every planned workout
 * gets done. Fridays are rest. If a session was already completed today, the
 * projection starts with tomorrow's workout.
 */
export function projectSchedule(history: SessionRecord[], rotationStart: ISODate, today: ISODate, days = 7): PlannedDay[] {
  const sim = [...history];
  const out: PlannedDay[] = [];
  const doneToday = history.some((s) => s.status === "done" && s.date === today);
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    if (isFriday(date)) {
      out.push({ date, rest: true });
      continue;
    }
    if (i === 0 && doneToday) {
      const todays = completedSince(history, rotationStart).filter((s) => s.date === today).at(-1)!;
      out.push({ date, rest: false, workout: { dayType: todays.dayType, variant: todays.variant, dayNumber: dayNumber(todays.dayType) } });
      continue;
    }
    const workout = nextWorkout(sim, rotationStart);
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
 * date), then Friday rest, then "done for today", then the next workout.
 */
export function todayState(history: SessionRecord[], rotationStart: ISODate, today: ISODate): TodayState {
  const active = history.filter((s) => s.status === "active").sort(byCompletion).at(-1);
  if (active) return { kind: "active", sessionId: active.id };
  const next = nextWorkout(history, rotationStart);
  if (isFriday(today)) return { kind: "rest", next };
  const doneToday = completedSince(history, rotationStart).filter((s) => s.date === today).at(-1);
  if (doneToday) return { kind: "done", sessionId: doneToday.id, next };
  return { kind: "train", next };
}
