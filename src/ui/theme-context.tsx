/**
 * Light and dark follow the phone's setting (light when unknown). A sun/moon
 * toggle overrides it; the choice is saved on the device.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { kvGetSync, kvSetSync } from "@/data/db";
import { DARK, LIGHT, type Palette } from "./theme";

export type ThemePref = "system" | "light" | "dark";

interface ThemeValue {
  c: Palette;
  dark: boolean;
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
  toggle: () => void;
}

const Ctx = createContext<ThemeValue | null>(null);

function readPref(): ThemePref {
  const v = kvGetSync<ThemePref>("theme");
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>(readPref);
  const dark = pref === "dark" || (pref === "system" && system === "dark");
  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    try {
      kvSetSync("theme", p);
    } catch {}
  }, []);
  const toggle = useCallback(() => setPref(dark ? "light" : "dark"), [dark, setPref]);
  const value = useMemo(() => ({ c: dark ? DARK : LIGHT, dark, pref, setPref, toggle }), [dark, pref, setPref, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheme outside ThemeProvider");
  return v;
}
