/**
 * Language-aware labels and dates (pure: pass the language). Dates keep
 * Latin digits with Bangla month and weekday names, like the numbers.
 */
import { weekday, type ISODate } from "@/shared/dates";
import type { Equipment, Muscle } from "@/shared/library-types";
import type { VolumeGroup } from "@/shared/muscles";
import type { Split } from "@/shared/split";
import { translator, type Lang } from "./core";
import { common } from "./dict/common";

type CommonKey = keyof (typeof common)["en"] & string;

export function tc(lang: Lang) {
  return translator(common, lang);
}

/** "20 Dec" / "20 ডিসে", with the year when asked. */
export function fmtDay(date: ISODate, lang: Lang, withYear = false): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const base = `${d} ${tc(lang)(`mo.${m - 1}` as CommonKey)}`;
  return withYear ? `${base} ${y}` : base;
}

export function weekdayLabel(date: ISODate, lang: Lang, short = false): string {
  return tc(lang)(`${short ? "wds" : "wd"}.${weekday(date)}` as CommonKey);
}

export function weekdayByIndex(index: number, lang: Lang, short = false): string {
  return tc(lang)(`${short ? "wds" : "wd"}.${index}` as CommonKey);
}

export function muscleLabel(m: Muscle | string, lang: Lang): string {
  return tc(lang)(`m.${m}` as CommonKey);
}

export function groupLabel(g: VolumeGroup | "cardio" | "mobility" | string, lang: Lang): string {
  return tc(lang)(`g.${g}` as CommonKey);
}

export function equipmentLabel(e: Equipment | string, lang: Lang): string {
  return tc(lang)(`eq.${e}` as CommonKey);
}

const KNOWN_DAYS = new Set(Object.keys(common.en).filter((k) => k.startsWith("day.")).map((k) => k.slice(4)));

/** Name of a day type: the custom name from the split, the preset name, or a generic "Workout". */
export function dayTypeLabel(key: string, split: Pick<Split, "days"> | null | undefined, lang: Lang): string {
  const custom = split?.days.find((d) => d.key === key)?.name;
  if (custom) return custom;
  if (KNOWN_DAYS.has(key) && key !== "short" && key !== "template") return tc(lang)(`day.${key}` as CommonKey);
  return tc(lang)("day.unknown");
}

/** "Saturday, 20 Dec" style header. */
export function longDate(date: ISODate, lang: Lang): string {
  return `${weekdayLabel(date, lang)}, ${fmtDay(date, lang)}`;
}

/** Locale for Intl (Latin digits in Bangla too). */
export function intlLocale(lang: Lang): string {
  return lang === "bn" ? "bn-BD-u-nu-latn" : "en-GB";
}

/** A timestamp as "20 Dec 2026, 10:15" in Bangladesh time. */
export function fmtDateTime(isoString: string, lang: Lang): string {
  const d = new Date(isoString);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${fmtDay(date, lang, true)}, ${time}`;
}

/** "৳149" (Latin digits, thousands with commas). */
export function taka(amount: number): string {
  return `৳${Math.round(amount).toLocaleString("en-US")}`;
}
