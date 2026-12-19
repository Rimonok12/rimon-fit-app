/**
 * Language hooks. The language lives in the app store (saved on the phone,
 * synced with the account through PATCH /api/v1/me); screens translate with
 * the same typed dictionaries as the web app.
 */
import { useMemo } from "react";
import { setLang, useApp } from "@/data/store";
import { translator, type Dict, type Lang, type T, type Table } from "./core";

export function useLang(): { lang: Lang; setLang: (lang: Lang) => void } {
  const lang = useApp((s) => s.lang);
  return { lang, setLang };
}

/** A translator for one dictionary in the current language. */
export function useT<E extends Table>(dict: Dict<E>): T<E> {
  const lang = useApp((s) => s.lang);
  return useMemo(() => translator(dict, lang), [dict, lang]);
}
