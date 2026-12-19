/**
 * Reads a Bangladeshi mobile-money "money received" SMS (bKash, Nagad,
 * Rocket, Upay) forwarded from the owner's phone. Only incoming money counts;
 * sent money, cash out, payments made and OTP messages are ignored.
 */
export interface ParsedSms {
  provider: "bkash" | "nagad" | "rocket" | "upay" | "other";
  amount: number;
  trx: string;
  /** the sender's number as 01XXXXXXXXX, when the message shows it */
  sender: string | null;
}

export function parsePaymentSms(from: string, text: string): ParsedSms | null {
  const t = text.replace(/\s+/g, " ").trim();
  const src = `${from} ${t}`.toLowerCase();

  if (!/(received|money received|cash in|payment received)/i.test(t)) return null;
  if (/\b(sent|cash ?out|payment of tk .* (to|at)|otp|verification code)\b/i.test(t) && !/received/i.test(t)) return null;

  const provider: ParsedSms["provider"] = /bkash/.test(src)
    ? "bkash"
    : /nagad/.test(src)
      ? "nagad"
      : /rocket|16216|dbbl/.test(src)
        ? "rocket"
        : /upay/.test(src)
          ? "upay"
          : "other";

  const amountMatch = t.match(/(?:Tk|BDT|৳)\s*\.?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const trxMatch = t.match(/(?:TrxID|TxnID|TxnId|Trx\.?\s*ID|TrxId|Transaction\s*ID|TxID)\s*[:#]?\s*([A-Z0-9]{6,14})/i);
  if (!amountMatch || !trxMatch) return null;

  const amount = Number(amountMatch[1]!.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const senderMatch = t.match(/from\s*(?:A\/C:?\s*)?(?:\+?88)?(01[3-9]\d{8})/i) || t.match(/Sender\s*:?\s*(?:\+?88)?(01[3-9]\d{8})/i);

  return { provider, amount, trx: trxMatch[1]!.toUpperCase(), sender: senderMatch ? senderMatch[1]! : null };
}
