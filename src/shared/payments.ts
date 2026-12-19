/**
 * Manual bKash payments for Pro. A lifter sends money (bKash Send Money or
 * the Bangla QR), then submits the TrxID and the sending number. The claim
 * stays pending until a forwarded bKash SMS with the same TrxID and enough
 * money arrives (auto-approve), or the admin approves it by hand.
 *
 *   pending  -> approved | rejected
 *   rejected -> approved           (admin re-checks a mistaken rejection)
 *   approved -> refunded           (admin refunds under the refund policy)
 *
 * Approving extends Pro from max(now, current expiry); refunding takes the
 * same days back (never below now).
 */

export const PLAN_IDS = ["month", "year"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export const PLAN_DAYS: Record<PlanId, number> = { month: 30, year: 365 };
export const DEFAULT_PRICES: Record<PlanId, number> = { month: 149, year: 999 };
export type Prices = Record<PlanId, number>;

export const PAY_METHODS = ["bkash", "qr"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export const PAYMENT_STATUSES = ["pending", "approved", "rejected", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type PaymentAction = "approve" | "reject" | "refund";

const TRANSITIONS: Record<PaymentStatus, Partial<Record<PaymentAction, PaymentStatus>>> = {
  pending: { approve: "approved", reject: "rejected" },
  rejected: { approve: "approved" },
  approved: { refund: "refunded" },
  refunded: {},
};

/** The status after an action, or null when the action is not allowed from here. */
export function nextStatus(from: PaymentStatus, action: PaymentAction): PaymentStatus | null {
  return TRANSITIONS[from][action] ?? null;
}

export function isPlan(x: unknown): x is PlanId {
  return typeof x === "string" && (PLAN_IDS as readonly string[]).includes(x);
}

/** bKash TrxIDs are 10 letters and digits; 8 to 12 are accepted to be safe. */
export const TRX_RE = /^[A-Z0-9]{8,12}$/;

export function normalizeTrx(x: unknown): string {
  return typeof x === "string" ? x.replace(/[\s-]+/g, "").toUpperCase() : "";
}

const DAY_MS = 86_400_000;

/** New Pro expiry after adding `days`: counted from the later of now and the current expiry. */
export function extendPro(currentUntil: string | null, now: Date, days: number): string {
  const base = Math.max(now.getTime(), currentUntil ? Date.parse(currentUntil) : 0);
  return new Date(base + days * DAY_MS).toISOString();
}

/** Pro expiry after a refund takes `days` back (never earlier than now). */
export function shortenPro(currentUntil: string | null, now: Date, days: number): string | null {
  if (!currentUntil) return null;
  const t = Math.max(now.getTime(), Date.parse(currentUntil) - days * DAY_MS);
  return new Date(t).toISOString();
}

/** Monthly price of a plan, for the "about ৳83 a month" line. */
export function perMonth(prices: Prices, plan: PlanId): number {
  return Math.round(prices[plan] / (PLAN_DAYS[plan] / 30));
}

/** Percent saved by the yearly plan against 12 monthly payments. */
export function yearlySaving(prices: Prices): number {
  const twelve = prices.month * 12;
  if (twelve <= 0) return 0;
  return Math.max(0, Math.round((1 - prices.year / twelve) * 100));
}

/** Does a forwarded SMS amount cover the price? (paise rounding tolerated) */
export function amountCovers(smsAmount: number, price: number): boolean {
  return smsAmount + 0.001 >= price;
}
