/**
 * A small typed dictionary approach (no library). Each area of the app has
 * its own dictionary file with an English and a Bangla table; TypeScript
 * makes sure both have exactly the same keys, and a unit test checks that
 * the {placeholders} match. Components import only the dictionaries they
 * use, so each page ships only its own strings.
 *
 * Numbers for weights, reps and prices stay in Latin digits in both
 * languages (that is how gyms and price tags write them).
 */

export const LANGS = ["bn", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "bn";

export type Table = Record<string, string>;
export interface Dict<E extends Table> {
  en: E;
  bn: { [K in keyof E]: string };
}

/** Declares a dictionary: the Bangla table must have the same keys as the English one. */
export function defineDict<const E extends Table>(d: { en: E; bn: { [K in keyof E]: string } }): Dict<E> {
  return d;
}

export type Vars = Record<string, string | number>;
export type T<E extends Table> = (key: keyof E & string, vars?: Vars) => string;

export function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function translator<E extends Table>(dict: Dict<E>, lang: Lang): T<E> {
  const table = dict[lang] as Table;
  const fallback = dict.en as Table;
  return (key, vars) => fill(table[key] || fallback[key] || key, vars);
}

export function isLang(x: unknown): x is Lang {
  return x === "bn" || x === "en";
}

/** A value that exists in both languages (used for data such as preset names sent by the API). */
export type Bilingual = { bn: string; en: string };

export function pick(b: Bilingual, lang: Lang): string {
  return b[lang] || b.en;
}
