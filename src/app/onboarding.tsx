/**
 * Onboarding for new members (same steps and words as the web /welcome): one
 * question per screen with a progress bar, then POST /api/v1/onboarding and a
 * summary with calories, protein, the split and the first workout. The owner
 * and onboarded accounts never see it.
 */
import { ArrowLeft, ArrowRight, Check, Dumbbell, Flame, Home, Target, TrendingUp, Trophy, type LucideIcon } from "lucide-react-native";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Keyboard, ScrollView, TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BRAND } from "@/config/brand";
import { haptics } from "@/device/haptics";
import { finishOnboarding, submitOnboarding, useApp, type OnboardingSummary } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { onboarding as onboardingDict } from "@/i18n/dict/onboarding";
import { dayTypeLabel, weekdayByIndex } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import type { Goal } from "@/shared/calories";
import { EXERCISES } from "@/shared/library";
import { PRESET_ORDER, recommendPreset, suggestedRestDays, trainingDaysPerWeek, type Experience, type PresetId, type TrainingPlace } from "@/shared/split";
import { cmToFtIn, ftInToCm, kgTo, toKg, type UnitSystem } from "@/shared/units";
import { Stepper } from "@/ui/controls";
import { AppMark } from "@/ui/graphics";
import { Appear, Button, Card, Press, Segmented, Stagger, Txt } from "@/ui/kit";
import { LangToggle, ThemeToggle } from "@/ui/screen";
import { Text } from "@/ui/text";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const STEPS = ["name", "sex", "birth", "height", "weight", "goal", "exp", "place", "split", "rest", "units"] as const;
type Step = (typeof STEPS)[number];
/** Saturday-first week, the way weeks run in Bangladesh */
const WEEK = [6, 0, 1, 2, 3, 4, 5];
const THIS_YEAR = new Date().getFullYear();
const NAMES = new Map(EXERCISES.map((e) => [e.id, e.name]));
const GOAL_ICONS: Record<Goal, LucideIcon> = { fat_loss: Flame, muscle_gain: Dumbbell, recomp: TrendingUp, strength: Trophy };

/** A big tappable answer (the selected one turns ink with a lime tick). */
function Choice({ selected, onPress, title, body, icon: Icon, badge, testID }: { selected: boolean; onPress: () => void; title: string; body?: string; icon?: LucideIcon; badge?: string; testID?: string }) {
  const { c, dark } = useTheme();
  return (
    <Press
      haptic="tick"
      scaleTo={0.98}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={body ? `${title}. ${body}` : title}
      testID={testID}
      style={[
        { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 22, padding: 16, borderWidth: 1, minHeight: 64 },
        selected ? { backgroundColor: c.foreground, borderColor: c.foreground } : { backgroundColor: c.card, borderColor: dark ? c.border : "rgba(226,226,218,0.9)" },
      ]}
    >
      {Icon ? (
        <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: selected ? c.primary : c.muted }}>
          <Icon size={20} color={selected ? c.primaryForeground : c.foreground} strokeWidth={2.3} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Text style={{ fontFamily: FONT.bold, fontSize: 16.5, lineHeight: 23, color: selected ? c.background : c.foreground }}>{title}</Text>
          {badge ? (
            <View style={{ borderRadius: RADIUS.pill, backgroundColor: c.primary, paddingHorizontal: 9, paddingVertical: 2 }}>
              <Text style={{ fontFamily: FONT.extrabold, fontSize: 11.5, color: c.primaryForeground }}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {body ? <Text style={{ fontFamily: FONT.medium, fontSize: 14, lineHeight: 20, marginTop: 2, color: selected ? c.background : c.mutedForeground, opacity: selected ? 0.82 : 1 }}>{body}</Text> : null}
      </View>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, marginTop: 2, alignItems: "center", justifyContent: "center", borderColor: selected ? c.primary : c.input, backgroundColor: selected ? c.primary : "transparent" }}>
        {selected ? <Check size={15} color={c.primaryForeground} strokeWidth={3} /> : null}
      </View>
    </Press>
  );
}

