/**
 * Building blocks: text, press-scale pressables, buttons, cards, chips,
 * the sliding segmented control and staggered entrances.
 */
import type { LucideIcon } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { Text } from "@/ui/text";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { haptics } from "@/device/haptics";
import { FONT, RADIUS } from "./theme";
import { useTheme } from "./theme-context";

/* ---------------------------------------------------------------- */
/* Text                                                              */
/* ---------------------------------------------------------------- */

const VARIANTS = {
  display: { fontFamily: FONT.extrabold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: FONT.extrabold, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  h2: { fontFamily: FONT.extrabold, fontSize: 21, lineHeight: 27, letterSpacing: -0.4 },
  h3: { fontFamily: FONT.bold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  body: { fontFamily: FONT.medium, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: FONT.medium, fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: FONT.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FONT.semibold, fontSize: 12.5, lineHeight: 17 },
  label: { fontFamily: FONT.bold, fontSize: 11.5, lineHeight: 15, letterSpacing: 1.1, textTransform: "uppercase" },
  number: { fontFamily: FONT.extrabold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof VARIANTS;
export type Tone = "default" | "muted" | "ink" | "danger" | "warn" | "success" | "onPrimary" | "inverse";

export function Txt({ variant = "body", tone = "default", tabular, style, ...rest }: TextProps & { variant?: TextVariant; tone?: Tone; tabular?: boolean }) {
  const { c } = useTheme();
  const color =
    tone === "muted"
      ? c.mutedForeground
      : tone === "ink"
        ? c.ink
        : tone === "danger"
          ? c.danger
          : tone === "warn"
            ? c.warn
            : tone === "success"
              ? c.success
              : tone === "onPrimary"
                ? c.primaryForeground
                : tone === "inverse"
                  ? c.background
                  : c.foreground;
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[VARIANTS[variant], { color }, tabular && styles.tabular, style]} />;
}

/* ---------------------------------------------------------------- */
/* Press: scale on press, optional haptic                            */
/* ---------------------------------------------------------------- */

const APressable = Animated.createAnimatedComponent(Pressable);

export type PressProps = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: "tick" | "tap" | false };

export function Press({ style, scaleTo = 0.96, haptic = false, onPressIn, onPressOut, onPress, disabled, ...rest }: PressProps) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <APressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        s.set(withTiming(scaleTo, { duration: 110, easing: Easing.out(Easing.quad) }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, { damping: 14, stiffness: 320, mass: 0.6 }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic === "tick") haptics.tick();
        else if (haptic === "tap") haptics.tap();
        onPress?.(e);
      }}
      style={[style, a, disabled ? styles.disabled : null]}
    />
  );
}

/* ---------------------------------------------------------------- */
/* Buttons                                                           */
/* ---------------------------------------------------------------- */

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "inverse";

export function Button({
  label,
  icon: Icon,
  iconRight: IconRight,
  variant = "primary",
  size = "md",
  busy,
  style,
  ...rest
}: Omit<PressProps, "children"> & { label: string; icon?: LucideIcon; iconRight?: LucideIcon; variant?: ButtonVariant; size?: "sm" | "md" | "lg"; busy?: boolean }) {
  const { c } = useTheme();
  const bg = { primary: c.primary, secondary: c.muted, outline: "transparent", ghost: "transparent", danger: c.dangerSoft, inverse: c.foreground }[variant];
  const fg = { primary: c.primaryForeground, secondary: c.foreground, outline: c.foreground, ghost: c.foreground, danger: c.danger, inverse: c.background }[variant];
  const h = size === "lg" ? 56 : size === "sm" ? 40 : 48;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      haptic="tap"
      {...rest}
      style={[
        styles.button,
        { height: h, backgroundColor: bg, paddingHorizontal: size === "sm" ? 14 : 20 },
        variant === "outline" && { borderWidth: 1.5, borderColor: c.input },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : Icon ? <Icon size={size === "sm" ? 16 : 19} color={fg} strokeWidth={2.4} /> : null}
      <Text style={[size === "lg" ? styles.buttonTextLg : styles.buttonText, { color: fg, flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
      {IconRight ? <IconRight size={19} color={fg} strokeWidth={2.4} /> : null}
    </Press>
  );
}

export function IconButton({
  icon: Icon,
  label,
  variant = "muted",
  size = 48,
  iconSize = 20,
  style,
  color,
  ...rest
}: Omit<PressProps, "children"> & { icon: LucideIcon; label: string; variant?: "muted" | "plain" | "primary" | "card" | "inverse"; size?: number; iconSize?: number; color?: string }) {
  const { c } = useTheme();
  const bg = { muted: c.muted, plain: "transparent", primary: c.primary, card: c.card, inverse: c.foreground }[variant];
  const fg = color ?? (variant === "primary" ? c.primaryForeground : variant === "inverse" ? c.background : c.foreground);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={size < 48 ? (48 - size) / 2 : 0}
      haptic="tick"
      {...rest}
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }, style]}
    >
      <Icon size={iconSize} color={fg} strokeWidth={2.3} />
    </Press>
  );
}

/* ---------------------------------------------------------------- */
/* Surfaces                                                          */
/* ---------------------------------------------------------------- */

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { c, dark } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.card, borderColor: dark ? c.border : "rgba(226,226,218,0.7)" },
        !dark && styles.cardShadow,
        padded && { padding: 18 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.border, marginLeft: inset }} />;
}

