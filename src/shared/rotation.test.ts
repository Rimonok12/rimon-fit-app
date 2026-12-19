import { describe, expect, it } from "vitest";
import { dayNumber, isRestDay, nextWorkout, projectSchedule, todayState, type SessionRecord } from "./rotation";

const START = "2026-12-19";
let n = 0;
const done = (date: string, dayType: SessionRecord["dayType"], variant: SessionRecord["variant"]): SessionRecord => ({
  id: `s${++n}`,
  date,
  dayType,
  variant,
  status: "done",
  finishedAt: `${date}T12:00:00Z`,
});

describe("rotation", () => {
  it("starts with Back + Biceps, template A", () => {
    expect(nextWorkout([], START)).toEqual({ dayType: "back_biceps", variant: "A", dayNumber: 1 });
  });

  it("advances only on completed sessions", () => {
    const active: SessionRecord = { id: "a", date: START, dayType: "back_biceps", variant: "A", status: "active" };
    expect(nextWorkout([active], START).dayType).toBe("back_biceps");
    expect(nextWorkout([done(START, "back_biceps", "A")], START).dayType).toBe("chest_triceps");
  });

  it("alternates A and B every cycle", () => {
    const h = [
      done("2026-12-19", "back_biceps", "A"),
      done("2026-12-20", "chest_triceps", "A"),
      done("2026-12-21", "shoulders_legs", "A"),
    ];
    expect(nextWorkout(h, START)).toEqual({ dayType: "back_biceps", variant: "B", dayNumber: 1 });
    h.push(done("2026-12-22", "back_biceps", "B"));
    expect(nextWorkout(h, START)).toEqual({ dayType: "chest_triceps", variant: "B", dayNumber: 2 });
  });

  it("brings a missed workout back the next day", () => {
    const h = [done("2026-12-19", "back_biceps", "A")];
    // nothing logged on the 20th; on the 21st chest is still next
    expect(todayState(h, START, "2026-12-21")).toEqual({ kind: "train", next: { dayType: "chest_triceps", variant: "A", dayNumber: 2 } });
  });

  it("ignores sessions before the rotation start", () => {
    const h = [done("2026-12-10", "back_biceps", "A")];
    expect(nextWorkout(h, START).dayType).toBe("back_biceps");
  });

  it("orders back-dated sessions by date", () => {
    // logged later, but dated earlier
    const h = [done("2026-12-20", "chest_triceps", "A"), done("2026-12-19", "back_biceps", "A")];
    expect(nextWorkout(h, START).dayType).toBe("shoulders_legs");
  });

  it("keeps Friday as rest", () => {
    expect(todayState([], START, "2026-12-25").kind).toBe("rest");
  });

  it("an unfinished session wins over everything", () => {
    const active: SessionRecord = { id: "a1", date: "2026-12-24", dayType: "back_biceps", variant: "A", status: "active" };
    expect(todayState([active], START, "2026-12-25")).toEqual({ kind: "active", sessionId: "a1" });
  });

  it("shows done-for-today with the next workout", () => {
    const h = [done("2026-12-19", "back_biceps", "A")];
    const s = todayState(h, START, "2026-12-19");
    expect(s.kind).toBe("done");
    if (s.kind === "done") expect(s.next.dayType).toBe("chest_triceps");
  });

  it("projects a week with Friday rest", () => {
    const week = projectSchedule([], START, "2026-12-19", 8);
    expect(week.map((d) => (d.rest ? "rest" : `${d.workout!.dayNumber}${d.workout!.variant}`))).toEqual([
      "1A", "2A", "3A", "1B", "2B", "3B", "rest", "1A",
    ]);
    expect(week[6]!.date).toBe("2026-12-25");
  });

  it("projection starts after a session done today", () => {
    const h = [done("2026-12-19", "back_biceps", "A")];
    const week = projectSchedule(h, START, "2026-12-19", 3);
    expect(week.map((d) => `${d.workout!.dayNumber}${d.workout!.variant}`)).toEqual(["1A", "2A", "3A"]);
  });
});

describe("rotation with other splits and rest rules", () => {
  const ppl = { days: ["push", "pull", "legs"], restDays: [5] };
  it("cycles through any list of day types", () => {
    const h = [done("2026-12-19", "push", "A"), done("2026-12-20", "pull", "A")];
    expect(nextWorkout(h, START, ppl)).toEqual({ dayType: "legs", variant: "A", dayNumber: 3 });
    h.push(done("2026-12-21", "legs", "A"));
    expect(nextWorkout(h, START, ppl)).toEqual({ dayType: "push", variant: "B", dayNumber: 1 });
  });

  it("a single-day split alternates A and B", () => {
    const fb = { days: ["full_body"], restDays: [0, 2, 4, 5] };
    const h = [done("2026-12-19", "full_body", "A")];
    expect(nextWorkout(h, START, fb)).toEqual({ dayType: "full_body", variant: "B", dayNumber: 1 });
  });

  it("skips sessions of day types that left the split", () => {
    const h = [done("2026-12-19", "back_biceps", "A"), done("2026-12-20", "push", "A")];
    expect(nextWorkout(h, START, ppl).dayType).toBe("pull");
    expect(nextWorkout([done("2026-12-19", "back_biceps", "A")], START, ppl).dayType).toBe("push");
  });

  it("honours several rest weekdays, or none", () => {
    // 2026-12-20 is a Sunday, 2026-12-22 a Tuesday
    const rot = { days: ["upper", "lower"], restDays: [2, 4, 5] };
    expect(todayState([], START, "2026-12-22", rot).kind).toBe("rest");
    expect(todayState([], START, "2026-12-25", { ...rot, restDays: [] }).kind).toBe("train");
    const week = projectSchedule([], START, "2026-12-19", 7, rot);
    expect(week.map((d) => (d.rest ? "rest" : d.workout!.dayType))).toEqual(["upper", "lower", "upper", "rest", "lower", "rest", "rest"]);
  });

  it("the default rotation is the owner's three days with Friday rest", () => {
    expect(isRestDay("2026-12-25")).toBe(true);
    expect(dayNumber("chest_triceps")).toBe(2);
    expect(dayNumber("legs", ["push", "pull", "legs"])).toBe(3);
  });
});
