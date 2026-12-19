import { describe, expect, it } from "vitest";
import { CUES_BN } from "./library-cues-bn";
import { EXERCISES } from "./library-data";

const BANGLA = /[ঀ-৿]/;

describe("Bangla form cues", () => {
  it("has an entry for every exercise", () => {
    const missing = EXERCISES.filter((e) => !(e.id in CUES_BN)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  it("has the same number of cues as the English version", () => {
    const mismatched = EXERCISES.filter((e) => CUES_BN[e.id]?.length !== e.cues.length).map(
      (e) => `${e.id}: en ${e.cues.length}, bn ${CUES_BN[e.id]?.length ?? 0}`,
    );
    expect(mismatched).toEqual([]);
  });

  it("uses non-empty cues written in Bangla", () => {
    for (const [id, cues] of Object.entries(CUES_BN)) {
      for (const cue of cues) {
        expect(cue.trim(), id).not.toBe("");
        expect(cue, id).toMatch(BANGLA);
      }
    }
  });

  it("has no ids that are missing from the library", () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    const extra = Object.keys(CUES_BN).filter((id) => !ids.has(id));
    expect(extra).toEqual([]);
  });
});
