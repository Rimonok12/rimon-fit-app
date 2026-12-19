/**
 * Form cues in the reader's language. Built-in exercises have Bangla cues;
 * custom exercises keep what their owner typed.
 */
import { CUES_BN } from "@/shared/library-cues-bn";
import type { Lang } from "./core";

export function cuesFor(ex: { id: string; cues: string[]; custom?: boolean }, lang: Lang): string[] {
  if (lang !== "bn" || ex.custom) return ex.cues;
  const bn = CUES_BN[ex.id];
  return bn && bn.length === ex.cues.length ? bn : ex.cues;
}

/** The same list with cues swapped to the reader's language (for server pages). */
export function localizeCues<T extends { id: string; cues: string[]; custom?: boolean }>(list: T[], lang: Lang): T[] {
  if (lang !== "bn") return list;
  return list.map((ex) => ({ ...ex, cues: cuesFor(ex, lang) }));
}
