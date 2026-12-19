import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fill, translator, type Dict, type Table } from "./core";
import { native } from "./native";

/**
 * Every dictionary (the copies of the web app's ./dict files and the app's own
 * native.ts) has the same keys in English and Bangla, no empty strings, the
 * same {placeholders} in both, and the Bangla side is really Bangla (or a
 * deliberate brand, unit or number string). The same rules as the web test.
 */
const dir = path.join(__dirname, "dict");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".ts"));

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const BANGLA = /[ঀ-৿]/;
/** Bangla values that may legitimately have no Bangla letters (brand, units, codes). */
const LATIN_OK = /^(Pro|RepUp[\w\s]*|lb|kcal|EN|TrxID|bKash|QR|APK|OTP|kg|ID|Android|SMS|01X+|[\d\s.,:/৳+×%-]+|[A-Z]{1,3}|\{\w+\}.*)$/;
/** a language picker names each language in its own script */
const OWN_SCRIPT = new Set(["lang.name.en"]);

function check(name: string, d: Dict<Table>) {
  const en = Object.keys(d.en).sort();
  const bn = Object.keys(d.bn).sort();
  expect(bn, `${name}: keys differ`).toEqual(en);
  for (const k of en) {
    const e = d.en[k]!;
    const b = (d.bn as Table)[k]!;
    expect(e.trim().length, `${name} en.${k} is empty`).toBeGreaterThan(0);
    expect(b.trim().length, `${name} bn.${k} is empty`).toBeGreaterThan(0);
    expect(placeholders(b), `${name} ${k}: placeholders differ`).toEqual(placeholders(e));
    if (!BANGLA.test(b) && !k.endsWith("switchTo") && !OWN_SCRIPT.has(k)) expect(LATIN_OK.test(b.trim()), `${name} bn.${k} has no Bangla: "${b}"`).toBe(true);
  }
}

describe("dictionaries", () => {
  it("the web dictionaries were copied", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  for (const file of files) {
    it(`${file}: same keys, placeholders and real Bangla`, async () => {
      const mod = (await import(path.join(dir, file))) as Record<string, Dict<Table>>;
      const dicts = Object.values(mod).filter((d) => d && typeof d === "object" && "en" in d && "bn" in d);
      expect(dicts.length, file).toBeGreaterThan(0);
      for (const d of dicts) check(file, d);
    });
  }

  it("native.ts: same keys, placeholders and real Bangla", () => {
    check("native.ts", native as unknown as Dict<Table>);
  });

  it("native.ts has no unused keys (each one appears in the app's code)", () => {
    const src = path.join(__dirname, "..");
    let code = "";
    const walk = (p: string) => {
      for (const f of fs.readdirSync(p, { withFileTypes: true })) {
        const full = path.join(p, f.name);
        if (f.isDirectory()) {
          if (f.name !== "shared" && f.name !== "i18n") walk(full);
        } else if (/\.tsx?$/.test(f.name) && !f.name.endsWith(".test.ts")) code += fs.readFileSync(full, "utf8");
      }
    };
    walk(src);
    const unused = Object.keys(native.en).filter((k) => !code.includes(`"${k}"`));
    expect(unused).toEqual([]);
  });

  it("fills placeholders and falls back to English, then the key", () => {
    expect(fill("{n} sets of {r}", { n: 3, r: 10 })).toBe("3 sets of 10");
    expect(fill("{x} stays", {})).toBe("{x} stays");
    const d = { en: { a: "A {n}", b: "B" }, bn: { a: "এ {n}", b: "" } } as unknown as Dict<{ a: string; b: string }>;
    const t = translator(d, "bn");
    expect(t("a", { n: 2 })).toBe("এ 2");
    expect(t("b")).toBe("B");
  });

  it("keeps Latin digits for weights, reps and prices in Bangla", () => {
    const t = translator(native, "bn");
    expect(t("trial.left", { n: 5 })).toContain("5");
    expect(t("pay.pendingBody", { trx: "9AB1CD2EFG" })).toContain("9AB1CD2EFG");
  });
});
