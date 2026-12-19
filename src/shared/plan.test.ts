import { describe, expect, it } from "vitest";
import { BUILTIN } from "./library";
import { planSession, resolveExercise, swapOptions, type Exercise } from "./plan";
import { DEFAULT_TEMPLATES } from "./templates";

function lib(overrides: Record<string, Partial<Exercise>> = {}) {
  const m = new Map<string, Exercise>();
  for (const def of BUILTIN.values()) m.set(def.id, { ...resolveExercise(def), ...overrides[def.id] });
  return m;
}

describe("templates and plans", () => {
  it("every default template references real exercises, 6-7 per session, 3-4 sets", () => {
    for (const day of Object.values(DEFAULT_TEMPLATES)) {
      for (const items of Object.values(day)) {
        expect(items.length).toBeGreaterThanOrEqual(6);
        expect(items.length).toBeLessThanOrEqual(7);
        for (const it of items) {
          expect(BUILTIN.has(it.exerciseId), it.exerciseId).toBe(true);
          expect(it.sets).toBeGreaterThanOrEqual(3);
          expect(it.sets).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it("A and B differ for each day", () => {
    for (const day of Object.values(DEFAULT_TEMPLATES)) {
      expect(day.A.map((i) => i.exerciseId)).not.toEqual(day.B.map((i) => i.exerciseId));
    }
  });

  it("core appears twice a week (chest day runs twice per 6 training days)", () => {
    const coreIds = new Set([...BUILTIN.values()].filter((e) => e.muscle === "abs" || e.muscle === "obliques").map((e) => e.id));
    const days = Object.entries(DEFAULT_TEMPLATES).filter(([, d]) => d.A.some((i) => coreIds.has(i.exerciseId)) && d.B.some((i) => coreIds.has(i.exerciseId)));
    expect(days.map(([k]) => k)).toEqual(["chest_triceps"]);
  });

  it("plans the template as written", () => {
    const plan = planSession(DEFAULT_TEMPLATES.back_biceps.A, lib());
    expect(plan.map((p) => p.exerciseId)).toEqual(DEFAULT_TEMPLATES.back_biceps.A.map((i) => i.exerciseId));
    expect(plan[0]!.sets).toBe(4);
    expect(plan.every((p) => p.swappedFrom === null)).toBe(true);
  });

  it("swaps out an exercise flagged for pain", () => {
    const plan = planSession(DEFAULT_TEMPLATES.chest_triceps.A, lib({ "bench-press": { injured: true } }));
    const first = plan[0]!;
    expect(first.swappedFrom).toBe("bench-press");
    expect(first.exerciseId).not.toBe("bench-press");
    const alt = BUILTIN.get(first.exerciseId)!;
    expect(alt.muscle).toBe("chest");
    // never duplicates an exercise already in the template
    expect(new Set(plan.map((p) => p.exerciseId)).size).toBe(plan.length);
  });

  it("swap options stay in the same muscle group, same pattern first", () => {
    const l = lib();
    const opts = swapOptions(l.get("lat-pulldown")!, l.values(), new Set(["pull-up"]));
    expect(opts.length).toBeGreaterThan(3);
    expect(opts.some((o) => o.id === "pull-up")).toBe(false);
    expect(opts[0]!.pattern).toBe("vertical_pull");
    for (const o of opts) expect(["lats", "back", "traps", "lower_back"]).toContain(o.muscle);
  });

  it("swap options skip archived and injured exercises and other categories", () => {
    const l = lib({ "pec-deck": { archived: true }, "cable-fly": { injured: true } });
    const ids = swapOptions(l.get("bench-press")!, l.values()).map((o) => o.id);
    expect(ids).not.toContain("pec-deck");
    expect(ids).not.toContain("cable-fly");
    expect(ids.every((id) => l.get(id)!.category === "strength")).toBe(true);
  });

  it("resolves per-exercise overrides", () => {
    const def = BUILTIN.get("db-lateral-raise")!;
    const ex = resolveExercise(def, { increment: 1, repMin: 12, repMax: 10, note: "light", injured: true });
    expect(ex.increment).toBe(1);
    expect(ex.repMin).toBe(12);
    expect(ex.repMax).toBe(12); // never below repMin
    expect(ex.note).toBe("light");
    expect(ex.injured).toBe(true);
  });
});
