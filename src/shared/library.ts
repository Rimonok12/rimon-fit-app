/**
 * The built-in exercise library plus search and filters.
 */
import { z } from "zod";
import { EXERCISES } from "./library-data";
import { CATEGORIES, EQUIPMENT, LOAD_TYPES, MUSCLES, PATTERNS, type Equipment, type ExerciseDef, type Muscle } from "./library-types";
import { groupOf, type VolumeGroup } from "./muscles";

export { EXERCISES };

export const BUILTIN = new Map<string, ExerciseDef>(EXERCISES.map((e) => [e.id, e]));

export interface LibraryFilter {
  query?: string;
  group?: VolumeGroup | "cardio" | "mobility" | null;
  equipment?: Equipment | null;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** True when every word of the query appears in the name, muscle or equipment. */
export function matchesQuery(ex: Pick<ExerciseDef, "name" | "muscle" | "equipment" | "secondary">, query: string): boolean {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const hay = normalize(`${ex.name} ${ex.muscle} ${ex.secondary.join(" ")} ${ex.equipment}`);
  return words.every((w) => hay.includes(w));
}

export function filterLibrary<T extends ExerciseDef>(list: T[], f: LibraryFilter): T[] {
  return list.filter((ex) => {
    if (f.equipment && ex.equipment !== f.equipment) return false;
    if (f.group === "cardio" && ex.category !== "cardio") return false;
    if (f.group === "mobility" && ex.category !== "mobility") return false;
    if (f.group && f.group !== "cardio" && f.group !== "mobility") {
      if (ex.category !== "strength" || groupOf(ex.muscle as Muscle) !== f.group) return false;
    }
    return f.query ? matchesQuery(ex, f.query) : true;
  });
}

/** Fields the owner fills in for a custom exercise. */
export const customExerciseSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    category: z.enum(CATEGORIES),
    muscle: z.enum(MUSCLES),
    secondary: z.array(z.enum(MUSCLES)).max(4),
    equipment: z.enum(EQUIPMENT),
    pattern: z.enum(PATTERNS),
    loadType: z.enum(LOAD_TYPES),
    compound: z.boolean(),
    cues: z.array(z.string().trim().min(1).max(120)).max(5),
    restSec: z.number().int().min(0).max(900),
    increment: z.number().min(0).max(50),
    repMin: z.number().int().min(1).max(100),
    repMax: z.number().int().min(1).max(200),
  })
  .refine((v) => v.repMax >= v.repMin, { message: "Top of the rep range must be at least the bottom", path: ["repMax"] })
  .refine((v) => !v.secondary.includes(v.muscle), { message: "Secondary muscles must differ from the primary", path: ["secondary"] });
export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;

/** Readable slug-like id for a custom exercise (made unique by the caller). */
export function customIdFor(name: string, suffix: string): string {
  const slug = normalize(name).replace(/ /g, "-").slice(0, 40) || "exercise";
  return `c-${slug}-${suffix}`;
}
