/**
 * Settings: language and theme, profile and units, goal and training, calorie
 * maths, plates and warm-ups, the split, sync, account and sign out.
 */
import { router } from "expo-router";
import { Check, ChevronRight, Languages, LayoutList, Moon, Sun, UserRound } from "lucide-react-native";
import { useState } from "react";
import { Share, View } from "react-native";
import { APP_VERSION, BRAND } from "@/config/brand";
import { haptics } from "@/device/haptics";
import { api, API_URL } from "@/data/api";
import { outbox, refresh, useApp, useData } from "@/data/store";
import type { Lang } from "@/i18n/core";
import { common } from "@/i18n/dict/common";
import { settings as settingsDict } from "@/i18n/dict/settings";
import { fmtDay } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import type { Goal } from "@/shared/calories";
import { todayIn } from "@/shared/dates";
import type { Experience, TrainingPlace } from "@/shared/split";
import { cmToFtIn, ftInToCm, kgTo, toKg, type UnitSystem } from "@/shared/units";
import type { Settings } from "@/logic/snapshot";
import { useSplit } from "@/features/app-hooks";
import { pickDate } from "@/features/workout/logger";
import { LoadingScreen } from "@/features/loading";
import { SignOutButton } from "@/features/sign-out";
import { Field, Stepper, SwitchRow } from "@/ui/controls";
import { Button, Card, Chip, Divider, Press, SectionTitle, Segmented, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { RADIUS } from "@/ui/theme";
import { useTheme, type ThemePref } from "@/ui/theme-context";

const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const ACTIVITY = [1.2, 1.375, 1.55, 1.725, 1.9] as const;
const GOALS: Goal[] = ["fat_loss", "muscle_gain", "recomp", "strength"];
const EXPERIENCES: Experience[] = ["beginner", "intermediate", "advanced"];
const PLACES: TrainingPlace[] = ["gym", "home"];

export default function SettingsScreen() {
  const data = useData();
  if (!data) return <LoadingScreen />;
  return <Form initial={data.snapshot.settings} initialUnits={data.snapshot.units} />;
}

/** One choice per row (goal, experience, place, activity). */
function ChoiceList<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string; hint?: string }[]; value: T; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press
            key={String(o.value)}
            haptic="tick"
            scaleTo={0.98}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: on ? c.foreground : c.soft }}
          >
            <View style={{ flex: 1 }}>
              <Txt variant="smallStrong" style={{ color: on ? c.background : c.foreground }}>
                {o.label}
              </Txt>
              {o.hint ? (
                <Txt variant="caption" style={{ color: on ? c.background : c.mutedForeground, opacity: on ? 0.8 : 1 }}>
                  {o.hint}
                </Txt>
              ) : null}
            </View>
            {on ? <Check size={17} color={c.background} strokeWidth={3} /> : null}
          </Press>
        );
      })}
    </View>
  );
}

function LinkRow({ icon: Icon, label, hint, onPress, testID }: { icon: typeof LayoutList; label: string; hint?: string; onPress: () => void; testID?: string }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 8 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
        <Icon size={20} color={c.foreground} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="strong">{label}</Txt>
        {hint ? (
          <Txt variant="small" tone="muted" numberOfLines={1}>
            {hint}
          </Txt>
        ) : null}
      </View>
      <ChevronRight size={18} color={c.mutedForeground} />
    </Press>
  );
}

