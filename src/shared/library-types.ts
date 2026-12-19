/**
 * Shape of one exercise in the built-in library. Custom exercises the owner
 * adds later use the same fields (stored in the database).
 */

export const MUSCLES = [
  "chest",
  "back",
  "lats",
  "traps",
  "lower_back",
  "front_delts",
  "side_delts",
  "rear_delts",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "adductors",
  "abductors",
  "calves",
  "abs",
  "obliques",
  "cardio",
  "full_body",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "smith",
  "bodyweight",
  "kettlebell",
  "band",
  "ez_bar",
  "trap_bar",
  "cardio_machine",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const CATEGORIES = ["strength", "cardio", "mobility"] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * Movement pattern. Swaps prefer an exercise with the same pattern, then the
 * same primary muscle.
 */
export const PATTERNS = [
  "horizontal_press",
  "incline_press",
  "decline_press",
  "fly",
  "dip",
  "vertical_pull",
  "horizontal_pull",
  "pullover",
  "shrug",
  "back_extension",
  "vertical_press",
  "front_raise",
  "lateral_raise",
  "rear_delt",
  "upright_row",
  "curl",
  "triceps_extension",
  "pushdown",
  "close_grip_press",
  "wrist",
  "grip",
  "squat",
  "lunge",
  "hinge",
  "leg_curl",
  "leg_extension",
  "hip_thrust",
  "adduction",
  "abduction",
  "calf_raise",
  "crunch",
  "leg_raise",
  "anti_extension",
  "anti_rotation",
  "rotation",
  "carry",
  "full_body",
  "cardio",
  "mobility",
] as const;
export type Pattern = (typeof PATTERNS)[number];

/**
 * How a set is measured.
 * - weight: kg x reps (barbell, dumbbell, cable, machine...)
 * - bodyweight: reps, kg is ADDED load (0 = body weight, negative = assistance)
 * - duration: seconds held (planks, carries for time, mobility holds)
 * - cardio: minutes, optional distance (km), incline (%), speed (km/h)
 */
export const LOAD_TYPES = ["weight", "bodyweight", "duration", "cardio"] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

export interface ExerciseDef {
  /** kebab-case, unique, never renamed once shipped */
  id: string;
  name: string;
  category: Category;
  /** primary muscle */
  muscle: Muscle;
  secondary: Muscle[];
  equipment: Equipment;
  pattern: Pattern;
  loadType: LoadType;
  /** multi-joint lift (gets a warm-up ramp and longer rest) */
  compound: boolean;
  /** 2-3 short form cues */
  cues: string[];
  /** default rest after a working set, seconds */
  restSec: number;
  /** weight step for progression, kg (0 for duration/cardio) */
  increment: number;
  /** optional rep range override (defaults to 8-12) */
  repMin?: number;
  repMax?: number;
}
