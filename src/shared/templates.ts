/**
 * The owner's A/B templates for the 3-Day Rotation. They can be edited
 * (reorder, add, remove, set counts, supersets); these are the starting
 * point the "3-Day Rotation" preset copies for a gym lifter.
 */
import type { DAY_TYPES, DayType, Variant } from "./rotation";

export interface TemplateItem {
  exerciseId: string;
  /** working sets */
  sets: number;
  /** exercises sharing a group key form a superset (rest after the group) */
  group?: string | null;
}

/** Templates per day type of the user's split. */
export type TemplateSet = Record<DayType, Record<Variant, TemplateItem[]>>;

const t = (exerciseId: string, sets = 3, group: string | null = null): TemplateItem => ({ exerciseId, sets, group });

export const DEFAULT_TEMPLATES: Record<(typeof DAY_TYPES)[number], Record<Variant, TemplateItem[]>> = {
  back_biceps: {
    A: [
      t("lat-pulldown", 4),
      t("barbell-row"),
      t("seated-cable-row"),
      t("straight-arm-pulldown"),
      t("face-pull"),
      t("ez-bar-curl"),
      t("hammer-curl"),
    ],
    B: [
      t("pull-up", 4),
      t("t-bar-row"),
      t("one-arm-db-row"),
      t("straight-arm-pulldown"),
      t("face-pull"),
      t("incline-db-curl"),
      t("preacher-curl"),
    ],
  },
  chest_triceps: {
    A: [
      t("bench-press", 4),
      t("incline-db-press"),
      t("cable-fly"),
      t("rope-pushdown"),
      t("overhead-cable-extension"),
      t("cable-crunch"),
    ],
    B: [
      t("incline-bench-press", 4),
      t("machine-chest-press"),
      t("pec-deck"),
      t("dips"),
      t("skull-crusher"),
      t("hanging-knee-raise"),
    ],
  },
  shoulders_legs: {
    A: [
      t("back-squat", 4),
      t("overhead-press"),
      t("romanian-deadlift"),
      t("leg-extension"),
      t("db-lateral-raise"),
      t("reverse-pec-deck"),
      t("standing-calf-raise"),
    ],
    B: [
      t("hack-squat", 4),
      t("db-shoulder-press"),
      t("seated-leg-curl"),
      t("bulgarian-split-squat"),
      t("cable-lateral-raise"),
      t("cable-y-raise"),
      t("seated-calf-raise"),
    ],
  },
};
