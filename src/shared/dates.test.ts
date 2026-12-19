import { describe, expect, it } from "vitest";
import { addDays, dateRange, daysBetween, formatDay, isFriday, isISODate, todayIn, weekStart, weekday, weekdayName } from "./dates";

describe("dates", () => {
  it("validates ISO dates strictly", () => {
    expect(isISODate("2026-12-19")).toBe(true);
    expect(isISODate("2026-02-30")).toBe(false);
    expect(isISODate("2026-1-5")).toBe(false);
  });

  it("knows the weekday of the rotation start", () => {
    expect(weekday("2026-12-19")).toBe(6); // Saturday
    expect(weekdayName("2026-12-19")).toBe("Saturday");
    expect(isFriday("2026-12-25")).toBe(true);
    expect(isFriday("2026-12-26")).toBe(false);
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(daysBetween("2026-12-19", "2027-01-02")).toBe(14);
  });

  it("computes today in Dhaka, not UTC", () => {
    // 20:00 UTC on 19 Dec is 02:00 on 20 Dec in Dhaka (UTC+6)
    expect(todayIn("Asia/Dhaka", new Date("2026-12-19T20:00:00Z"))).toBe("2026-12-20");
    expect(todayIn("Asia/Dhaka", new Date("2026-12-19T17:59:00Z"))).toBe("2026-12-19");
  });

  it("starts training weeks on Saturday", () => {
    expect(weekStart("2026-12-19")).toBe("2026-12-19");
    expect(weekStart("2026-12-25")).toBe("2026-12-19"); // Friday ends the week
    expect(weekStart("2026-12-26")).toBe("2026-12-26");
    expect(weekStart("2026-12-22")).toBe("2026-12-19");
  });

  it("formats and ranges", () => {
    expect(formatDay("2026-12-19")).toBe("19 Dec");
    expect(formatDay("2026-12-19", true)).toBe("19 Dec 2026");
    expect(dateRange("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});
