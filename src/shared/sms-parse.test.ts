import { describe, expect, it } from "vitest";
import { parsePaymentSms } from "./sms-parse";

describe("bKash SMS parser", () => {
  it("reads a personal 'money received' message", () => {
    const p = parsePaymentSms("bKash", "You have received Tk 149.00 from 01712345678. Fee Tk 0.00. Balance Tk 1,249.00. TrxID 9AB1CD2EFG at 20/12/2026 10:15");
    expect(p).toEqual({ provider: "bkash", amount: 149, trx: "9AB1CD2EFG", sender: "01712345678" });
  });

  it("reads amounts with commas and a missing sender", () => {
    const p = parsePaymentSms("bKash", "Money Received. Amount: Tk 1,000.00 Sender: unknown Ref: x TrxID: BCD234EFGH Balance: Tk 5,000");
    expect(p).toMatchObject({ amount: 1000, trx: "BCD234EFGH", sender: null });
  });

  it("detects other providers", () => {
    expect(parsePaymentSms("NAGAD", "Money Received. Amount: Tk 999.00 Sender: 01812345678 TxnID: 7XY8ZQ12 Balance: Tk 2,000")?.provider).toBe("nagad");
  });

  it("ignores outgoing money, cash out and codes", () => {
    expect(parsePaymentSms("bKash", "You have sent Tk 500.00 to 01712345678. TrxID 9AB1CD2EFG")).toBeNull();
    expect(parsePaymentSms("bKash", "Cash Out Tk 1,000.00 to Agent 017. TrxID 9AB1CD2EFG")).toBeNull();
    expect(parsePaymentSms("bKash", "Your bKash verification code is 123456")).toBeNull();
    expect(parsePaymentSms("bKash", "You have received Tk 149.00 from 01712345678.")).toBeNull();
  });
});
