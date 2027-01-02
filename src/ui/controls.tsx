/**
 * Input controls: the big one-hand stepper, text fields, a switch row and the
 * bottom sheet.
 */
import { Minus, Plus, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Text } from "@/ui/text";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { haptics } from "@/device/haptics";
import { common } from "@/i18n/dict/common";
import { useT } from "@/i18n/use";
import { IconButton, Press, Txt } from "./kit";
import { FONT, RADIUS } from "./theme";
import { useTheme } from "./theme-context";

function fmt(v: number, decimals: number) {
  if (!Number.isFinite(v)) return "";
  return String(Math.round(v * 10 ** decimals) / 10 ** decimals);
}

/**
 * - [value] + . The value is typeable; holding a button repeats the step.
 * Every step gives a haptic tick.
 */
export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  max = 9999,
  decimals = 2,
  label,
  suffix,
  size = "md",
  style,
  testID,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  decimals?: number;
  label: string;
  suffix?: string;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { c } = useTheme();
  const t = useT(common);
  const [text, setText] = useState(fmt(value, decimals));
  const focused = useRef(false);
  const latest = useRef(value);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRepeat = useCallback(() => {
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
  }, []);

  useEffect(() => {
    latest.current = value;
    if (!focused.current) setText(fmt(value, decimals));
  }, [value, decimals]);
  useEffect(() => stopRepeat, [stopRepeat]);

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  const bump = (dir: 1 | -1) => {
    const next = clamp(latest.current + dir * step);
    if (next === latest.current) return;
    haptics.tick();
    latest.current = next;
    onChange(next);
  };
  const startRepeat = (dir: 1 | -1) => {
    stopRepeat();
    repeat.current = setInterval(() => bump(dir), 90);
  };

  const btnW = size === "md" ? 48 : 30;
  const btnH = size === "md" ? 48 : 40;
  const button = (dir: 1 | -1) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t(dir < 0 ? "step.less" : "step.more", { label })}
      testID={testID ? `${testID}-${dir < 0 ? "minus" : "plus"}` : undefined}
      onPress={() => bump(dir)}
      onLongPress={() => startRepeat(dir)}
      onPressOut={stopRepeat}
      delayLongPress={350}
      hitSlop={size === "sm" ? { top: 6, bottom: 6, left: 3, right: 3 } : undefined}
      scaleTo={0.9}
      style={{ width: btnW, height: btnH, borderRadius: size === "md" ? 16 : 11, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}
    >
      {dir < 0 ? <Minus size={size === "md" ? 18 : 15} color={c.foreground} strokeWidth={2.6} /> : <Plus size={size === "md" ? 18 : 15} color={c.foreground} strokeWidth={2.6} />}
    </Press>
  );

  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: size === "md" ? 6 : 1 }, style]}>
      {button(-1)}
      <View style={{ flex: 1, minWidth: size === "md" ? 44 : 34, alignItems: "center" }}>
        <TextInput
          accessibilityLabel={label}
          testID={testID}
          value={text}
          keyboardType={decimals === 0 ? "number-pad" : "decimal-pad"}
          selectTextOnFocus
          returnKeyType="done"
          onFocus={() => {
            focused.current = true;
          }}
          onBlur={() => {
            focused.current = false;
            const v = parseFloat(text.replace(",", "."));
            if (Number.isFinite(v)) {
              const next = clamp(v);
              latest.current = next;
              onChange(next);
              setText(fmt(next, decimals));
            } else {
              setText(fmt(value, decimals));
            }
          }}
          onChangeText={(raw) => {
            setText(raw);
            const cleaned = raw.replace(",", ".").trim();
            if (!cleaned || cleaned === "-" || cleaned.endsWith(".")) return;
            const v = parseFloat(cleaned);
            if (Number.isFinite(v) && v >= min && v <= max) {
              const next = decimals === 0 ? Math.round(v) : Math.round(v * 100) / 100;
              latest.current = next;
              onChange(next);
            }
          }}
          style={{
            width: "100%",
            minWidth: size === "md" ? 44 : 34,
            textAlign: "center",
            fontFamily: FONT.extrabold,
            fontSize: size === "md" ? 24 : 16,
            letterSpacing: -0.3,
            color: c.foreground,
            paddingVertical: 0,
            paddingHorizontal: 1,
            height: size === "md" ? 40 : 30,
            fontVariant: ["tabular-nums"],
          }}
        />
        {suffix ? (
          <Text numberOfLines={1} style={{ fontFamily: FONT.semibold, fontSize: 11, color: c.mutedForeground, marginTop: -1 }}>
            {suffix}
          </Text>
        ) : null}
      </View>
      {button(1)}
    </View>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="smallStrong">{label}</Txt>
      {children}
      {hint ? (
        <Txt variant="caption" tone="muted">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

export function Input({ style, multiline, ...rest }: TextInputProps) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      placeholderTextColor={c.mutedForeground}
      multiline={multiline}
      {...rest}
      onFocus={(e) => {
        setFocus(true);
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocus(false);
        rest.onBlur?.(e);
      }}
      style={[
        {
          minHeight: multiline ? 96 : 52,
          borderRadius: RADIUS.lg,
          borderWidth: 1.5,
          borderColor: focus ? c.ring : c.input,
          backgroundColor: c.card,
          paddingHorizontal: 16,
          paddingVertical: multiline ? 12 : 0,
          fontFamily: FONT.medium,
          fontSize: 16,
          color: c.foreground,
          textAlignVertical: multiline ? "top" : "center",
        },
        style,
      ]}
    />
  );
}

