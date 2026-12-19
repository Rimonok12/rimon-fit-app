import { describe, expect, it } from "vitest";
import { deloadAdvice, formatKg, isStalled, sessionScore, suggestNext, type ProgressionRule } from "./progression";
import type { LoggedSet } from "./strength";

const rule: ProgressionRule = { repMin: 8, repMax: 12, increment: 2.5, loadType: "weight" };
const w = (weightKg: number, reps: number, kind: LoggedSet["kind"] = "working"): LoggedSet => ({ weightKg, reps, kind });

describe("double progression", () => {
  it("asks for a starting weight the first time", () => {
    expect(suggestNext(rule, []).reason).toBe("start");
    expect(suggestNext(rule, [w(20, 10, "warmup")]).reason).toBe("start");
  });

  it("adds the increment when every working set hits 12", () => {
    const s = suggestNext(rule, [w(20, 10, "warmup"), w(40, 12), w(40, 12), w(40, 12)]);
    expect(s).toMatchObject({ reason: "increase", weightKg: 42.5, repTargets: [8, 8, 8] });
  });

  it("respects a per-exercise increment (dumbbells 2 kg)", () => {
    const s = suggestNext({ ...rule, increment: 2 }, [w(16, 12), w(16, 12), w(16, 13)]);
    expect(s.weightKg).toBe(18);
  });

  it("repeats the weight and asks for one more rep when short", () => {
    const s = suggestNext(rule, [w(40, 12), w(40, 11), w(40, 9)]);
    expect(s).toMatchObject({ reason: "repeat", weightKg: 40, repTargets: [12, 12, 10] });
  });

  it("does not increase when a set dropped to a lower weight", () => {
    const s = suggestNext(rule, [w(40, 12), w(40, 12), w(37.5, 12)]);
    expect(s.reason).toBe("repeat");
    expect(s.weightKg).toBe(40);
  });

  it("ignores drop sets for progression", () => {
    const s = suggestNext(rule, [w(40, 12), w(40, 12), w(40, 12), w(30, 15, "drop")]);
    expect(s.reason).toBe("increase");
  });

  it("reduces after missing the bottom of the range twice", () => {
    const s = suggestNext(rule, [w(60, 6), w(60, 5)], [w(60, 7), w(60, 6)]);
    expect(s).toMatchObject({ reason: "reduce", weightKg: 57.5 });
    // a single bad day only repeats
    expect(suggestNext(rule, [w(60, 6), w(60, 5)], [w(57.5, 9)]).reason).toBe("repeat");
  });

  it("handles assisted pull-ups (negative added load moves toward zero)", () => {
    const s = suggestNext({ ...rule, loadType: "bodyweight" }, [w(-20, 12), w(-20, 12), w(-20, 12)]);
    expect(s.weightKg).toBe(-17.5);
  });

  it("keeps loads on a 0.25 kg grid", () => {
    const s = suggestNext({ ...rule, increment: 1.25 }, [w(41.25, 12), w(41.25, 12)]);
    expect(s.weightKg).toBe(42.5);
    expect(formatKg(41.25)).toBe("41.25");
    expect(formatKg(40)).toBe("40");
  });

  it("adds time to holds", () => {
    const s = suggestNext({ repMin: 30, repMax: 60, increment: 0, loadType: "duration" }, [w(0, 60), w(0, 60)]);
    expect(s.reason).toBe("increase");
    expect(s.repTargets).toEqual([65, 65]);
  });

  it("makes no suggestion for cardio", () => {
    expect(suggestNext({ ...rule, loadType: "cardio" }, [w(0, 20)]).reason).toBe("none");
  });
});

describe("stalls and deloads", () => {
  it("flags three sessions without beating the earlier best", () => {
    expect(isStalled([100, 102, 101, 102, 100])).toBe(true);
    expect(isStalled([100, 102, 101, 103, 100])).toBe(false);
    expect(isStalled([100, 100, 100])).toBe(false); // not enough history
  });

  it("scores sessions by best e1RM", () => {
    expect(sessionScore([w(100, 5), w(90, 10)], "weight")).toBe(120);
    expect(sessionScore([w(0, 10), w(0, 8)], "bodyweight")).toBe(18);
  });

  it("suggests a lighter week at 6-8 weeks or on repeated stalls", () => {
    expect(deloadAdvice("2026-12-19", "2027-01-20", 0).kind).toBe("none");
    expect(deloadAdvice("2026-12-19", "2027-02-01", 0)).toEqual({ kind: "soon", weeks: 6 });
    expect(deloadAdvice("2026-12-19", "2027-02-14", 0).kind).toBe("now");
    expect(deloadAdvice("2026-12-19", "2027-01-10", 3).kind).toBe("now");
  });
});
