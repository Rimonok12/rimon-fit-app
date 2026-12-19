import { describe, expect, it } from "vitest";
import { BUILTIN } from "./library";
import { PRESET_ORDER, customSplit, presetSplit } from "./split";
import { fitsPlace, generateTemplates, SLOTS, VOLUME } from "./template-gen";
import { DEFAULT_TEMPLATES } from "./templates";

const lib = { get: (id: string) => BUILTIN.get(id) };

describe("template generation", () => {
  it("every slot candidate exists in the library", () => {
    for (const [slot, ids] of Object.entries(SLOTS)) for (const id of ids) expect(BUILTIN.has(id), `${slot}: ${id}`).toBe(true);
  });

  it("the 3-Day Rotation in a gym is exactly the owner's templates", () => {
    const t = generateTemplates(presetSplit("rotation3"), lib, "gym", "intermediate");
    expect(t).toEqual(DEFAULT_TEMPLATES);
    const adv = generateTemplates(presetSplit("rotation3"), lib, "gym", "advanced");
    expect(adv).toEqual(DEFAULT_TEMPLATES);
  });

  it("beginners get fewer exercises and 3 sets", () => {
    const t = generateTemplates(presetSplit("rotation3"), lib, "gym", "beginner");
    for (const day of Object.values(t)) {
      expect(day.A.length).toBe(5);
      expect(day.A.every((i) => i.sets === 3)).toBe(true);
    }
  });

  for (const place of ["gym", "home"] as const) {
    for (const experience of ["beginner", "intermediate", "advanced"] as const) {
      it(`every preset works for ${experience} lifters at ${place}`, () => {
        for (const id of PRESET_ORDER) {
          const split = presetSplit(id);
          const t = generateTemplates(split, lib, place, experience);
          expect(Object.keys(t).sort()).toEqual(split.days.map((d) => d.key).sort());
          for (const [key, day] of Object.entries(t)) {
            for (const items of [day.A, day.B]) {
              expect(items.length, `${id}/${key}`).toBeGreaterThanOrEqual(4);
              if (!(id === "rotation3" && place === "gym")) expect(items.length).toBeLessThanOrEqual(VOLUME[experience].exercises);
              expect(new Set(items.map((i) => i.exerciseId)).size).toBe(items.length);
              for (const it of items) {
                const ex = BUILTIN.get(it.exerciseId)!;
                expect(ex, it.exerciseId).toBeTruthy();
                expect(fitsPlace(ex, place), `${it.exerciseId} at ${place}`).toBe(true);
                expect(it.sets).toBeGreaterThanOrEqual(3);
                expect(it.sets).toBeLessThanOrEqual(4);
              }
            }
            if (!(id === "rotation3" && place === "gym")) expect(day.A.map((i) => i.exerciseId), `${id}/${key} A vs B`).not.toEqual(day.B.map((i) => i.exerciseId));
          }
        }
      });
    }
  }

  it("home templates use only dumbbells and body weight (no bar, rack or machine)", () => {
    const t = generateTemplates(presetSplit("ppl"), lib, "home", "intermediate");
    const ids = Object.values(t).flatMap((d) => [...d.A, ...d.B]).map((i) => i.exerciseId);
    expect(ids).not.toContain("pull-up");
    expect(ids).not.toContain("bench-press");
    expect(ids).toContain("db-bench-press");
  });

  it("custom days are built from their muscle groups", () => {
    const split = customSplit([{ name: "Arms", muscles: ["biceps", "triceps"] }]);
    const t = generateTemplates(split, lib, "gym", "intermediate");
    const muscles = t.d1!.A.map((i) => BUILTIN.get(i.exerciseId)!.muscle);
    expect(new Set(muscles)).toEqual(new Set(["biceps", "triceps"]));
    expect(t.d1!.A[0]!.sets).toBe(4);
  });
});
