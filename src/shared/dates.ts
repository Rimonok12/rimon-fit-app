/**
 * Calendar dates as plain "YYYY-MM-DD" strings. All maths runs on UTC
 * midnights so time zones and DST can never shift a day.
 */

export type ISODate = string;

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(value: string): value is ISODate {
  const m = RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return toISO(d) === value;
}

function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

function fromISO(date: ISODate): Date {
  if (!isISODate(date)) throw new Error(`Invalid date: ${date}`);
  return new Date(`${date}T00:00:00Z`);
}

/** Today's date in a time zone (the owner trains in Asia/Dhaka). */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = fromISO(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toISO(d);
}

/** 0 = Sunday ... 5 = Friday, 6 = Saturday */
export function weekday(date: ISODate): number {
  return fromISO(date).getUTCDay();
}

export const FRIDAY = 5;
export const SATURDAY = 6;

export function isFriday(date: ISODate): boolean {
  return weekday(date) === FRIDAY;
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

/**
 * Training weeks start on Saturday (Friday is the weekend rest day), so a
 * week runs Saturday to Friday.
 */
export function weekStart(date: ISODate): ISODate {
  const back = (weekday(date) - SATURDAY + 7) % 7;
  return addDays(date, -back);
}

export function compareDates(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive list of dates from start to end. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekdayName(date: ISODate, short = false): string {
  const name = WEEKDAYS[weekday(date)] ?? "";
  return short ? name.slice(0, 3) : name;
}

/** "19 Dec" or "19 Dec 2026" */
export function formatDay(date: ISODate, withYear = false): string {
  const d = fromISO(date);
  const base = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return withYear ? `${base} ${d.getUTCFullYear()}` : base;
}

export function yearOf(date: ISODate): number {
  return Number(date.slice(0, 4));
}
