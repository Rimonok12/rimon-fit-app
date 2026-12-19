/**
 * Design tokens, the same values as the web app (rimon-fit/src/app/globals.css).
 * One accent colour: volt lime, with a deep olive for text on light.
 */
export interface Palette {
  background: string;
  foreground: string;
  card: string;
  muted: string;
  mutedForeground: string;
  soft: string;
  border: string;
  input: string;
  ring: string;
  primary: string;
  primaryForeground: string;
  ink: string;
  danger: string;
  dangerSoft: string;
  success: string;
  warn: string;
  warnSoft: string;
  chart1: string;
  chart2: string;
  chart3: string;
  /** translucent primary for completed set rows */
  primaryTint: string;
  backdrop: string;
  shadow: string;
}

export const LIGHT: Palette = {
  background: "#f4f4ef",
  foreground: "#14160f",
  card: "#ffffff",
  muted: "#ebebe4",
  mutedForeground: "#5c6055",
  soft: "#f0f0ea",
  border: "#e2e2da",
  input: "#d6d6cc",
  ring: "#6b8f12",
  primary: "#c5ec4a",
  primaryForeground: "#12150b",
  ink: "#4b6a06",
  danger: "#c4342f",
  dangerSoft: "#fbe5e3",
  success: "#3f6a06",
  warn: "#8a5a00",
  warnSoft: "#fbf0d6",
  chart1: "#4b6a06",
  chart2: "#9aa08f",
  chart3: "#c5ec4a",
  primaryTint: "rgba(197, 236, 74, 0.28)",
  backdrop: "rgba(20, 22, 15, 0.42)",
  shadow: "#14160f",
};

export const DARK: Palette = {
  background: "#0e0f0c",
  foreground: "#f0f2ea",
  card: "#171914",
  muted: "#21241d",
  mutedForeground: "#9fa597",
  soft: "#1b1d18",
  border: "#2a2e26",
  input: "#383d33",
  ring: "#c5ec4a",
  primary: "#c5ec4a",
  primaryForeground: "#12150b",
  ink: "#c5ec4a",
  danger: "#ff7b72",
  dangerSoft: "#3a1917",
  success: "#b5e04a",
  warn: "#f3c25b",
  warnSoft: "#33290f",
  chart1: "#86ad24",
  chart2: "#6b7264",
  chart3: "#c5ec4a",
  primaryTint: "rgba(197, 236, 74, 0.16)",
  backdrop: "rgba(0, 0, 0, 0.6)",
  shadow: "#000000",
};

/** Manrope weights embedded at build time (see app.config.ts). */
export const FONT = {
  regular: "Manrope_400Regular",
  medium: "Manrope_500Medium",
  semibold: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
  extrabold: "Manrope_800ExtraBold",
} as const;

/** Anek Bangla for Bangla letters, one weight per Manrope weight (embedded at build time). */
export const BANGLA_FONT: Record<string, string> = {
  [FONT.regular]: "AnekBangla_500Medium",
  [FONT.medium]: "AnekBangla_500Medium",
  [FONT.semibold]: "AnekBangla_600SemiBold",
  [FONT.bold]: "AnekBangla_700Bold",
  [FONT.extrabold]: "AnekBangla_800ExtraBold",
};

export const RADIUS = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, pill: 999 } as const;

export const SPACE = { page: 20, gap: 12, card: 16 } as const;

/** Soft ease-out used across the app (same curve as the web: cubic-bezier(0.22, 1, 0.36, 1)). */
export const EASE = [0.22, 1, 0.36, 1] as const;
