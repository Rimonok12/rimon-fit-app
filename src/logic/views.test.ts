import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { doneSession, snapshot } from "./fixtures";
import { bestByExercise, caloriesView, lastPerformance, sessionList, todayView } from "./views";

describe("screen views", () => {
  it("lastPerformance: newest finished sessions first, skipping the current one", () => {
    const a = doneSession("2026-12-10", "lat-pulldown", [[55, 12]]);
    const b = doneSession("2026-12-14", "lat-pulldown", [[60, 10]]);
    const current = doneSession("2026-12-19", "lat-pulldown", [[62.5, 8]], { status: "active" });
    const last = lastPerformance([a, b, current], current.session!.id, 6);
    expect(last["lat-pulldown"]!.map((s) => s.date)).toEqual(["2026-12-14", "2026-12-10"]);
    expect(last["lat-pulldown"]![0]!.sets[0]).toMatchObject({ weightKg: 60, reps: 10, position: 0 });
  });

  it("bestByExercise: Epley e1RM and heaviest, warm-ups ignored", () => {
    const s = doneSession("2026-12-14", "bench-press", [[80, 6], [70, 10]]);
    s.sets.push({ ...s.sets[0]!, id: "00000000-0000-4000-8000-0000000000aa", weightKg: 100, reps: 3, kind: "warmup", position: 9 });
    const best = bestByExercise([s], null);
    expect(best["bench-press"]).toEqual({ e1rm: 96, heaviest: 80 });
  });

  it("sessionList: hard sets and volume like the web History", () => {
    const s = doneSession("2026-12-14", "bench-press", [[80, 6], [70, 10]]);
    expect(sessionList([s])[0]).toMatchObject({ hardSets: 2, volumeKg: 80 * 6 + 70 * 10, exercises: 1 });
  });

  it("todayView: Day 1 on the first day, Day 2 after it is finished, Friday rest", () => {
    const sat = new Date("2026-12-19T06:00:00Z"); // Saturday in Dhaka
    const fresh = todayView(derive(snapshot(), []), sat);
    expect(fresh.state).toMatchObject({ kind: "train", next: { dayType: "back_biceps", variant: "A" } });
    expect(fresh.ctx.today).toBe("2026-12-19");

    const day1 = doneSession("2026-12-19", "lat-pulldown", [[60, 10]]);
    const sun = new Date("2026-12-20T06:00:00Z");
    const next = todayView(derive(snapshot({ sessions: [day1] }), []), sun);
    expect(next.state).toMatchObject({ kind: "train", next: { dayType: "chest_triceps", variant: "A" } });

    // a missed day brings the same workout back
    const tue = new Date("2026-12-22T06:00:00Z");
    expect(todayView(derive(snapshot({ sessions: [day1] }), []), tue).state).toMatchObject({ next: { dayType: "chest_triceps" } });

    const fri = new Date("2026-12-25T06:00:00Z");
    expect(todayView(derive(snapshot({ sessions: [day1] }), []), fri).state.kind).toBe("rest");
  });

  it("todayView: an unfinished session wins", () => {
    const active = doneSession("2026-12-19", "lat-pulldown", [[60, 10]], { status: "active" });
    const v = todayView(derive(snapshot({ sessions: [active] }), []), new Date("2026-12-19T06:00:00Z"));
    expect(v.state.kind).toBe("active");
    expect(v.active?.session?.id).toBe(active.session!.id);
  });

  it("caloriesView: targets from the 7-day average weight", () => {
    const v = caloriesView(snapshot().settings, [{ date: "2026-12-18", weightKg: 86 }, { date: "2026-12-19", weightKg: 85 }], new Date("2026-12-19T06:00:00Z"));
    expect(v.basedOn).toBe("7-day average weight");
    expect(v.targets.weightKg).toBe(85.5);
    expect(v.targets.proteinG).toBe(160);
    const none = caloriesView(snapshot().settings, [], new Date("2026-12-19T06:00:00Z"));
    expect(none.basedOn).toBe("your starting weight");
    expect(none.targets.weightKg).toBe(86);
  });
});
