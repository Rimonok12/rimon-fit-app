/**
 * Sign-in: mobile number, then the 6-digit code from the SMS. No PIN or
 * password; the server texts the code (only to numbers that have access)
 * and returns a session token, kept in secure storage.
 */
import { ArrowLeft, ArrowRight, CircleCheck, LockKeyhole, MessageSquareOff, PhoneOff, ServerCrash, WifiOff, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, ScrollView, TextInput, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { Text } from "@/ui/text";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { kvGetSync, kvSetSync } from "@/data/db";
import { requestCode, useApp, verifyCode } from "@/data/store";
import { haptics } from "@/device/haptics";
import { BRAND } from "@/config/brand";
import { auth } from "@/i18n/dict/auth";
import { common } from "@/i18n/dict/common";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { badNumber, clock, formatWait, noteFor, type SignInNote } from "@/logic/sign-in";
import { cleanPhoneInput, formatPhone, normalizePhone } from "@/shared/phone";
import { AppMark } from "@/ui/graphics";
import { Appear, Button, Press, Txt } from "@/ui/kit";
import { LangToggle, ThemeToggle } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const DIGITS = 6;
const LAST_PHONE = "last_phone";

type Step = "phone" | "code";

const ICONS: Record<NonNullable<SignInNote["kind"]>, LucideIcon> = {
  phone: PhoneOff,
  lock: LockKeyhole,
  sms: MessageSquareOff,
  offline: WifiOff,
  alert: ServerCrash,
  done: CircleCheck,
};

/** The number used last time (not a secret), shown as 01XXXXXXXXX. */
function readLastPhone(): string {
  try {
    const p = kvGetSync<string>(LAST_PHONE);
    return typeof p === "string" && p.startsWith("88") ? p.slice(2) : "";
  } catch {
    return "";
  }
}

/** The next step slides in from the side it comes from. */
function Slide({ from, children }: { from: "right" | "left" | null; children: ReactNode }) {
  const reduced = useReducedMotion();
  const animate = from !== null && !reduced;
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) p.set(withTiming(1, { duration: 420, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [animate, p]);
  const dx = from === "left" ? -36 : 36;
  const a = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateX: (1 - p.get()) * dx }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

export default function SignIn() {
  const { c, dark } = useTheme();
  const t = useT(auth);
  const tn = useT(native);
  const tc = useT(common);
  const { lang } = useLang();
  const insets = useSafeAreaInsets();
  const expired = useApp((s) => s.authExpired);
  const pending = useApp((s) => s.sync.pending);

  const [step, setStep] = useState<Step>("phone");
  const [from, setFrom] = useState<"right" | "left" | null>(null);
  const [typed, setTyped] = useState(readLastPhone);
  const [phone, setPhone] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [note, setNote] = useState<SignInNote | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const [focused, setFocused] = useState<"phone" | "code" | null>(null);
  const phoneRef = useRef<TextInputInstance>(null);
  const codeRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [keyboard, setKeyboard] = useState(0);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  const waitSec = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (!resendAt) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= resendAt) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [resendAt]);

  // Edge-to-edge Android does not resize the window for the keyboard: make room
  // under the form and scroll it up, so the button and resend link stay visible.
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (keyboard === 0) return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(t);
  }, [keyboard, step]);

  useEffect(() => {
    if (step !== "code") return;
    const t = setTimeout(() => codeRef.current?.focus(), 260);
    return () => clearTimeout(t);
  }, [step]);

  const fail = useCallback(
    (n: SignInNote) => {
      setNote(n);
      haptics.error();
      shake.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 70 }), withTiming(-7, { duration: 60 }), withTiming(5, { duration: 50 }), withTiming(0, { duration: 40 })));
    },
    [shake],
  );

  const startTimer = (sec: number) => {
    const n = Date.now();
    setNow(n);
    setResendAt(n + sec * 1000);
  };

  const go = (next: Step) => {
    setFrom(next === "code" ? "right" : "left");
    setStep(next);
  };

  const send = async (target: string, resend: boolean) => {
    setBusy("send");
    setNote(null);
    const r = await requestCode(target);
    setBusy(null);
    if (r.ok) {
      haptics.tap();
      try {
        kvSetSync(LAST_PHONE, target);
      } catch {}
      setPhone(target);
      setCode("");
      startTimer(r.resendIn);
      if (resend) setNote({ tone: "ok", text: t("newCodeSent"), kind: "done" });
      else go("code");
      return;
    }
    if (r.reason === "cooldown") {
      // a code went to this number less than a minute ago and still works
      setPhone(target);
      startTimer(r.retryAfter);
      setNote(noteFor(r, t));
      if (!resend) go("code");
      return;
    }
    if (resend && (r.reason === "rate_limited" || r.reason === "locked")) startTimer(r.retryAfter);
    fail(noteFor(r, t));
  };

  const check = async (value: string) => {
    if (!phone || value.length !== DIGITS || busy) return;
    setBusy("verify");
    setNote(null);
    const r = await verifyCode(phone, value);
    if (r.ok) {
      haptics.success();
      return;
    }
    setBusy(null);
    setCode("");
    fail(noteFor(r, t));
    setTimeout(() => codeRef.current?.focus(), 80);
  };

  const submitPhone = () => {
    const p = normalizePhone(typed);
    if (!p) return fail(badNumber(t));
    void send(p, false);
  };

  const onCode = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, DIGITS);
    setCode(digits);
    if (note?.tone === "danger") setNote(null);
    if (digits.length === DIGITS) void check(digits);
  };

  const shown: SignInNote | null =
    note ??
    (step === "phone" && expired
      ? { tone: "info", text: pending > 0 ? tn("signIn.signedOutPending", { n: pending }) : tn("signIn.signedOut"), kind: null }
      : null);
  const toneColor = shown?.tone === "danger" ? c.danger : shown?.tone === "warn" ? c.warn : shown?.tone === "ok" ? c.ink : c.mutedForeground;
  const NoteIcon = shown?.kind ? ICONS[shown.kind] : null;
  const noteView = (
    <View style={{ minHeight: 52, paddingTop: 10, paddingBottom: 10, flexDirection: "row", justifyContent: "center", alignItems: "flex-start", gap: 6 }} accessibilityLiveRegion="polite">
      {NoteIcon ? <NoteIcon size={16} color={toneColor} strokeWidth={2.4} style={{ marginTop: 2 }} /> : null}
      <Text
        testID="sign-in-message"
        style={{ fontFamily: shown && shown.tone !== "info" ? FONT.semibold : FONT.medium, fontSize: 14.5, lineHeight: 20, color: toneColor, textAlign: "center", flexShrink: 1 }}
      >
        {shown?.text ?? ""}
      </Text>
    </View>
  );

  const ring = (color: string) => ({ borderColor: color, boxShadow: `0px 0px 0px 3px ${color}40` });
  const errored = note?.tone === "danger";
  const cardShadow = dark ? null : { boxShadow: "0px 1px 2px rgba(20,22,15,0.04), 0px 6px 20px -12px rgba(20,22,15,0.16)" };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (keyboard > 0) scrollRef.current?.scrollToEnd({ animated: true });
        }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 12, paddingBottom: keyboard > 0 ? keyboard + 20 : insets.bottom + 20, paddingHorizontal: 24 }}
      >
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <LangToggle />
          <ThemeToggle />
        </View>
        <View style={{ alignItems: "center", marginTop: 22 }}>
          <Appear from="zoom" duration={420}>
            {/* a smaller header on the code step leaves room for the keyboard */}
            <AppMark size={step === "code" ? 54 : 68} />
          </Appear>
          <Appear delay={70} duration={420} style={{ alignItems: "center" }}>
            <Txt variant={step === "code" ? "title" : "display"} style={{ marginTop: step === "code" ? 12 : 18 }} accessibilityRole="header" testID="brand-name">
              {BRAND.name}
            </Txt>
            {step === "phone" ? (
              <>
                <Txt variant="smallStrong" tone="ink" style={{ marginTop: 2, textAlign: "center" }}>
                  {BRAND.tagline[lang]}
                </Txt>
                <Txt tone="muted" style={{ marginTop: 6, textAlign: "center" }}>
                  {t("subtitle")}
                </Txt>
              </>
            ) : null}
          </Appear>
        </View>

        {step === "phone" ? (
          <Slide key="phone" from={from === "left" ? "left" : null}>
            <Appear delay={from ? 0 : 140} duration={from ? 1 : 420} style={{ marginTop: 32 }}>
              <Txt variant="smallStrong" style={{ marginBottom: 8 }} nativeID="phone-label">
                {t("mobileNumber")}
              </Txt>
              <Animated.View style={shakeStyle}>
                <Press
                  onPress={() => phoneRef.current?.focus()}
                  accessible={false}
                  scaleTo={1}
                  style={[
                    {
                      height: 66,
                      borderRadius: RADIUS.xl,
                      borderWidth: 1.5,
                      borderColor: c.input,
                      backgroundColor: c.card,
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 9,
                      gap: 6,
                    },
                    cardShadow,
                    errored ? { borderColor: c.danger } : focused === "phone" ? ring(c.ring) : null,
                  ]}
                >
                  <View style={{ height: 46, paddingHorizontal: 13, borderRadius: 14, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }} importantForAccessibility="no-hide-descendants">
                    <Text style={{ fontFamily: FONT.bold, fontSize: 16.5, color: c.foreground, fontVariant: ["tabular-nums"] }}>+88</Text>
                  </View>
                  <TextInput
                    ref={phoneRef}
                    testID="phone-input"
                    accessibilityLabel={t("mobileNumber")}
                    accessibilityHint={tn("signIn.countryHint")}
                    value={typed}
                    onChangeText={(v) => {
                      setTyped(cleanPhoneInput(v));
                      if (note) setNote(null);
                    }}
                    onFocus={() => setFocused("phone")}
                    onBlur={() => setFocused(null)}
                    onSubmitEditing={submitPhone}
                    editable={busy === null}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    importantForAutofill="yes"
                    returnKeyType="go"
                    maxLength={14}
                    placeholder="01XXXXXXXXX"
                    placeholderTextColor={c.mutedForeground}
                    selectionColor={c.ink}
                    cursorColor={c.ink}
                    style={{ flex: 1, height: "100%", paddingHorizontal: 6, fontFamily: FONT.semibold, fontSize: 21, letterSpacing: 0.6, color: c.foreground, fontVariant: ["tabular-nums"] }}
                  />
                </Press>
              </Animated.View>
              {noteView}
              <Button
                label={busy === "send" ? t("sendingCode") : tc("act.continue")}
                iconRight={busy === "send" ? undefined : ArrowRight}
                busy={busy === "send"}
                disabled={busy !== null}
                size="lg"
                onPress={submitPhone}
                testID="phone-continue"
              />
              <Txt variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 16, fontFamily: FONT.medium }}>
                {t("phoneHint")}
              </Txt>
            </Appear>
          </Slide>
        ) : (
          <Slide key="code" from="right">
            <View style={{ marginTop: 20, alignItems: "center" }}>
              <Txt variant="h2" accessibilityRole="header" testID="code-step">
                {t("enterCode")}
              </Txt>
              <Txt tone="muted" style={{ marginTop: 4, textAlign: "center" }}>
                {t("sentTo", { phone: phone ? formatPhone(phone) : "" })}
              </Txt>
              <Press
                haptic="tick"
                accessibilityRole="button"
                accessibilityLabel={t("changeNumber")}
                testID="change-number"
                onPress={() => {
                  setNote(null);
                  setCode("");
                  go("phone");
                }}
                style={{ marginTop: 12, height: 44, paddingHorizontal: 16, borderRadius: RADIUS.pill, backgroundColor: c.muted, flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <ArrowLeft size={16} color={c.foreground} strokeWidth={2.4} />
                <Text style={{ fontFamily: FONT.semibold, fontSize: 14.5, color: c.foreground }}>{t("changeNumber")}</Text>
              </Press>
            </View>

            <Animated.View style={[{ marginTop: 24 }, shakeStyle]}>
              <View style={{ flexDirection: "row", gap: 8 }} importantForAccessibility="no-hide-descendants">
                {Array.from({ length: DIGITS }, (_, i) => {
                  const ch = code[i];
                  const active = focused === "code" && busy !== "verify" && i === Math.min(code.length, DIGITS - 1) && code.length < DIGITS;
                  return (
                    <View
                      key={i}
                      style={[
                        {
                          flex: 1,
                          height: 62,
                          borderRadius: 15,
                          borderWidth: 1.5,
                          borderColor: ch ? (dark ? "rgba(240,242,234,0.32)" : "rgba(20,22,15,0.28)") : c.input,
                          backgroundColor: c.card,
                          alignItems: "center",
                          justifyContent: "center",
                        },
                        cardShadow,
                        errored ? (active ? ring(c.danger) : { borderColor: dark ? "rgba(255,123,114,0.55)" : "rgba(196,52,47,0.5)" }) : active ? ring(c.ring) : null,
                      ]}
                    >
                      {ch ? (
                        <Appear key={`${i}${ch}`} from="zoom" duration={200}>
                          <Text style={{ fontFamily: FONT.bold, fontSize: 26, color: c.foreground, fontVariant: ["tabular-nums"] }}>{ch}</Text>
                        </Appear>
                      ) : active ? (
                        <View style={{ width: 2, height: 26, borderRadius: 1, backgroundColor: c.foreground }} />
                      ) : null}
                    </View>
                  );
                })}
              </View>
              {/* one real field over the six boxes: keyboard, paste and SMS autofill all land here */}
              <TextInput
                ref={codeRef}
                testID="otp-input"
                accessibilityLabel={t("codeLabel")}
                value={code}
                onChangeText={onCode}
                onFocus={() => setFocused("code")}
                onBlur={() => setFocused(null)}
                editable={busy !== "verify"}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                importantForAutofill="yes"
                maxLength={DIGITS}
                caretHidden
                autoCorrect={false}
                spellCheck={false}
                underlineColorAndroid="transparent"
                selectionColor="transparent"
                // nearly invisible, not invisible: it still takes taps, paste and SMS autofill.
                // Its own text is painted in the box colour (Android ignores a transparent text colour).
                style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, color: c.card, backgroundColor: "transparent", fontSize: 1, opacity: 0.02 }}
              />
            </Animated.View>

            {noteView}

            <Button
              label={busy === "verify" ? t("checking") : tc("act.signIn")}
              busy={busy === "verify"}
              disabled={busy !== null || code.length !== DIGITS}
              variant={code.length === DIGITS || busy === "verify" ? "primary" : "secondary"}
              size="lg"
              onPress={() => void check(code)}
              testID="verify-code"
            />

            <View style={{ marginTop: 10, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 2 }}>
              <Txt variant="small" tone="muted">
                {t("didntGet")}
              </Txt>
              <Press
                accessibilityRole="button"
                accessibilityState={{ disabled: waitSec > 0 || busy !== null }}
                testID="resend-code"
                onPress={() => {
                  // not `disabled`: that would fade the countdown below a readable contrast
                  if (waitSec > 0 || busy !== null || !phone) return;
                  haptics.tick();
                  void send(phone, true);
                }}
                style={{ height: 44, paddingHorizontal: 10, justifyContent: "center" }}
              >
                <Text style={{ fontFamily: waitSec > 0 ? FONT.semibold : FONT.bold, fontSize: 14.5, color: waitSec > 0 ? c.mutedForeground : c.ink, fontVariant: ["tabular-nums"] }}>
                  {waitSec > 0 ? t("resendIn", { time: waitSec <= 90 ? clock(waitSec) : formatWait(waitSec, t) }) : busy === "send" ? t("sending") : t("resend")}
                </Text>
              </Press>
            </View>
          </Slide>
        )}
      </ScrollView>
      {/* keeps scrolled content from running under the status bar icons (same as the other screens) */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.background, opacity: 0.94 }} />
    </View>
  );
}
