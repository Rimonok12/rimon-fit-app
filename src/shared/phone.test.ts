import { describe, expect, it } from "vitest";
import { cleanPhoneInput, formatPhone, normalizePhone, parsePhoneList } from "./phone";

describe("normalizePhone", () => {
  it("accepts the three ways people type a number", () => {
    expect(normalizePhone("01540670260")).toBe("8801540670260");
    expect(normalizePhone("+8801540670260")).toBe("8801540670260");
    expect(normalizePhone("8801540670260")).toBe("8801540670260");
  });

  it("ignores spaces, dashes and brackets", () => {
    expect(normalizePhone(" 01540-670260 ")).toBe("8801540670260");
    expect(normalizePhone("+88 (015) 4067 0260")).toBe("8801540670260");
    expect(normalizePhone("01540.670.260")).toBe("8801540670260");
  });

  it("accepts every operator prefix from 013 to 019", () => {
    for (const p of ["3", "4", "5", "6", "7", "8", "9"]) expect(normalizePhone(`01${p}12345678`)).toBe(`8801${p}12345678`);
  });

  it("refuses other prefixes, lengths and characters", () => {
    for (const bad of [
      "01212345678", // 012 is not a mobile prefix
      "01112345678",
      "01012345678",
      "0154067026", // 10 digits
      "015406702601", // 12 digits
      "1540670260", // missing the leading 0
      "+8801212345678",
      "+8811540670260",
      "+9101540670260",
      "8801540670260 1",
      "0154067026a",
      "",
      "+",
      "880",
    ]) {
      expect(normalizePhone(bad), bad).toBeNull();
    }
  });
});

describe("formatPhone", () => {
  it("formats for screens", () => {
    expect(formatPhone("8801540670260")).toBe("+88 01540-670260");
  });
  it("leaves anything unexpected alone", () => {
    expect(formatPhone("123")).toBe("123");
  });
});

describe("cleanPhoneInput", () => {
  it("keeps digits and a leading plus", () => {
    expect(cleanPhoneInput("01540-670 260")).toBe("01540670260");
    expect(cleanPhoneInput("+88 01540")).toBe("+8801540");
    expect(cleanPhoneInput("abc")).toBe("");
    expect(cleanPhoneInput("1234567890123456789")).toBe("12345678901234");
  });
});

describe("parsePhoneList", () => {
  it("normalises, removes duplicates and skips invalid entries", () => {
    expect(parsePhoneList("01540670260, +8801540670260,8801711000000, nope, 012")).toEqual(["8801540670260", "8801711000000"]);
  });
  it("is empty when unset", () => {
    expect(parsePhoneList(undefined)).toEqual([]);
    expect(parsePhoneList("")).toEqual([]);
  });
});
