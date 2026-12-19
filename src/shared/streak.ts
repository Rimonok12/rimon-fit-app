/**
 * Consistency: training streak and the calendar heatmap. Friday is the
 * planned rest day, so it never breaks a streak (and does not add to it).
 */
import { addDays, dateRange, isFriday, type ISODate } from "./dates";

export interface Streak {
  current: number;
  best: number;
}

/**
 * Counts training days in a row. Today only counts once trained; an
 * untrained today does not break the streak yet.
 */
export function trainingStreak(trained: Set<ISODate>, today: ISODate): Streak {
  let current = 0;
  let day = trained.has(today) ? today : addDays(today, -1);
  for (let i = 0; i < 4000; i++) {
    if (isFriday(day) && !trained.has(day)) {
      day = addDays(day, -1);
      continue;
    }
    if (!trained.has(day)) break;
    current++;
    day = addDays(day, -1);
  }

  const all = [...trained].filter((d) => d <= today).sort();
  let best = 0;
  let run = 0;
  let prev: ISODate | null = null;
  for (const d of all) {
    if (prev === null) run = 1;
    else {
      // days strictly between prev and d must all be Fridays
      let gapOk = true;
      for (let x = addDays(prev, 1); x < d; x = addDays(x, 1)) {
        if (!isFriday(x)) {
          gapOk = false;
          break;
        }
      }
      run = gapOk ? run + 1 : 1;
    }
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatCell {
  date: ISODate;
  level: HeatLevel;
  rest: boolean;
  sets: number;
}

/** Heatmap cells for the date range; level from hard sets that day. */
export function heatmap(setsByDate: Map<ISODate, number>, start: ISODate, end: ISODate): HeatCell[] {
  return dateRange(start, end).map((date) => {
    const sets = setsByDate.get(date) ?? 0;
    const level: HeatLevel = sets === 0 ? 0 : sets < 10 ? 1 : sets < 16 ? 2 : sets < 22 ? 3 : 4;
    return { date, level, rest: isFriday(date), sets };
  });
}
