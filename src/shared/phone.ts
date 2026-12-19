/**
 * Bangladeshi mobile numbers. People type them as 01XXXXXXXXX,
 * +8801XXXXXXXXX or 8801XXXXXXXXX (spaces, dashes and brackets are ignored).
 * Every number is stored and compared as 8801XXXXXXXXX, where the digit after
 * "01" is an operator prefix from 3 to 9 (013 to 019).
 */

export type Phone = string & { readonly __brand: "Phone" };

const PATTERN = /^(?:\+?88)?(01[3-9]\d{8})$/;

/** The normalised number (8801XXXXXXXXX), or null when it is not a valid mobile number. */
export function normalizePhone(input: string): Phone | null {
  const compact = input.trim().replace(/[\s\-().]/g, "");
  const m = PATTERN.exec(compact);
  return m ? (`88${m[1]}` as Phone) : null;
}

/** For screens: 8801540670260 -> "+88 01540-670260". */
export function formatPhone(phone: string): string {
  const local = phone.startsWith("88") ? phone.slice(2) : phone;
  if (local.length !== 11) return phone;
  return `+88 ${local.slice(0, 5)}-${local.slice(5)}`;
}

/** Keeps what a phone field may hold while typing: digits and a leading +, at most 14 characters. */
export function cleanPhoneInput(input: string): string {
  const plus = input.trimStart().startsWith("+") ? "+" : "";
  return (plus + input.replace(/\D/g, "")).slice(0, 14);
}

/** Parses a comma-separated list (the OWNER_PHONES setting). Invalid entries are skipped. */
export function parsePhoneList(value: string | undefined | null): Phone[] {
  if (!value) return [];
  const out = new Set<Phone>();
  for (const part of value.split(",")) {
    const p = normalizePhone(part);
    if (p) out.add(p);
  }
  return [...out];
}
