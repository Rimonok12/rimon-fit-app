/**
 * Training splits. A split is an ordered list of day types; each day type has
 * a key, a name (presets name theirs through the dictionary), the muscle
 * groups it targets, and A/B templates (stored per user). The rest rule says
 * which weekdays are rest days. Presets cover the common splits; "custom"
 * (Pro) lets a lifter define the days and muscles themselves.
 */
import { z } from "zod";
import { DAY_KEY_RE, DAY_TYPES, DEFAULT_REST_DAYS, type DayType, type Rotation } from "./rotation";
import { VOLUME_GROUPS, type VolumeGroup } from "./muscles";

export const PRESET_IDS = ["rotation3", "ppl", "upper_lower", "full_body", "bro5", "custom"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export const EXPERIENCE = ["beginner", "intermediate", "advanced"] as const;
export type Experience = (typeof EXPERIENCE)[number];

export const TRAINING_PLACES = ["gym", "home"] as const;
export type TrainingPlace = (typeof TRAINING_PLACES)[number];

export interface SplitDay {
  key: DayType;
  /** custom days carry their own name; preset days are named by the dictionary (split.day.<key>) */
  name?: string | null;
  muscles: VolumeGroup[];
}

export interface Split {
  preset: PresetId;
  days: SplitDay[];
}

export const splitDaySchema = z.object({
  key: z.string().regex(DAY_KEY_RE),
  name: z.string().trim().min(1).max(32).nullable().optional(),
  muscles: z.array(z.enum(VOLUME_GROUPS)).min(1).max(8),
});

export const splitSchema = z
  .object({
    preset: z.enum(PRESET_IDS),
    days: z.array(splitDaySchema).min(1).max(7),
  })
  .refine((s) => new Set(s.days.map((d) => d.key)).size === s.days.length, { message: "Day keys must be unique", path: ["days"] });

export const restDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(6)
  .transform((d) => [...new Set(d)].sort((a, b) => a - b));

const day = (key: string, muscles: VolumeGroup[]): SplitDay => ({ key, muscles });

export interface PresetDef {
  id: Exclude<PresetId, "custom">;
  days: SplitDay[];
  /** suggested rest weekdays (Saturday-to-Friday week, Friday off) */
  restDays: number[];
  /** training days a week this preset is built for */
  daysPerWeek: number[];
  level: Experience[];
}

export const PRESETS: Record<Exclude<PresetId, "custom">, PresetDef> = {
  rotation3: {
    id: "rotation3",
    days: [day("back_biceps", ["back", "biceps"]), day("chest_triceps", ["chest", "triceps", "core"]), day("shoulders_legs", ["shoulders", "quads", "hamstrings", "calves"])],
    restDays: [5],
    daysPerWeek: [5, 6],
    level: ["intermediate", "advanced"],
  },
  ppl: {
    id: "ppl",
    days: [
      day("push", ["chest", "shoulders", "triceps"]),
      day("pull", ["back", "biceps"]),
      day("legs", ["quads", "hamstrings", "glutes", "calves", "core"]),
    ],
    restDays: [5],
    daysPerWeek: [6],
    level: ["intermediate", "advanced"],
  },
  upper_lower: {
    id: "upper_lower",
    days: [day("upper", ["chest", "back", "shoulders", "biceps", "triceps"]), day("lower", ["quads", "hamstrings", "glutes", "calves", "core"])],
    // train Saturday, Sunday, Monday, Wednesday
    restDays: [2, 4, 5],
    daysPerWeek: [4],
    level: ["beginner", "intermediate"],
  },
  full_body: {
    id: "full_body",
    days: [day("full_body", ["quads", "chest", "back", "shoulders", "hamstrings", "core"])],
    // train Saturday, Monday, Wednesday
    restDays: [0, 2, 4, 5],
    daysPerWeek: [2, 3],
    level: ["beginner"],
  },
  bro5: {
    id: "bro5",
    days: [
      day("chest", ["chest"]),
      day("back", ["back"]),
      day("shoulders", ["shoulders"]),
      day("legs", ["quads", "hamstrings", "glutes", "calves"]),
      day("arms", ["biceps", "triceps", "forearms"]),
    ],
    restDays: [4, 5],
    daysPerWeek: [5],
    level: ["intermediate", "advanced"],
  },
};

export const PRESET_ORDER: Exclude<PresetId, "custom">[] = ["rotation3", "ppl", "upper_lower", "full_body", "bro5"];

/** Every day key a preset uses (for naming sessions from an older split). */
export const PRESET_DAY_KEYS = new Set(Object.values(PRESETS).flatMap((p) => p.days.map((d) => d.key)));

export function presetSplit(id: Exclude<PresetId, "custom">): Split {
  return { preset: id, days: PRESETS[id].days.map((d) => ({ ...d, muscles: [...d.muscles] })) };
}

/** The owner's split: the 3-Day Rotation, exactly as before. */
export const OWNER_SPLIT: Split = presetSplit("rotation3");

/** A saved split, or the 3-Day Rotation when nothing (or something invalid) is stored. */
export function readSplit(raw: unknown): Split {
  const parsed = splitSchema.safeParse(raw);
  return parsed.success ? (parsed.data as Split) : OWNER_SPLIT;
}

export function readRestDays(raw: unknown): number[] {
  const parsed = restDaysSchema.safeParse(raw);
  return parsed.success ? parsed.data : [...DEFAULT_REST_DAYS];
}

export function rotationOf(split: Split, restDays: readonly number[]): Rotation {
  return { days: split.days.map((d) => d.key), restDays };
}

export function trainingDaysPerWeek(restDays: readonly number[]): number {
  return 7 - new Set(restDays).size;
}

/**
 * Which preset to suggest for an experience level and the number of days a
 * week someone can train.
 */
export function recommendPreset(experience: Experience, daysPerWeek: number): Exclude<PresetId, "custom"> {
  if (daysPerWeek <= 3) return "full_body";
  if (daysPerWeek === 4) return "upper_lower";
  if (experience === "beginner") return daysPerWeek >= 5 ? "upper_lower" : "full_body";
  if (daysPerWeek === 5) return experience === "advanced" ? "bro5" : "rotation3";
  return experience === "advanced" ? "ppl" : "rotation3";
}

/**
 * Rest weekdays to suggest for a number of training days a week (the week
 * runs Saturday to Friday; Friday is the first rest day).
 */
export function suggestedRestDays(daysPerWeek: number): number[] {
  switch (Math.max(1, Math.min(7, daysPerWeek))) {
    case 7:
      return [];
    case 6:
      return [5];
    case 5:
      return [4, 5];
    case 4:
      return [2, 4, 5];
    case 3:
      return [0, 2, 4, 5];
    case 2:
      return [0, 1, 3, 4, 5];
    default:
      return [0, 1, 2, 3, 4, 5];
  }
}

/** Keys for the days of a custom split: d1, d2, ... (stable, so templates survive renames). */
export function customDayKey(index: number): string {
  return `d${index + 1}`;
}

/** Turns the custom split builder's rows into a split (keys kept when given, else d1, d2...). */
export function customSplit(days: { key?: string; name: string; muscles: VolumeGroup[] }[]): Split {
  const used = new Set<string>();
  const out: SplitDay[] = days.map((d, i) => {
    let key = d.key && DAY_KEY_RE.test(d.key) && !used.has(d.key) ? d.key : customDayKey(i);
    let n = i;
    while (used.has(key)) key = customDayKey(++n);
    used.add(key);
    return { key, name: d.name.trim().slice(0, 32), muscles: [...new Set(d.muscles)] };
  });
  return { preset: "custom", days: out };
}

export { DAY_TYPES };
