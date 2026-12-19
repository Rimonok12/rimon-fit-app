import { describe, expect, it } from "vitest";
import { BUILTIN, customExerciseSchema, customIdFor, EXERCISES, filterLibrary, matchesQuery } from "./library";
import { CATEGORIES, EQUIPMENT, LOAD_TYPES, MUSCLES, PATTERNS } from "./library-types";

describe("exercise library", () => {
  it("has 150+ unique, valid entries", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(150);
    expect(BUILTIN.size).toBe(EXERCISES.length);
    for (const e of EXERCISES) {
      expect(e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(CATEGORIES).toContain(e.category);
      expect(MUSCLES).toContain(e.muscle);
      expect(EQUIPMENT).toContain(e.equipment);
      expect(PATTERNS).toContain(e.pattern);
      expect(LOAD_TYPES).toContain(e.loadType);
      expect(e.cues.length).toBeGreaterThanOrEqual(2);
      expect(e.cues.length).toBeLessThanOrEqual(3);
      expect(e.secondary).not.toContain(e.muscle);
      expect(e.restSec).toBeGreaterThanOrEqual(0);
      if (e.category === "cardio") expect(e.loadType).toBe("cardio");
      if (e.repMin !== undefined && e.repMax !== undefined) expect(e.repMax).toBeGreaterThanOrEqual(e.repMin);
    }
  });

  it("covers every muscle group, cardio and mobility, and every equipment type", () => {
    for (const g of ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quads", "hamstrings", "glutes", "calves", "core", "cardio", "mobility"] as const) {
      expect(filterLibrary(EXERCISES, { group: g }).length, g).toBeGreaterThan(2);
    }
    for (const eq of EQUIPMENT) expect(EXERCISES.some((e) => e.equipment === eq), eq).toBe(true);
  });

  it("searches by words in any order", () => {
    expect(matchesQuery(BUILTIN.get("incline-db-press")!, "dumbbell incline")).toBe(true);
    expect(matchesQuery(BUILTIN.get("incline-db-press")!, "squat")).toBe(false);
    const hits = filterLibrary(EXERCISES, { query: "curl", equipment: "cable" });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.equipment === "cable")).toBe(true);
  });

  it("validates custom exercises", () => {
    const ok = customExerciseSchema.safeParse({
      name: "Belt squat", category: "strength", muscle: "quads", secondary: ["glutes"], equipment: "machine",
      pattern: "squat", loadType: "weight", compound: true, cues: ["Stand tall"], restSec: 120, increment: 2.5, repMin: 8, repMax: 12,
    });
    expect(ok.success).toBe(true);
    const bad = customExerciseSchema.safeParse({
      name: "X", category: "strength", muscle: "quads", secondary: ["quads"], equipment: "machine",
      pattern: "squat", loadType: "weight", compound: true, cues: [], restSec: 120, increment: 2.5, repMin: 12, repMax: 8,
    });
    expect(bad.success).toBe(false);
    expect(customIdFor("Belt Squat (machine)", "x7k2")).toBe("c-belt-squat-machine-x7k2");
  });
});
