import { describe, expect, it } from "vitest";
import { cmToFtIn, formatWeight, ftInToCm, kgTo, lbStepFor, suggestNextIn, toKg } from "./units";

describe("units", () => {
  it("converts weights both ways", () => {
    expect(kgTo(100, "lb")).toBe(220.5);
    expect(kgTo(42.5, "kg")).toBe(42.5);
    expect(kgTo(41.25, "kg")).toBe(41.25);
    expect(formatWeight(41.25, "kg")).toBe("41.25");
    expect(toKg(225, "lb")).toBe(102.06);
    expect(formatWeight(toKg(135, "lb"), "lb")).toBe("135");
    expect(lbStepFor(2.5)).toBe(5);
    expect(lbStepFor(1.25)).toBe(2.5);
  });

  it("converts heights", () => {
    expect(cmToFtIn(172.7)).toEqual({ ft: 5, inch: 8 });
    expect(ftInToCm(5, 8)).toBe(172.7);
    expect(cmToFtIn(182.6)).toEqual({ ft: 6, inch: 0 });
  });

  it("progresses in whole pounds", () => {
    const rule = { repMin: 8, repMax: 12, increment: 2.5, loadType: "weight" as const };
    const last = [0, 1, 2].map(() => ({ weightKg: toKg(135, "lb"), reps: 12, kind: "working" as const }));
    const s = suggestNextIn("lb", rule, last);
    expect(s.reason).toBe("increase");
    expect(kgTo(s.weightKg!, "lb")).toBe(140);
    expect(suggestNextIn("kg", rule, [{ weightKg: 60, reps: 12, kind: "working" }]).weightKg).toBe(62.5);
  });
});
