/**
 * Template generation from the exercise library. Each day of a split is a
 * list of slots (a movement for a muscle). Every slot has candidates in order
 * of preference; the A template takes the first candidate that fits the
 * training place, the B template the next one, so the two days differ.
 * Experience sets how many exercises a day has and how many sets they get.
 * The 3-Day Rotation in a commercial gym keeps the owner's own templates.
 */
import type { Equipment } from "./library-types";
import type { VolumeGroup } from "./muscles";
import type { DayType, Variant } from "./rotation";
import { PRESETS, type Experience, type PresetId, type Split, type SplitDay, type TrainingPlace } from "./split";
import { DEFAULT_TEMPLATES, type TemplateItem } from "./templates";

/** A day's A and B templates. */
export type DayTemplates = Record<Variant, TemplateItem[]>;
/** Templates for every day of a split. */
export type SplitTemplates = Record<DayType, DayTemplates>;

export const SLOT_IDS = [
  "chest_press",
  "chest_incline",
  "chest_fly",
  "back_vertical",
  "back_row",
  "back_row2",
  "lats_iso",
  "rear_delt",
  "shoulder_press",
  "side_raise",
  "traps",
  "biceps",
  "biceps2",
  "triceps_push",
  "triceps_oh",
  "squat",
  "quads2",
  "leg_ext",
  "hinge",
  "leg_curl",
  "glutes",
  "calves",
  "abs",
  "abs2",
  "forearms",
] as const;
export type SlotId = (typeof SLOT_IDS)[number];

/** Candidates per slot, most preferred first. The list mixes gym and home moves; the place filter decides. */
export const SLOTS: Record<SlotId, string[]> = {
  chest_press: ["bench-press", "db-bench-press", "machine-chest-press", "smith-bench-press", "push-up"],
  chest_incline: ["incline-db-press", "incline-bench-press", "incline-machine-press", "smith-incline-press", "push-up"],
  chest_fly: ["cable-fly", "pec-deck", "db-fly", "low-to-high-cable-fly", "incline-db-fly"],
  back_vertical: ["lat-pulldown", "pull-up", "close-grip-pulldown", "machine-pulldown", "reverse-grip-pulldown", "db-pullover"],
  back_row: ["barbell-row", "t-bar-row", "one-arm-db-row", "seated-cable-row", "chest-supported-db-row", "machine-row"],
  back_row2: ["seated-cable-row", "one-arm-db-row", "chest-supported-t-bar-row", "chest-supported-db-row", "machine-row", "single-arm-cable-row"],
  lats_iso: ["straight-arm-pulldown", "db-pullover"],
  rear_delt: ["face-pull", "reverse-pec-deck", "db-rear-delt-fly", "cable-rear-delt-fly"],
  shoulder_press: ["overhead-press", "db-shoulder-press", "machine-shoulder-press", "arnold-press", "pike-push-up"],
  side_raise: ["db-lateral-raise", "cable-lateral-raise", "machine-lateral-raise", "cable-y-raise"],
  traps: ["db-shrug", "barbell-shrug", "smith-shrug"],
  biceps: ["ez-bar-curl", "incline-db-curl", "barbell-curl", "db-curl", "cable-curl", "spider-curl"],
  biceps2: ["hammer-curl", "preacher-curl", "bayesian-curl", "concentration-curl", "db-curl"],
  triceps_push: ["rope-pushdown", "bar-pushdown", "close-grip-push-up", "db-kickback"],
  triceps_oh: ["overhead-cable-extension", "skull-crusher", "db-overhead-extension", "machine-triceps-extension"],
  squat: ["back-squat", "hack-squat", "leg-press", "front-squat", "smith-squat", "goblet-squat"],
  quads2: ["leg-press", "bulgarian-split-squat", "hack-squat", "walking-lunge", "reverse-lunge", "goblet-squat"],
  leg_ext: ["leg-extension", "step-up", "reverse-lunge"],
  hinge: ["romanian-deadlift", "db-romanian-deadlift", "good-morning", "single-leg-rdl"],
  leg_curl: ["seated-leg-curl", "lying-leg-curl", "standing-leg-curl", "single-leg-rdl", "db-romanian-deadlift"],
  glutes: ["hip-thrust", "machine-hip-thrust", "smith-hip-thrust", "single-leg-hip-thrust"],
  calves: ["standing-calf-raise", "seated-calf-raise", "leg-press-calf-raise", "single-leg-db-calf-raise"],
  abs: ["cable-crunch", "hanging-knee-raise", "crunch", "reverse-crunch", "plank"],
  abs2: ["hanging-leg-raise", "ab-wheel-rollout", "plank", "dead-bug", "bicycle-crunch"],
  forearms: ["wrist-curl", "reverse-wrist-curl", "reverse-curl", "farmers-carry"],
};