/** Each question slides in from the side it comes from. */
function StepIn({ dir, children }: { dir: "right" | "left"; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.set(withTiming(1, { duration: 380, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [p, reduced]);
  const dx = dir === "right" ? 40 : -40;
  const a = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateX: (1 - p.get()) * dx }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

function ProgressBar({ value }: { value: number }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    x.set(withTiming(value * w, { duration: 480, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [value, w, x]);
  const a = useAnimatedStyle(() => ({ width: x.get() }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 7, borderRadius: 4, backgroundColor: c.muted, overflow: "hidden" }}>
      <Animated.View style={[{ height: 7, borderRadius: 4, backgroundColor: c.primary }, a]} />
    </View>
  );
}

function Header() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <AppMark size={40} />
      <Txt variant="h2" style={{ flex: 1 }}>
        {BRAND.name}
      </Txt>
      <LangToggle />
      <ThemeToggle />
    </View>
  );
}

export default function Onboarding() {
  const summary = useApp((s) => s.onboardingSummary);
  const account = useApp((s) => s.account);
  if (summary) return <Summary summary={summary} name={account?.name ?? ""} />;
  return <Wizard initialName={account?.name && !/^01\d|^\+?88/.test(account.name) ? account.name : ""} />;
}

function Wizard({ initialName }: { initialName: string }) {
  const { c } = useTheme();
  const t = useT(onboardingDict);
  const tc = useT(common);
  const { lang } = useLang();
  const insets = useSafeAreaInsets();

  const [i, setI] = useState(0);
  const [dir, setDir] = useState<"right" | "left">("right");
  const [name, setName] = useState(initialName);
  const [sex, setSex] = useState<"male" | "female" | null>(null);
  const [birthYear, setBirthYear] = useState(1998);
  const [heightCm, setHeightCm] = useState(168);
  const [weightKg, setWeightKg] = useState(70);
  const [heightUnit, setHeightUnit] = useState<"cm" | "ft">("cm");
  const [weightUnit, setWeightUnit] = useState<"kg" | "lb">("kg");
  const [goal, setGoal] = useState<Goal | null>(null);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [place, setPlace] = useState<TrainingPlace | null>(null);
  const [days, setDays] = useState(4);
  const [preset, setPreset] = useState<Exclude<PresetId, "custom"> | null>(null);
  const [restDays, setRestDays] = useState<number[]>(suggestedRestDays(4));
  const [units, setUnits] = useState<UnitSystem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // four rest-day buttons a row, all the same width (like the web grid)
  const [rowW, setRowW] = useState(0);

  const step: Step = STEPS[i]!;
  const recommended = useMemo(() => recommendPreset(experience ?? "beginner", days), [experience, days]);
  const chosenPreset = preset ?? recommended;
  const unitsValue: UnitSystem = units ?? (weightUnit === "lb" || heightUnit === "ft" ? "imperial" : "metric");

  const canNext: Record<Step, boolean> = {
    name: name.trim().length > 0,
    sex: sex !== null,
    birth: birthYear >= 1930 && birthYear <= THIS_YEAR - 12,
    height: heightCm >= 120 && heightCm <= 230,
    weight: weightKg >= 30 && weightKg <= 250,
    goal: goal !== null,
    exp: experience !== null,
    place: place !== null,
    split: true,
    rest: trainingDaysPerWeek(restDays) >= 1,
    units: true,
  };

  const go = (to: number) => {
    Keyboard.dismiss();
    setDir(to > i ? "right" : "left");
    setI(to);
    setError("");
  };

  const next = async () => {
    if (!canNext[step] || busy) return;
    haptics.tap();
    if (step === "split" && trainingDaysPerWeek(restDays) !== days) setRestDays(suggestedRestDays(days));
    if (i < STEPS.length - 1) return go(i + 1);
    setBusy(true);
    setError("");
    const r = await submitOnboarding({
      name: name.trim(),
      sex: sex!,
      birthYear,
      heightCm,
      weightKg,
      goal: goal!,
      experience: experience!,
      place: place!,
      preset: chosenPreset,
      restDays,
      units: unitsValue,
      language: lang,
    });
    setBusy(false);
    if (r.ok) haptics.success();
    else if (r.error !== "already_onboarded") {
      haptics.error();
      setError(t("error"));
    }
  };

  const toggleRest = (d: number) =>
    setRestDays((list) => {
      if (list.includes(d)) return list.filter((x) => x !== d);
      if (list.length >= 6) return list;
      return [...list, d].sort((a, b) => a - b);
    });

  const height = cmToFtIn(heightCm);
  const question = (q: string, hint?: string) => (
    <>
      <Txt variant="display" style={{ fontSize: 29, lineHeight: 37 }} accessibilityRole="header">
        {q}
      </Txt>
      {hint ? (
        <Txt tone="muted" style={{ marginTop: 6 }}>
          {hint}
        </Txt>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 24 }}
      >
        <Header />
        <View style={{ marginTop: 22 }}>
          <Txt variant="caption" tone="muted" testID="onboarding-step">
            {t("step", { n: i + 1, total: STEPS.length })}
          </Txt>
          <View style={{ marginTop: 8 }} accessibilityRole="progressbar" accessibilityLabel={t("step", { n: i + 1, total: STEPS.length })}>
            <ProgressBar value={(i + 1) / STEPS.length} />
          </View>
        </View>

        <View style={{ marginTop: 28 }} testID={`onboarding-${step}`}>
          <StepIn key={step} dir={dir}>
            {step === "name" ? (
              <>
                {question(t("name.q"), t("name.hint"))}
                <TextInput
                  value={name}
                  onChangeText={setName}
                  maxLength={40}
                  autoFocus
                  autoComplete="given-name"
                  textContentType="givenName"
                  returnKeyType="next"
                  onSubmitEditing={() => void next()}
                  accessibilityLabel={t("name.label")}
                  placeholder={t("name.label")}
                  placeholderTextColor={c.mutedForeground}
                  selectionColor={c.ink}
                  cursorColor={c.ink}
                  testID="onboarding-name-input"
                  style={{ marginTop: 24, height: 62, borderRadius: RADIUS.xl, borderWidth: 1.5, borderColor: c.input, backgroundColor: c.card, paddingHorizontal: 18, fontFamily: FONT.semibold, fontSize: 19, color: c.foreground }}
                />
              </>
            ) : null}

            {step === "sex" ? (
              <>
                {question(t("sex.q"), t("sex.hint"))}
                <View style={{ gap: 12, marginTop: 24 }}>
                  <Stagger index={0}>
                    <Choice selected={sex === "male"} onPress={() => setSex("male")} title={t("sex.male")} testID="sex-male" />
                  </Stagger>
                  <Stagger index={1}>
                    <Choice selected={sex === "female"} onPress={() => setSex("female")} title={t("sex.female")} testID="sex-female" />
                  </Stagger>
                </View>
              </>
            ) : null}

            {step === "birth" ? (
              <>
                {question(t("birth.q"), t("birth.hint"))}
                <Card style={{ marginTop: 28, padding: 20 }}>
                  <Stepper value={birthYear} onChange={setBirthYear} step={1} min={1930} max={THIS_YEAR - 12} decimals={0} label={t("birth.label")} testID="onboarding-birth" />
                  <Txt variant="smallStrong" tone="muted" style={{ textAlign: "center", marginTop: 12 }}>
                    {t("birth.age", { age: THIS_YEAR - birthYear })}
                  </Txt>
                </Card>
              </>
            ) : null}

            {step === "height" ? (
              <>
                {question(t("height.q"))}
                <Segmented
                  label={t("height.label")}
                  style={{ marginTop: 24 }}
                  value={heightUnit}
                  onChange={setHeightUnit}
                  options={[
                    { value: "cm", label: tc("unit.cm") },
                    { value: "ft", label: `${t("height.ft")} + ${t("height.in")}` },
                  ]}
                />
                <Card style={{ marginTop: 14, padding: 20 }}>
                  {heightUnit === "cm" ? (
                    <Stepper value={heightCm} onChange={setHeightCm} step={1} min={120} max={230} decimals={0} label={t("height.label")} suffix={tc("unit.cm")} />
                  ) : (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <Stepper style={{ flex: 1 }} size="sm" value={height.ft} onChange={(ft) => setHeightCm(ftInToCm(ft, height.inch))} step={1} min={4} max={7} decimals={0} label={t("height.ft")} suffix={t("height.ft")} />
                      <Stepper style={{ flex: 1 }} size="sm" value={height.inch} onChange={(inch) => setHeightCm(ftInToCm(height.ft, inch))} step={1} min={0} max={11} decimals={0} label={t("height.in")} suffix={t("height.in")} />
                    </View>
                  )}
                </Card>
              </>
            ) : null}

            {step === "weight" ? (
              <>
                {question(t("weight.q"), t("weight.hint"))}
                <Segmented
                  label={t("weight.label")}
                  style={{ marginTop: 24 }}
                  value={weightUnit}
                  onChange={setWeightUnit}
                  options={[
                    { value: "kg", label: tc("unit.kg") },
                    { value: "lb", label: tc("unit.lb") },
                  ]}
                />
                <Card style={{ marginTop: 14, padding: 20 }}>
                  <Stepper
                    value={kgTo(weightKg, weightUnit)}
                    onChange={(v) => setWeightKg(toKg(v, weightUnit))}
                    step={weightUnit === "kg" ? 0.5 : 1}
                    min={weightUnit === "kg" ? 30 : 66}
                    max={weightUnit === "kg" ? 250 : 550}
                    decimals={1}
                    label={t("weight.label")}
                    suffix={weightUnit === "kg" ? tc("unit.kg") : tc("unit.lb")}
                    testID="onboarding-weight"
                  />
                </Card>
              </>
            ) : null}

            {step === "goal" ? (
              <>
                {question(t("goal.q"))}
                <View style={{ gap: 12, marginTop: 24 }}>
                  {(["fat_loss", "muscle_gain", "recomp", "strength"] as const).map((g, k) => (
                    <Stagger key={g} index={k}>
                      <Choice selected={goal === g} onPress={() => setGoal(g)} title={tc(`goal.${g}`)} body={tc(`goal.${g}.about`)} icon={GOAL_ICONS[g]} testID={`goal-${g}`} />
                    </Stagger>
                  ))}
                </View>
              </>
            ) : null}

            {step === "exp" ? (
              <>
                {question(t("exp.q"))}
                <View style={{ gap: 12, marginTop: 24 }}>
                  {(["beginner", "intermediate", "advanced"] as const).map((x, k) => (
                    <Stagger key={x} index={k}>
                      <Choice selected={experience === x} onPress={() => setExperience(x)} title={tc(`exp.${x}`)} body={tc(`exp.${x}.about`)} testID={`exp-${x}`} />
                    </Stagger>
                  ))}
                </View>
              </>
            ) : null}

            {step === "place" ? (
              <>
                {question(t("place.q"))}
                <View style={{ gap: 12, marginTop: 24 }}>
                  <Stagger index={0}>
                    <Choice selected={place === "gym"} onPress={() => setPlace("gym")} title={tc("place.gym")} body={t("place.gym.about")} icon={Dumbbell} testID="place-gym" />
                  </Stagger>
                  <Stagger index={1}>
                    <Choice selected={place === "home"} onPress={() => setPlace("home")} title={tc("place.home")} body={t("place.home.about")} icon={Home} testID="place-home" />
                  </Stagger>
                </View>
              </>
            ) : null}

            {step === "split" ? (
              <>
                {question(t("split.q"))}
                <Segmented
                  label={t("split.daysLabel")}
                  size="sm"
                  style={{ marginTop: 24 }}
                  value={String(days)}
                  onChange={(v) => {
                    setDays(Number(v));
                    setPreset(null);
                  }}
                  options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))}
                />
                <Txt variant="smallStrong" tone="muted" style={{ textAlign: "center", marginTop: 8 }}>
                  {t("split.days", { n: days })}
                </Txt>
                <Txt variant="label" tone="muted" style={{ marginTop: 24, marginBottom: 12 }}>
                  {t("split.pick")}
                </Txt>
                <View style={{ gap: 12 }}>
                  {[...PRESET_ORDER]
                    .sort((a, b) => Number(b === recommended) - Number(a === recommended))
                    .map((p, k) => (
                      <Stagger key={p} index={k}>
                        <Choice
                          selected={chosenPreset === p}
                          onPress={() => setPreset(p)}
                          title={tc(`preset.${p}`)}
                          body={tc(`preset.${p}.about`)}
                          badge={p === recommended ? t("split.recommended") : undefined}
                          testID={`preset-${p}`}
                        />
                      </Stagger>
                    ))}
                </View>
              </>
            ) : null}

            {step === "rest" ? (
              <>
                {question(t("rest.q"), t("rest.hint"))}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 24 }} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
                  {WEEK.map((d) => {
                    const on = restDays.includes(d);
                    const lastTraining = !on && restDays.length >= 6;
                    return (
                      <Press
                        key={d}
                        haptic="tick"
                        disabled={lastTraining}
                        onPress={() => toggleRest(d)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: lastTraining }}
                        accessibilityLabel={weekdayByIndex(d, lang)}
                        testID={`rest-${d}`}
                        style={{ width: rowW > 0 ? (rowW - 3 * 8) / 4 : "22%", height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? c.foreground : c.border, backgroundColor: on ? c.foreground : c.card }}
                      >
                        <Text style={{ fontFamily: FONT.bold, fontSize: 14.5, color: on ? c.background : c.foreground }}>{weekdayByIndex(d, lang, true)}</Text>
                      </Press>
                    );
                  })}
                </View>
                <Txt variant="smallStrong" tone="muted" style={{ textAlign: "center", marginTop: 16 }} testID="rest-summary">
                  {t("rest.summary", { n: trainingDaysPerWeek(restDays), r: restDays.length })}
                </Txt>
              </>
            ) : null}

            {step === "units" ? (
              <>
                {question(t("units.q"))}
                <View style={{ gap: 12, marginTop: 24 }}>
                  <Stagger index={0}>
                    <Choice selected={unitsValue === "metric"} onPress={() => setUnits("metric")} title={t("units.metric")} body="kg · cm" testID="units-metric" />
                  </Stagger>
                  <Stagger index={1}>
                    <Choice selected={unitsValue === "imperial"} onPress={() => setUnits("imperial")} title={t("units.imperial")} body="lb · ft · in" testID="units-imperial" />
                  </Stagger>
                </View>
              </>
            ) : null}
          </StepIn>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: c.background, borderTopWidth: 1, borderTopColor: c.border }}>
        {error ? (
          <Txt variant="smallStrong" tone="danger" style={{ marginBottom: 10 }} accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <View style={{ flexDirection: "row", gap: 12 }}>
          {i > 0 ? (
            <Press
              haptic="tick"
              onPress={() => go(i - 1)}
              accessibilityRole="button"
              accessibilityLabel={t("back")}
              testID="onboarding-back"
              style={{ width: 58, height: 56, borderRadius: 28, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}
            >
              <ArrowLeft size={21} color={c.foreground} strokeWidth={2.4} />
            </Press>
          ) : null}
          <Button
            label={busy ? t("building") : i === STEPS.length - 1 ? t("finish") : t("next")}
            iconRight={busy || i === STEPS.length - 1 ? undefined : ArrowRight}
            busy={busy}
            size="lg"
            style={{ flex: 1 }}
            disabled={!canNext[step] || busy}
            onPress={() => void next()}
            testID="onboarding-next"
          />
        </View>
      </View>
    </View>
  );
}

function Summary({ summary, name }: { summary: OnboardingSummary; name: string }) {
  const { c } = useTheme();
  const t = useT(onboardingDict);
  const tc = useT(common);
  const { lang } = useLang();
  const insets = useSafeAreaInsets();
  const trialDays = useApp((s) => (s.account?.trialEndsAt ? Math.max(0, Math.round((Date.parse(s.account.trialEndsAt) - Date.now()) / 86_400_000)) : 0));
  const firstName = dayTypeLabel(summary.first.dayType, summary.split, lang);
  const presetName = summary.split.preset === "custom" ? tc("preset.custom") : tc(`preset.${summary.split.preset}`);
  const tile = { flex: 1, padding: 16 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 24 }} testID="onboarding-summary">
        <Header />
        <Appear from="zoom" duration={460} style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", marginTop: 28 }}>
          <Check size={30} color={c.primaryForeground} strokeWidth={3} />
        </Appear>
        <Appear delay={60}>
          <Txt variant="display" style={{ fontSize: 30, lineHeight: 38, marginTop: 18 }} accessibilityRole="header">
            {t("sum.title", { name: name.trim() })}
          </Txt>
          <Txt tone="muted" style={{ marginTop: 6 }}>
            {t("sum.body")}
          </Txt>
        </Appear>
        <View style={{ flexDirection: "row", gap: 12, marginTop: 22 }}>
          <Stagger index={1} style={{ flex: 1 }}>
            <Card style={tile}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Flame size={15} color={c.ink} strokeWidth={2.4} />
                <Txt variant="caption" tone="muted">
                  {t("sum.kcal")}
                </Txt>
              </View>
              <Txt variant="title" tabular style={{ marginTop: 6 }} testID="summary-kcal">
                {summary.targets.kcal.toLocaleString("en-US")}
              </Txt>
              <Txt variant="caption" tone="muted">
                {tc("unit.kcal")}
              </Txt>
            </Card>
          </Stagger>
          <Stagger index={2} style={{ flex: 1 }}>
            <Card style={tile}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Target size={15} color={c.ink} strokeWidth={2.4} />
                <Txt variant="caption" tone="muted">
                  {t("sum.protein")}
                </Txt>
              </View>
              <Txt variant="title" tabular style={{ marginTop: 6 }} testID="summary-protein">
                {summary.targets.proteinG}
              </Txt>
              <Txt variant="caption" tone="muted">
                {tc("unit.g")}
              </Txt>
            </Card>
          </Stagger>
        </View>
        <Stagger index={3} style={{ marginTop: 12 }}>
          <Card>
            <Txt variant="caption" tone="muted">
              {t("sum.split")}
            </Txt>
            <Txt variant="h3" style={{ marginTop: 4 }} testID="summary-split">
              {presetName}
            </Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              {summary.split.days.map((d, n) => (
                <View key={d.key} style={{ borderRadius: RADIUS.pill, backgroundColor: c.muted, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 12.5, color: c.foreground }}>
                    {n + 1}. {dayTypeLabel(d.key, summary.split, lang)}
                  </Text>
                </View>
              ))}
            </View>
            <Txt variant="small" tone="muted" style={{ marginTop: 12 }}>
              {t("sum.rest")}: {summary.restDays.length ? WEEK.filter((d) => summary.restDays.includes(d)).map((d) => weekdayByIndex(d, lang, true)).join(", ") : t("rest.none")}
            </Txt>
          </Card>
        </Stagger>
        <Stagger index={4} style={{ marginTop: 12 }}>
          <Card padded={false}>
            <View style={{ padding: 16, paddingBottom: 10 }}>
              <Txt variant="h3">{t("sum.first", { name: firstName })}</Txt>
              <Txt variant="small" tone="muted">
                {t("sum.firstMeta", { n: summary.first.items.length, sets: summary.first.items.reduce((s, x) => s + x.sets, 0) })}
              </Txt>
            </View>
            {summary.first.items.map((it, n) => (
              <View key={`${it.exerciseId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.border }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 12, color: c.foreground }}>{n + 1}</Text>
                </View>
                <Txt variant="smallStrong" numberOfLines={1} style={{ flex: 1 }}>
                  {NAMES.get(it.exerciseId) ?? it.exerciseId}
                </Txt>
                <Txt variant="smallStrong" tone="muted" tabular>
                  {it.sets}×
                </Txt>
              </View>
            ))}
          </Card>
        </Stagger>
        {trialDays > 0 ? (
          <Stagger index={5} style={{ marginTop: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: RADIUS.xl, backgroundColor: c.primaryTint, padding: 14 }}>
              <Trophy size={17} color={c.ink} strokeWidth={2.4} />
              <Txt variant="smallStrong" style={{ flex: 1 }}>
                {t("sum.trial", { days: trialDays })}
              </Txt>
            </View>
          </Stagger>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.background }}>
        <Button
          label={t("sum.start")}
          iconRight={ArrowRight}
          size="lg"
          testID="onboarding-start"
          onPress={() => {
            haptics.success();
            finishOnboarding();
          }}
        />
      </View>
    </View>
  );
}