export function Pill({ children, tone = "muted", icon: Icon, style }: { children: ReactNode; tone?: "muted" | "card" | "primary" | "warn" | "soft" | "inverse" | "danger"; icon?: LucideIcon; style?: StyleProp<ViewStyle> }) {
  const { c, dark } = useTheme();
  const bg = { muted: c.muted, card: c.card, primary: c.primary, warn: c.warnSoft, soft: c.soft, inverse: c.foreground, danger: c.dangerSoft }[tone];
  const fg = { muted: c.mutedForeground, card: c.foreground, primary: c.primaryForeground, warn: c.warn, soft: c.foreground, inverse: c.background, danger: c.danger }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }, tone === "card" && !dark && styles.cardShadow, style]}>
      {Icon ? <Icon size={15} color={tone === "card" ? c.ink : fg} strokeWidth={2.4} /> : null}
      <Text style={[styles.pillText, { color: fg }]} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

/** Choice chip (filters, RPE, plates). */
export function Chip({ label, active, onPress, style, accessibilityLabel }: { label: string; active: boolean; onPress: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const { c } = useTheme();
  return (
    <Press
      haptic="tick"
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? c.foreground : c.muted }, style]}
    >
      <Text style={[styles.chipText, { color: active ? c.background : c.foreground }]}>{label}</Text>
    </Press>
  );
}

/* ---------------------------------------------------------------- */
/* Segmented control with a sliding pill                             */
/* ---------------------------------------------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
}) {
  const { c, dark } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segW = width > 0 ? (width - 8) / options.length : 0;
  const x = useSharedValue(index * segW);
  useEffect(() => {
    x.set(withSpring(index * segW, { damping: 20, stiffness: 260, mass: 0.7 }));
  }, [index, segW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const h = size === "sm" ? 44 : 48;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ height: h, borderRadius: RADIUS.pill, backgroundColor: c.muted, padding: 4, flexDirection: "row" }, style]}
    >
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", top: 4, left: 4, bottom: 4, width: segW, borderRadius: RADIUS.pill, backgroundColor: dark ? c.input : c.card }, !dark && styles.cardShadow, pill]}
        />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (!active) haptics.tick();
              onChange(o.value);
            }}
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ fontFamily: active ? FONT.bold : FONT.semibold, fontSize: size === "sm" ? 13.5 : 14.5, color: active ? c.foreground : c.mutedForeground }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------------------------------------- */
/* Staggered entrance                                                */
/* ---------------------------------------------------------------- */

/**
 * Entrance animation driven by a shared value (not a layout animation), so the
 * content always ends fully visible, even with system animations off.
 */
export function Appear({
  delay = 0,
  from = "below",
  distance = 12,
  duration = 460,
  style,
  children,
}: {
  delay?: number;
  from?: "below" | "zoom" | "fade";
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      p.set(1);
      return;
    }
    p.set(withDelay(delay, withTiming(1, { duration, easing: Easing.bezier(0.22, 1, 0.36, 1) })));
  }, [delay, duration, p, reduced]);
  const a = useAnimatedStyle(() => {
    const v = p.get();
    if (from === "zoom") return { opacity: v, transform: [{ scale: 0.82 + 0.18 * v }] };
    if (from === "fade") return { opacity: v };
    return { opacity: v, transform: [{ translateY: (1 - v) * distance }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Staggered entrance for list items and cards. */
export function Stagger({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Appear delay={Math.min(index, 8) * 55} style={style}>
      {children}
    </Appear>
  );
}

export function SectionTitle({ children, icon: Icon, right }: { children: ReactNode; icon?: LucideIcon; right?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.sectionRow}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 }}>
        {Icon ? <Icon size={17} color={c.foreground} strokeWidth={2.4} /> : null}
        <Txt variant="h3" numberOfLines={1}>
          {children}
        </Txt>
      </View>
      {right}
    </View>
  );
}

export function Stat({ label, value, sub, style }: { label: string; value: string; sub?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: c.soft, borderRadius: RADIUS.xl, padding: 14, gap: 2 }, style]}>
      <Txt variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Txt>
      <Txt variant="number" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      {sub ? (
        <Txt variant="caption" tone="muted" numberOfLines={2}>
          {sub}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ["tabular-nums"] },
  disabled: { opacity: 0.4 },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: RADIUS.pill },
  buttonText: { fontFamily: FONT.bold, fontSize: 15.5, letterSpacing: -0.1 },
  buttonTextLg: { fontFamily: FONT.bold, fontSize: 17, letterSpacing: -0.2 },
  card: { borderRadius: RADIUS.xxl, borderWidth: 1, overflow: "hidden" },
  cardShadow: { boxShadow: "0px 1px 2px rgba(20,22,15,0.04), 0px 8px 22px -14px rgba(20,22,15,0.16)" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 12, minHeight: 34, paddingVertical: 6, alignSelf: "flex-start" },
  pillText: { fontFamily: FONT.semibold, fontSize: 13.5, lineHeight: 18, flexShrink: 1 },
  chip: { height: 40, borderRadius: RADIUS.pill, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  chipText: { fontFamily: FONT.semibold, fontSize: 14 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
});