/** Equipment a home lifter has: dumbbells, a bench, body weight. */
const HOME_EQUIPMENT = new Set<Equipment>(["dumbbell", "bodyweight"]);
/** Body-weight moves that need gear a home setup usually lacks (a bar, dip station or rig). */
const NEEDS_GYM_GEAR = new Set([
  "pull-up",
  "chin-up",
  "dips",
  "hanging-knee-raise",
  "hanging-leg-raise",
  "inverted-row",
  "back-extension",
  "glute-ham-raise",
  "nordic-curl",
  "decline-sit-up",
  "ab-wheel-rollout",
  "box-jump",
]);
/** Moves labelled for other gear that work just as well with one dumbbell. */
const WORKS_WITH_A_DUMBBELL = new Set(["goblet-squat"]);

export interface LibraryLookup {
  get(id: string): { id: string; equipment: Equipment; compound?: boolean } | undefined;
}

export function fitsPlace(ex: { id: string; equipment: Equipment }, place: TrainingPlace): boolean {
  if (place === "gym") return true;
  if (WORKS_WITH_A_DUMBBELL.has(ex.id)) return true;
  return HOME_EQUIPMENT.has(ex.equipment) && !NEEDS_GYM_GEAR.has(ex.id);
}

/** Slot order for each preset day (most important first). */
const PRESET_DAY_SLOTS: Record<string, SlotId[]> = {
  back_biceps: ["back_vertical", "back_row", "back_row2", "lats_iso", "rear_delt", "biceps", "biceps2"],
  chest_triceps: ["chest_press", "chest_incline", "chest_fly", "triceps_push", "triceps_oh", "abs"],
  shoulders_legs: ["squat", "shoulder_press", "hinge", "leg_ext", "side_raise", "rear_delt", "calves"],
  push: ["chest_press", "shoulder_press", "chest_incline", "side_raise", "triceps_push", "chest_fly", "triceps_oh"],
  pull: ["back_vertical", "back_row", "back_row2", "rear_delt", "biceps", "biceps2", "traps"],
  legs: ["squat", "hinge", "quads2", "leg_curl", "calves", "abs", "glutes"],
  upper: ["chest_press", "back_row", "shoulder_press", "back_vertical", "side_raise", "biceps", "triceps_push"],
  lower: ["squat", "hinge", "quads2", "leg_curl", "calves", "abs", "glutes"],
  full_body: ["squat", "chest_press", "back_row", "shoulder_press", "hinge", "back_vertical", "abs"],
  chest: ["chest_press", "chest_incline", "chest_fly", "chest_press", "chest_fly", "triceps_push"],
  back: ["back_vertical", "back_row", "back_row2", "lats_iso", "rear_delt", "traps"],
  shoulders: ["shoulder_press", "side_raise", "rear_delt", "side_raise", "traps", "abs"],
  arms: ["biceps", "triceps_push", "biceps2", "triceps_oh", "biceps", "triceps_push", "forearms"],
};

