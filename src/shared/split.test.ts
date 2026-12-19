import { describe, expect, it } from "vitest";
import {
  customSplit,
  OWNER_SPLIT,
  PRESET_ORDER,
  PRESETS,
  presetSplit,
  readRestDays,
  readSplit,
  recommendPreset,
  restDaysSchema,
  rotationOf,
  splitSchema,
  suggestedRestDays,
  trainingDaysPerWeek,
} from "./split";
import { DAY_TYPES } from "./rotation";

describe("splits", () => {
  it("the 3-Day Rotation is exactly the owner's day types in order", () => {
    expect(OWNER_SPLIT.preset).toBe("rotation3");
    expect(OWNER_SPLIT.days.map((d) => d.key)).toEqual([...DAY_TYPES]);
    expect(rotationOf(OWNER_SPLIT, [5])).toEqual({ days: [...DAY_TYPES], restDays: [5] });
  });

  it("every preset is a valid split with unique keys", () => {
    for (const id of PRESET_ORDER) {
      const s = presetSplit(id);
      expect(splitSchema.safeParse(s).success, id).toBe(true);
      expect(trainingDaysPerWeek(PRESETS[id].restDays)).toBeGreaterThanOrEqual(2);
    }
    expect(presetSplit("bro5").days).toHaveLength(5);
    expect(presetSplit("full_body").days).toHaveLength(1);
  });

  it("falls back to the owner's split and Friday rest for missing or broken data", () => {
    expect(readSplit(null)).toEqual(OWNER_SPLIT);
    expect(readSplit({ preset: "ppl", days: [] })).toEqual(OWNER_SPLIT);
    expect(readSplit(presetSplit("ppl")).preset).toBe("ppl");
    expect(readRestDays(undefined)).toEqual([5]);
    expect(readRestDays([5, 4, 5])).toEqual([4, 5]);
    expect(restDaysSchema.safeParse([0, 1, 2, 3, 4, 5, 6]).success).toBe(false);
  });

  it("recommends a split from experience and days a week", () => {
    expect(recommendPreset("beginner", 3)).toBe("full_body");
    expect(recommendPreset("beginner", 6)).toBe("upper_lower");
    expect(recommendPreset("intermediate", 4)).toBe("upper_lower");
    expect(recommendPreset("intermediate", 6)).toBe("rotation3");
    expect(recommendPreset("advanced", 6)).toBe("ppl");
    expect(recommendPreset("advanced", 5)).toBe("bro5");
  });

  it("suggests rest days that leave the asked number of training days", () => {
    for (let d = 1; d <= 7; d++) expect(trainingDaysPerWeek(suggestedRestDays(d))).toBe(d);
    expect(suggestedRestDays(6)).toEqual([5]);
  });

  it("builds custom splits with stable keys", () => {
    const s = customSplit([
      { name: "Chest day", muscles: ["chest", "triceps", "chest"] },
      { key: "d7", name: "  Back  ", muscles: ["back"] },
      { key: "d7", name: "Legs", muscles: ["quads"] },
    ]);
    expect(s.preset).toBe("custom");
    expect(s.days.map((d) => d.key)).toEqual(["d1", "d7", "d3"]);
    expect(s.days[0]!.muscles).toEqual(["chest", "triceps"]);
    expect(s.days[1]!.name).toBe("Back");
    expect(splitSchema.safeParse(s).success).toBe(true);
  });
});
