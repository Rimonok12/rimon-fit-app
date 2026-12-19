import { describe, expect, it } from "vitest";
import { amountCovers, extendPro, nextStatus, normalizeTrx, perMonth, shortenPro, TRX_RE, yearlySaving, DEFAULT_PRICES } from "./payments";

const NOW = new Date("2026-12-20T00:00:00Z");

describe("payment state machine", () => {
  it("allows only the documented moves", () => {
    expect(nextStatus("pending", "approve")).toBe("approved");
    expect(nextStatus("pending", "reject")).toBe("rejected");
    expect(nextStatus("pending", "refund")).toBeNull();
    expect(nextStatus("rejected", "approve")).toBe("approved");
    expect(nextStatus("rejected", "reject")).toBeNull();
    expect(nextStatus("approved", "approve")).toBeNull();
    expect(nextStatus("approved", "reject")).toBeNull();
    expect(nextStatus("approved", "refund")).toBe("refunded");
    expect(nextStatus("refunded", "approve")).toBeNull();
  });

  it("extends Pro from the later of now and the current expiry", () => {
    expect(extendPro(null, NOW, 30)).toBe("2027-01-19T00:00:00.000Z");
    expect(extendPro("2026-12-01T00:00:00.000Z", NOW, 30)).toBe("2027-01-19T00:00:00.000Z");
    expect(extendPro("2027-01-10T00:00:00.000Z", NOW, 365)).toBe("2028-01-10T00:00:00.000Z");
  });

  it("a refund takes the days back, never into the past", () => {
    expect(shortenPro("2027-02-18T00:00:00.000Z", NOW, 30)).toBe("2027-01-19T00:00:00.000Z");
    expect(shortenPro("2026-12-25T00:00:00.000Z", NOW, 30)).toBe(NOW.toISOString());
    expect(shortenPro(null, NOW, 30)).toBeNull();
  });

  it("normalises and checks TrxIDs", () => {
    expect(normalizeTrx(" 9ab1 cd2-efg ")).toBe("9AB1CD2EFG");
    expect(TRX_RE.test("9AB1CD2EFG")).toBe(true);
    expect(TRX_RE.test("ABC")).toBe(false);
    expect(normalizeTrx(42)).toBe("");
  });

  it("prices", () => {
    expect(perMonth(DEFAULT_PRICES, "year")).toBe(82);
    expect(yearlySaving(DEFAULT_PRICES)).toBe(44);
    expect(amountCovers(149, 149)).toBe(true);
    expect(amountCovers(148.99, 149)).toBe(false);
    expect(amountCovers(150, 149)).toBe(true);
  });
});