/** Slots for each muscle group (for custom days), most important first. */
export const GROUP_SLOTS: Record<VolumeGroup, SlotId[]> = {
  chest: ["chest_press", "chest_incline", "chest_fly"],
  back: ["back_vertical", "back_row", "back_row2", "lats_iso"],
  shoulders: ["shoulder_press", "side_raise", "rear_delt"],
  biceps: ["biceps", "biceps2"],
  triceps: ["triceps_push", "triceps_oh"],
  forearms: ["forearms"],
  quads: ["squat", "quads2", "leg_ext"],
  hamstrings: ["hinge", "leg_curl"],
  glutes: ["glutes"],
  calves: ["calves"],
  core: ["abs", "abs2"],
};

/** Exercises per day and sets per exercise for each experience level. */
export const VOLUME: Record<Experience, { exercises: number; sets: (index: number) => number }> = {
  beginner: { exercises: 5, sets: () => 3 },
  intermediate: { exercises: 6, sets: (i) => (i === 0 ? 4 : 3) },
  advanced: { exercises: 7, sets: (i) => (i < 2 ? 4 : 3) },
};

/** Slots for a day: the preset's own list, or one built from its muscle groups (round robin). */
export function slotsForDay(day: SplitDay, presetDay: boolean): SlotId[] {
  if (presetDay && PRESET_DAY_SLOTS[day.key]) return PRESET_DAY_SLOTS[day.key]!;
  const lists = day.muscles.map((g) => GROUP_SLOTS[g] ?? []);
  const out: SlotId[] = [];
  for (let round = 0; out.length < 12 && lists.some((l) => l.length > round); round++) {
    for (const l of lists) if (l[round]) out.push(l[round]!);
  }
  return out;
}

/**
 * One day's A and B templates. Within a template no exercise repeats; for
 * each slot A takes the first fitting candidate not used yet, and B the
 * fitting candidate after A's when there is one.
 */
export function buildDay(slots: SlotId[], lib: LibraryLookup, place: TrainingPlace, experience: Experience): DayTemplates {
  const { exercises, sets } = VOLUME[experience];
  const pick = (variant: Variant): TemplateItem[] => {
    const used = new Set<string>();
    const chosen: string[] = [];
    for (const slot of slots) {
      if (chosen.length >= exercises) break;
      const fits = SLOTS[slot].filter((id) => {
        const ex = lib.get(id);
        return !!ex && fitsPlace(ex, place) && !used.has(id);
      });
      if (fits.length === 0) continue;
      const choice = variant === "A" ? fits[0]! : (fits[1] ?? fits[0]!);
      used.add(choice);
      chosen.push(choice);
    }
    // multi-joint lifts first (stable), then the extra sets go to the first ones
    const ordered = [...chosen].sort((a, b) => Number(!!lib.get(b)?.compound) - Number(!!lib.get(a)?.compound));
    return ordered.map((exerciseId, i) => ({ exerciseId, sets: sets(i), group: null }));
  };
  return { A: pick("A"), B: pick("B") };
}

function trimForBeginners(items: TemplateItem[]): TemplateItem[] {
  return items.slice(0, VOLUME.beginner.exercises).map((it) => ({ ...it, sets: 3, group: null }));
}

/**
 * Templates for a whole split. The 3-Day Rotation in a gym uses the owner's
 * templates exactly (trimmed to 5 exercises of 3 sets for beginners).
 */
export function generateTemplates(split: Split, lib: LibraryLookup, place: TrainingPlace, experience: Experience): SplitTemplates {
  const out: SplitTemplates = {};
  const presetDays = split.preset !== "custom" ? new Set(PRESETS[split.preset as Exclude<PresetId, "custom">].days.map((d) => d.key)) : new Set<string>();
  for (const day of split.days) {
    const owners = (DEFAULT_TEMPLATES as Record<string, DayTemplates | undefined>)[day.key];
    if (split.preset === "rotation3" && place === "gym" && owners) {
      out[day.key] =
        experience === "beginner"
          ? { A: trimForBeginners(owners.A), B: trimForBeginners(owners.B) }
          : { A: owners.A.map((i) => ({ ...i })), B: owners.B.map((i) => ({ ...i })) };
      continue;
    }
    out[day.key] = buildDay(slotsForDay(day, presetDays.has(day.key)), lib, place, experience);
  }
  return out;
}