export function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.set(withSpring(value ? 1 : 0, { damping: 18, stiffness: 300 }));
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * 20 }] }));
  return (
    <Press
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      haptic="tap"
      scaleTo={0.98}
      onPress={() => onChange(!value)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 }}
    >
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{label}</Txt>
        {hint ? (
          <Txt variant="small" tone="muted">
            {hint}
          </Txt>
        ) : null}
      </View>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? c.primary : c.input }}>
        <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: value ? c.primaryForeground : c.card }, knob]} />
      </View>
    </Press>
  );
}

/**
 * Bottom sheet: slides up over a dimmed backdrop. Closes with the X, a tap on
 * the backdrop or the Android back gesture.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  scroll = true,
  testID,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  scroll?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const t = useT(common);
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  const y = useSharedValue(800);
  const fade = useSharedValue(0);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      y.set(800);
      y.set(withTiming(0, { duration: 380, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
      fade.set(withTiming(1, { duration: 260 }));
    } else if (mounted) {
      fade.set(withTiming(0, { duration: 200 }));
      y.set(withTiming(900, { duration: 240, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) scheduleOnRN(setMounted, false);
      }));
    }
  }, [open, mounted, y, fade]);

  useEffect(() => {
    if (!mounted) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [mounted, onClose]);

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const backdrop = useAnimatedStyle(() => ({ opacity: fade.get() }));

  if (!mounted) return null;
  const body = (
    <View style={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>{children}</View>
  );
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, backdrop]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("act.close")} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          testID={testID}
          style={[{ backgroundColor: c.card, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: "90%", paddingTop: 10 }, panel]}
        >
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: c.input, marginBottom: 6 }} />
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 }}>
            <View style={{ flex: 1, paddingTop: 6 }}>
              <Txt variant="h2" accessibilityRole="header">
                {title}
              </Txt>
              {description ? (
                <Txt variant="small" tone="muted" style={{ marginTop: 3 }}>
                  {description}
                </Txt>
              ) : null}
            </View>
            <IconButton icon={X} label={t("act.close")} onPress={onClose} size={48} iconSize={19} testID="sheet-close" />
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
              {body}
            </ScrollView>
          ) : (
            body
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