function Form({ initial, initialUnits }: { initial: Settings; initialUnits: UnitSystem }) {
  const { c, pref, setPref, dark } = useTheme();
  const t = useT(settingsDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang, setLang } = useLang();
  const { split } = useSplit();
  const sync = useApp((s) => s.sync);
  const [v, setV] = useState<Settings>(initial);
  const [units, setUnits] = useState<UnitSystem>(initialUnits);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Settings>(k: K, value: Settings[K]) => setV((s) => ({ ...s, [k]: value }));
  const today = todayIn(v.timezone);
  const wu = units === "imperial" ? "lb" : "kg";
  const wLabel = tc(wu === "lb" ? "unit.lb" : "unit.kg");
  const height = cmToFtIn(v.heightCm);

  const save = async (patch?: Record<string, unknown>) => {
    setBusy(true);
    const body = patch ?? {
      sex: v.sex,
      birthYear: Math.round(v.birthYear),
      heightCm: v.heightCm,
      startWeightKg: v.startWeightKg,
      goalWeightKg: v.goalWeightKg,
      activityFactor: v.activityFactor,
      deficitKcal: Math.round(v.deficitKcal),
      proteinPerKg: v.proteinPerKg,
      fatPerKg: v.fatPerKg,
      rotationStart: v.rotationStart,
      barKg: v.barKg,
      plates: v.plates,
      warmupRamp: v.warmupRamp,
      lastDeload: v.lastDeload,
      goal: v.goal,
      calorieMode: v.calorieMode,
      experience: v.experience,
      place: v.place,
      units,
    };
    const r = await api("/settings", { method: "PATCH", body });
    setBusy(false);
    if (r.ok) {
      haptics.success();
      setStatus("saved");
      void refresh();
    } else setStatus(r.error === "offline" ? t("offline") : t("checkValues"));
  };

  let i = 0;
  return (
    <Screen title={t("title")} back tabs={false} refreshable={false}>
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <SectionTitle icon={Languages}>{tc("lang.label")}</SectionTitle>
            <Segmented<Lang>
              label={tc("lang.label")}
              style={{ marginTop: 14 }}
              value={lang}
              onChange={setLang}
              options={[
                { value: "bn", label: tn("lang.name.bn") },
                { value: "en", label: tn("lang.name.en") },
              ]}
            />
            <Txt variant="caption" tone="muted" style={{ marginTop: 8 }}>
              {tn("set.langHint")}
            </Txt>
            <View style={{ height: 18 }} />
            <SectionTitle>{t("lightDark")}</SectionTitle>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                {dark ? <Moon size={21} color={c.foreground} /> : <Sun size={21} color={c.foreground} />}
              </View>
              <Segmented<ThemePref>
                label={tc("theme.label")}
                style={{ flex: 1 }}
                value={pref}
                onChange={setPref}
                options={[
                  { value: "system", label: tn("set.themeSystem") },
                  { value: "light", label: tn("set.themeLight") },
                  { value: "dark", label: tn("set.themeDark") },
                ]}
              />
            </View>
            <Txt variant="caption" tone="muted" style={{ marginTop: 8 }}>
              {tn("set.themeHint")}
            </Txt>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card padded={false} style={{ paddingHorizontal: 16 }}>
            <LinkRow icon={LayoutList} label={tn("set.splitRow")} hint={tc(`preset.${split.preset}`)} onPress={() => router.push("/split")} testID="settings-split" />
            <Divider inset={58} />
            <LinkRow icon={UserRound} label={tn("set.accountRow")} onPress={() => router.push("/account")} testID="settings-account" />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("profile")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("units")}>
                <Segmented<UnitSystem>
                  label={t("units")}
                  value={units}
                  onChange={setUnits}
                  options={[
                    { value: "metric", label: t("units.metric") },
                    { value: "imperial", label: t("units.imperial") },
                  ]}
                />
              </Field>
              <Segmented
                label={t("sex")}
                value={v.sex}
                onChange={(x) => set("sex", x)}
                options={[
                  { value: "male", label: t("male") },
                  { value: "female", label: t("female") },
                ]}
              />
              <Field label={t("birthYear")}>
                <Stepper value={v.birthYear} onChange={(x) => set("birthYear", x)} step={1} min={1920} max={2020} decimals={0} label={t("birthYear")} />
              </Field>
              {units === "imperial" ? (
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Field label={t("heightFt")}>
                      <Stepper size="sm" value={height.ft} onChange={(ft) => set("heightCm", ftInToCm(ft, height.inch))} step={1} min={3} max={8} decimals={0} label={t("heightFt")} />
                    </Field>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label={t("heightIn")}>
                      <Stepper size="sm" value={height.inch} onChange={(inch) => set("heightCm", ftInToCm(height.ft, inch))} step={1} min={0} max={11} decimals={0} label={t("heightIn")} />
                    </Field>
                  </View>
                </View>
              ) : (
                <Field label={t("heightCm")}>
                  <Stepper value={v.heightCm} onChange={(x) => set("heightCm", x)} step={0.5} min={100} max={250} decimals={1} label={t("heightCm")} />
                </Field>
              )}
              <Field label={t("startWeight", { unit: wLabel })} hint={t("startWeightHint")}>
                <Stepper
                  value={kgTo(v.startWeightKg, wu)}
                  onChange={(x) => set("startWeightKg", toKg(x, wu))}
                  step={wu === "lb" ? 1 : 0.5}
                  min={wu === "lb" ? 66 : 30}
                  max={wu === "lb" ? 660 : 300}
                  decimals={1}
                  label={t("startWeightLabel")}
                />
              </Field>
              <Field label={t("goalWeight", { unit: wLabel })} hint={t("goalWeightHint")}>
                <Stepper
                  value={kgTo(v.goalWeightKg, wu)}
                  onChange={(x) => set("goalWeightKg", toKg(x, wu))}
                  step={wu === "lb" ? 1 : 0.5}
                  min={wu === "lb" ? 66 : 30}
                  max={wu === "lb" ? 660 : 300}
                  decimals={1}
                  label={t("goalWeightLabel")}
                />
              </Field>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("plan")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("goal")}>
                <ChoiceList options={GOALS.map((g) => ({ value: g, label: tc(`goal.${g}`) }))} value={v.goal} onChange={(x) => set("goal", x)} />
              </Field>
              <Field label={t("experience")}>
                <ChoiceList options={EXPERIENCES.map((x) => ({ value: x, label: tc(`exp.${x}`) }))} value={v.experience} onChange={(x) => set("experience", x)} />
              </Field>
              <Field label={t("place")} hint={t("templatesHint")}>
                <ChoiceList options={PLACES.map((x) => ({ value: x, label: tc(`place.${x}`) }))} value={v.place} onChange={(x) => set("place", x)} />
              </Field>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("calories")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("calorieMode")} hint={v.calorieMode === "goal" ? t("calorieMode.goalHint") : t("calorieMode.fixedHint")}>
                <Segmented
                  label={t("calorieMode")}
                  value={v.calorieMode}
                  onChange={(x) => set("calorieMode", x)}
                  options={[
                    { value: "goal", label: t("calorieMode.goal") },
                    { value: "fixed", label: t("calorieMode.fixed") },
                  ]}
                />
              </Field>
              <Field label={t("activity")}>
                <ChoiceList options={ACTIVITY.map((a, k) => ({ value: a, label: t(`activity.${k + 1}` as "activity.1") }))} value={v.activityFactor as (typeof ACTIVITY)[number]} onChange={(x) => set("activityFactor", x)} />
              </Field>
              {v.calorieMode === "fixed" ? (
                <Field label={t("deficit")} hint={tn("set.deficitHint")}>
                  <Stepper value={v.deficitKcal} onChange={(x) => set("deficitKcal", x)} step={50} min={-1000} max={1500} decimals={0} label={t("deficitLabel")} />
                </Field>
              ) : null}
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label={t("protein")}>
                    <Stepper size="sm" value={v.proteinPerKg} onChange={(x) => set("proteinPerKg", x)} step={0.1} min={0.8} max={3.5} decimals={1} label={t("proteinLabel")} />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={t("fat")}>
                    <Stepper size="sm" value={v.fatPerKg} onChange={(x) => set("fatPerKg", x)} step={0.1} min={0.4} max={1.5} decimals={1} label={t("fatLabel")} />
                  </Field>
                </View>
              </View>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("training")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("rotationStart")} hint={t("rotationHint")}>
                <Press
                  onPress={() => pickDate(v.rotationStart, today, (d) => set("rotationStart", d))}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("rotationStart")}: ${fmtDay(v.rotationStart, lang, true)}`}
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, borderRadius: RADIUS.lg, paddingHorizontal: 16, backgroundColor: c.soft }}
                >
                  <Txt variant="strong">{fmtDay(v.rotationStart, lang, true)}</Txt>
                  <ChevronRight size={18} color={c.mutedForeground} />
                </Press>
              </Field>
              <Field label={t("bar")}>
                <Stepper value={v.barKg} onChange={(x) => set("barKg", x)} step={2.5} min={0} max={40} label={t("barLabel")} />
              </Field>
              <Field label={t("plates")}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                  {ALL_PLATES.map((p) => {
                    const on = v.plates.includes(p);
                    return <Chip key={p} label={String(p)} active={on} accessibilityLabel={`${p} ${tc("unit.kg")}`} onPress={() => set("plates", on ? v.plates.filter((x) => x !== p) : [...v.plates, p].sort((a, b) => b - a))} />;
                  })}
                </View>
              </Field>
              <SwitchRow label={t("warmup")} hint={t("warmupHint")} value={v.warmupRamp} onChange={(x) => set("warmupRamp", x)} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.soft, borderRadius: RADIUS.lg, padding: 14 }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="smallStrong">{t("deload")}</Txt>
                  <Txt variant="caption" tone="muted">
                    {v.lastDeload ? t("deloadLast", { date: fmtDay(v.lastDeload, lang, true) }) : t("deloadNone")} {t("deloadEvery")}
                  </Txt>
                </View>
                <Button
                  label={t("startToday")}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    set("lastDeload", today);
                    void save({ lastDeload: today });
                  }}
                />
              </View>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <View style={{ gap: 8 }}>
            {status ? (
              <Txt variant="smallStrong" tone={status === "saved" ? "ink" : "danger"} style={{ textAlign: "center" }}>
                {status === "saved" ? tc("act.saved") : status}
              </Txt>
            ) : null}
            <Button label={t("save")} size="lg" busy={busy} onPress={() => void save()} testID="save-settings" />
          </View>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("device")}</SectionTitle>
            <Txt variant="small" tone="muted" style={{ marginTop: 6 }} testID="sync-status">
              {t("sync")} {sync.pending ? t("syncWaiting", { n: sync.pending }) : !sync.online ? t("syncOffline") : t("syncAll")}
              {sync.lastSyncedAt ? ` ${tn("set.lastSync", { time: new Date(sync.lastSyncedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) })}` : ""}
            </Txt>
            {sync.failed > 0 ? (
              <View style={{ backgroundColor: c.warnSoft, borderRadius: RADIUS.lg, padding: 14, marginTop: 12 }}>
                <Txt variant="smallStrong" tone="warn">
                  {t("failed", { n: sync.failed })}
                </Txt>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Button
                    label={tn("set.shareFailed")}
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      const list = await outbox.failed();
                      await Share.share({ message: JSON.stringify(list, null, 1), title: "repup-unsaved-changes.json" });
                    }}
                  />
                  <Button label={t("clear")} size="sm" variant="ghost" onPress={() => void outbox.clearFailed()} />
                </View>
              </View>
            ) : null}
            <Button label={tn("set.syncNow")} variant="secondary" style={{ marginTop: 12 }} onPress={() => void refresh()} />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <SignOutButton />
          <Txt variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 14 }}>
            {BRAND.name} {APP_VERSION.name} ({APP_VERSION.code}) · {API_URL.replace(/^https?:\/\//, "")}
          </Txt>
        </Stagger>
      </View>
    </Screen>
  );
}
