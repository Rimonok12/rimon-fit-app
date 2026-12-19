/** PIN pad. The PIN itself lives only on the server (APP_PIN). */
import { ArrowRight, Delete, LockKeyhole, ServerCrash, WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/device/haptics";
import { signIn, useApp } from "@/data/store";
import { AppMark } from "@/ui/graphics";
import { Button, Card, Press, Txt } from "@/ui/kit";
import { ThemeToggle } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

type State =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "wrong"; triesLeft: number }
  | { kind: "locked"; until: number }
  | { kind: "pin_not_set" }
  | { kind: "error"; message: string; offline: boolean };

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

function clock(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function SignIn() {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const expired = useApp((s) => s.authExpired);
  const pending = useApp((s) => s.sync.pending);
  const [pin, setPin] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  const locked = state.kind === "locked" && state.until > now;
  const disabled = state.kind === "busy" || locked || state.kind === "pin_not_set";

  useEffect(() => {
    if (state.kind !== "locked") return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [state.kind]);

  const press = (d: string) => {
    if (disabled || pin.length >= 12) return;
    haptics.tick();
    setPin((p) => p + d);
    if (state.kind === "wrong" || state.kind === "error") setState({ kind: "idle" });
  };

  const submit = async () => {
    if (disabled || pin.length === 0) return;
    setState({ kind: "busy" });
    const r = await signIn(pin);
    if (r.ok) {
      haptics.success();
      return;
    }
    setPin("");
    if (r.reason === "pin_not_set") {
      setState({ kind: "pin_not_set" });
      return;
    }
    haptics.error();
    shake.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 70 }), withTiming(-7, { duration: 60 }), withTiming(5, { duration: 50 }), withTiming(0, { duration: 40 })));
    if (r.reason === "locked") {
      setNow(Date.now());
      setState({ kind: "locked", until: Date.parse(r.until) });
    } else if (r.reason === "wrong_pin") setState({ kind: "wrong", triesLeft: r.triesLeft });
    else if (r.reason === "offline") setState({ kind: "error", message: "No connection. Check your internet and try again.", offline: true });
    else setState({ kind: "error", message: "Could not sign in. Try again.", offline: false });
  };

  if (state.kind === "pin_not_set") {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 22 }}>
        <View style={{ alignItems: "flex-end" }}>
          <ThemeToggle />
        </View>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Animated.View entering={FadeInDown.duration(420)}>
            <Card style={{ padding: 24 }}>
              <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.warnSoft, alignItems: "center", justifyContent: "center" }}>
                <LockKeyhole size={26} color={c.warn} strokeWidth={2.3} />
              </View>
              <Txt variant="title" style={{ marginTop: 18 }} testID="pin-not-set">
                PIN not set yet
              </Txt>
              <Txt tone="muted" style={{ marginTop: 8 }}>
                Your PIN is set on the server, not in this app. Once the owner adds it there (APP_PIN on Vercel) and redeploys, come back here and sign in with it.
              </Txt>
              <Txt variant="small" tone="muted" style={{ marginTop: 10 }}>
                Nothing on this phone needs to change.
              </Txt>
              <Button label="Try again" iconRight={ArrowRight} size="lg" style={{ marginTop: 22 }} onPress={() => setState({ kind: "idle" })} />
            </Card>
          </Animated.View>
        </View>
      </View>
    );
  }

  const message =
    state.kind === "wrong"
      ? state.triesLeft > 0
        ? `Wrong PIN. ${state.triesLeft} ${state.triesLeft === 1 ? "try" : "tries"} left before a pause.`
        : "Wrong PIN."
      : locked && state.kind === "locked"
        ? `Too many tries. Try again at ${clock(state.until)} (in ${Math.max(1, Math.ceil((state.until - now) / 60000))} min).`
        : state.kind === "error"
          ? state.message
          : expired
            ? `You were signed out. Sign in again${pending > 0 ? `; ${pending} saved ${pending === 1 ? "change" : "changes"} will sync after that` : ""}.`
            : "Enter your PIN to open your training log.";
  const alert = state.kind === "wrong" || locked || state.kind === "error";
  const MsgIcon = locked ? LockKeyhole : state.kind === "error" ? (state.offline ? WifiOff : ServerCrash) : null;
  const dots = Math.max(4, pin.length);

  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 }}>
      <View style={{ alignItems: "flex-end" }}>
        <ThemeToggle />
      </View>
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Animated.View entering={ZoomIn.duration(420)}>
          <AppMark size={76} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(80).duration(420)} style={{ alignItems: "center" }}>
          <Txt variant="display" style={{ marginTop: 18 }} accessibilityRole="header">
            Rimon Fit
          </Txt>
        </Animated.View>
        <Animated.View style={[{ flexDirection: "row", gap: 12, marginTop: 22, height: 18, alignItems: "center" }, shakeStyle]} accessible accessibilityLabel={`${pin.length} digits entered`}>
          {Array.from({ length: dots }, (_, i) => (
            <View
              key={i}
              style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < pin.length ? c.foreground : "transparent", borderWidth: 2, borderColor: i < pin.length ? c.foreground : c.input }}
            />
          ))}
        </Animated.View>
        <View style={{ minHeight: 48, marginTop: 14, paddingHorizontal: 8, flexDirection: "row", alignItems: "flex-start", gap: 6 }} accessibilityLiveRegion="polite">
          {MsgIcon ? <MsgIcon size={16} color={c.danger} strokeWidth={2.4} style={{ marginTop: 2 }} /> : null}
          <Animated.Text
            key={message}
            entering={FadeIn.duration(220)}
            testID="sign-in-message"
            style={{ fontFamily: alert ? FONT.semibold : FONT.medium, fontSize: 14.5, lineHeight: 20, color: alert ? c.danger : c.mutedForeground, textAlign: "center", flexShrink: 1 }}
          >
            {message}
          </Animated.Text>
        </View>
      </View>

      <View accessibilityLabel="Keypad" style={{ gap: 12 }}>
        {[0, 1, 2].map((row) => (
          <View key={row} style={{ flexDirection: "row", gap: 12 }}>
            {KEYS.slice(row * 3, row * 3 + 3).map((k) => (
              <Key key={k} label={k} onPress={() => press(k)} disabled={disabled} />
            ))}
          </View>
        ))}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Press
            onPress={() => {
              haptics.tick();
              setPin((p) => p.slice(0, -1));
            }}
            disabled={disabled || pin.length === 0}
            accessibilityRole="button"
            accessibilityLabel="Delete last digit"
            style={{ flex: 1, height: 70, borderRadius: RADIUS.xxl, alignItems: "center", justifyContent: "center" }}
          >
            <Delete size={27} color={c.mutedForeground} strokeWidth={2.1} />
          </Press>
          <Key label="0" onPress={() => press("0")} disabled={disabled} />
          <Press
            onPress={() => void submit()}
            disabled={disabled || pin.length === 0}
            accessibilityRole="button"
            accessibilityLabel="Unlock"
            testID="unlock"
            style={{ flex: 1, height: 70, borderRadius: RADIUS.xxl, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", boxShadow: dark ? undefined : "0px 10px 24px -14px rgba(75,106,6,0.7)" }}
          >
            <ArrowRight size={28} color={c.primaryForeground} strokeWidth={2.6} />
          </Press>
        </View>
      </View>
    </View>
  );
}

function Key({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  const { c, dark } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.93}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`key-${label}`}
      style={{
        flex: 1,
        height: 70,
        borderRadius: RADIUS.xxl,
        backgroundColor: c.card,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: dark ? 1 : 0,
        borderColor: c.border,
        boxShadow: dark ? undefined : "0px 1px 2px rgba(20,22,15,0.05), 0px 8px 20px -14px rgba(20,22,15,0.18)",
      }}
    >
      <Text style={{ fontFamily: FONT.semibold, fontSize: 27, color: c.foreground, fontVariant: ["tabular-nums"] }}>{label}</Text>
    </Press>
  );
}
