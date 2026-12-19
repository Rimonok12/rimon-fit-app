/** Floating rest timer above the tab bar. */
import { Minus, Plus, TimerReset, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Text } from "@/ui/text";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { restOverAlert, restTimer, useRest } from "@/device/rest-timer";
import { Appear, IconButton } from "@/ui/kit";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";
import { workout } from "@/i18n/dict/workout";
import { useT } from "@/i18n/use";

function fmt(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function RestTimerBar({ bottom }: { bottom: number }) {
  const t = useT(workout);
  const { c, dark } = useTheme();
  const rest = useRest();
  const [now, setNow] = useState(() => Date.now());
  const alerted = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const fill = useSharedValue(0);

  // tick once a second, on the second boundary of the countdown (light on battery)
  useEffect(() => {
    if (!rest) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      const left = rest.endsAt - n;
      if (left > -1000) t = setTimeout(tick, Math.max(50, (left % 1000) + 20));
    };
    t = setTimeout(tick, 0);
    return () => clearTimeout(t);
  }, [rest]);

  const remaining = rest ? (rest.endsAt - now) / 1000 : 0;
  const over = !!rest && remaining <= 0;
  const pct = rest ? Math.min(1, Math.max(0, 1 - remaining / rest.total)) : 0;

  useEffect(() => {
    fill.set(withTiming(pct * width, { duration: 400, easing: Easing.out(Easing.quad) }));
  }, [pct, width, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: fill.get() }));

  useEffect(() => {
    if (!rest || !over || alerted.current === rest.endsAt) return;
    alerted.current = rest.endsAt;
    restOverAlert();
    const t = setTimeout(() => restTimer.stop(), 12000);
    return () => clearTimeout(t);
  }, [over, rest]);

  if (!rest) return null;
  return (
    <Appear distance={40} duration={380} style={{ position: "absolute", left: 12, right: 12, bottom }}>
      <View
        accessibilityRole="timer"
        accessibilityLabel={over ? t("rest.over") : t("rest.left", { time: fmt(remaining) })}
        testID="rest-timer"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderRadius: RADIUS.pill,
          paddingVertical: 7,
          paddingLeft: 18,
          paddingRight: 7,
          overflow: "hidden",
          backgroundColor: over ? c.primary : c.card,
          borderWidth: 1,
          borderColor: over ? c.primary : c.border,
          boxShadow: dark ? "0px 18px 40px -16px rgba(0,0,0,0.9)" : "0px 2px 6px rgba(20,22,15,0.06), 0px 22px 44px -20px rgba(20,22,15,0.35)",
        }}
      >
        {!over ? <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, backgroundColor: c.primaryTint }, fillStyle]} /> : null}
        <TimerReset size={22} color={over ? c.primaryForeground : c.foreground} strokeWidth={2.3} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: FONT.extrabold, fontSize: 24, letterSpacing: -0.5, color: over ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>{over ? t("rest.go") : fmt(remaining)}</Text>
          <Text numberOfLines={1} style={{ fontFamily: FONT.medium, fontSize: 13, color: over ? c.primaryForeground : c.mutedForeground, marginTop: -2 }}>
            {over ? t("rest.next") : rest.label}
          </Text>
        </View>
        {!over ? (
          <>
            <IconButton icon={Minus} label={t("rest.less")} onPress={() => restTimer.add(-15)} />
            <IconButton icon={Plus} label={t("rest.more")} onPress={() => restTimer.add(15)} />
          </>
        ) : null}
        <IconButton
          icon={X}
          label={over ? t("rest.dismiss") : t("rest.skip")}
          onPress={() => restTimer.stop()}
          style={over ? { backgroundColor: "rgba(0,0,0,0.1)" } : undefined}
          color={over ? c.primaryForeground : undefined}
          testID="rest-skip"
        />
      </View>
    </Appear>
  );
}
