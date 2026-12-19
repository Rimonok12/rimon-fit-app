/**
 * Text with Bangla letters in Anek Bangla and everything else in Manrope,
 * the same pairing as the web app (font-family: Manrope, Anek Bangla). React
 * Native has no font fallback list, so Bangla runs become nested spans in the
 * matching Anek weight. Digits, Latin names and units stay in Manrope.
 */
import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text as RNText, type TextProps } from "react-native";
import { BANGLA_FONT, FONT } from "./theme";

const HAS_BANGLA = /[ঀ-৿]/;
// a run of Bangla words (with the spaces, joiners and dandas between them)
const BANGLA_RUN = /([ঀ-৿‌‍।॥]+(?:[\s।॥]+[ঀ-৿‌‍।॥]+)*)/;

/** Bangla is never tracked (negative letter-spacing breaks conjuncts and throws off text measuring). */
const BN_STYLE: Record<string, { fontFamily: string; letterSpacing: number }> = {};

export function hasBangla(s: string): boolean {
  return HAS_BANGLA.test(s);
}

export function banglaFamily(latinFamily: string | undefined): string {
  return BANGLA_FONT[latinFamily ?? FONT.medium] ?? BANGLA_FONT[FONT.medium] ?? "AnekBangla_500Medium";
}

function split(text: string, family: string, keyBase: string): ReactNode {
  if (!HAS_BANGLA.test(text)) return text;
  const parts = text.split(BANGLA_RUN);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <RNText key={`${keyBase}-${i}`} style={BN_STYLE[family] ?? (BN_STYLE[family] = { fontFamily: family, letterSpacing: 0 })}>
        {part}
      </RNText>
    ) : (
      part
    ),
  );
}

/** Wraps Bangla runs of string children; elements are left as they are. */
export function withBangla(children: ReactNode, latinFamily: string | undefined): ReactNode {
  const family = banglaFamily(latinFamily);
  if (typeof children === "string") return split(children, family, "b");
  if (!Array.isArray(children)) return children;
  return Children.map(children, (child, i) => {
    if (typeof child === "string") return split(child, family, `b${i}`);
    if (isValidElement(child)) return child;
    return child;
  });
}

/** Drop-in replacement for React Native's Text. */
export function Text({ style, children, ...rest }: TextProps) {
  const family = StyleSheet.flatten(style)?.fontFamily;
  return (
    <RNText style={style} {...rest}>
      {withBangla(children, family)}
    </RNText>
  );
}
