import type { Equipment, Muscle } from "./library-types";

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: "Chest",
  back: "Upper back",
  lats: "Lats",
  traps: "Traps",
  lower_back: "Lower back",
  front_delts: "Front delts",
  side_delts: "Side delts",
  rear_delts: "Rear delts",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  adductors: "Adductors",
  abductors: "Abductors",
  calves: "Calves",
  abs: "Abs",
  obliques: "Obliques",
  cardio: "Cardio",
  full_body: "Full body",
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbell",
  cable: "Cable",
  machine: "Machine",
  smith: "Smith",
  bodyweight: "Bodyweight",
  kettlebell: "Kettlebell",
  band: "Band",
  ez_bar: "EZ bar",
  trap_bar: "Trap bar",
  cardio_machine: "Cardio machine",
};

/**
 * Muscle groups for weekly volume (hard sets per week, 10-20 guide) and for
 * the library filter chips.
 */
export const VOLUME_GROUPS = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "core",
] as const;
export type VolumeGroup = (typeof VOLUME_GROUPS)[number];

export const GROUP_LABELS: Record<VolumeGroup, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  core: "Core",
};

export function groupOf(muscle: Muscle): VolumeGroup | null {
  switch (muscle) {
    case "chest":
      return "chest";
    case "back":
    case "lats":
    case "traps":
    case "lower_back":
      return "back";
    case "front_delts":
    case "side_delts":
    case "rear_delts":
      return "shoulders";
    case "biceps":
      return "biceps";
    case "triceps":
      return "triceps";
    case "forearms":
      return "forearms";
    case "quads":
    case "adductors":
      return "quads";
    case "hamstrings":
      return "hamstrings";
    case "glutes":
    case "abductors":
      return "glutes";
    case "calves":
      return "calves";
    case "abs":
    case "obliques":
      return "core";
    default:
      return null;
  }
}

/** Evidence-based weekly guide for hard sets per muscle group. */
export const WEEKLY_SETS_GUIDE = { min: 10, max: 20 } as const;
