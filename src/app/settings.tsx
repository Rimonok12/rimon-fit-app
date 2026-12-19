/** Settings: profile, calorie maths, rotation, plates, warm-ups, theme, sync and sign out. */
import Constants from "expo-constants";
import { Check, ChevronRight, Moon, Sun } from "lucide-react-native";
import { useState } from "react";
import { Share, View } from "react-native";
import { haptics } from "@/device/haptics";
import { api, API_URL } from "@/data/api";
import { outbox, refresh, useApp, useData } from "@/data/store";
import { formatDay, todayIn } from "@/shared/dates";
import type { Settings } from "@/logic/snapshot";
import { pickDate } from "@/features/workout/logger";
import { LoadingScreen } from "@/features/loading";
import { SignOutButton } from "@/features/sign-out";
import { Field, Stepper, SwitchRow } from "@/ui/controls";
import { Button, Card, Chip, Press, SectionTitle, Segmented, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { RADIUS } from "@/ui/theme";
import { useTheme, type ThemePref } from "@/ui/theme-context";

const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const ACTIVITY = [
  { v: 1.2, l: "1.2 · desk job, little exercise" },
  { v: 1.375, l: "1.375 · light (1-3 days)" },
  { v: 1.55, l: "1.55 · training 4-6 days" },
  { v: 1.725, l: "1.725 · hard training daily" },
  { v: 1.9, l: "1.9 · physical job + training" },
];

export default function SettingsScreen() {
  const data = useData();
  if (!data) return <LoadingScreen />;
  return <Form initial={data.snapshot.settings} />;
}

function Form({ initial }: { initial: Settings }) {
  const { c, pref, setPref, dark } = useTheme();
  const sync = useApp((s) => s.sync);
  const [v, setV] = useState<Settings>(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Settings>(k: K, value: Settings[K]) => setV((s) => ({ ...s, [k]: value }));
  const today = todayIn(v.timezone);

  const save = async (patch?: Partial<Settings>) => {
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
    };
    const r = await api("/settings", { method: "PATCH", body });
    setBusy(false);
    if (r.ok) {
      haptics.success();
      setStatus("Saved");
      void refresh();
    } else setStatus(r.error === "offline" ? "You are offline. Settings need a connection." : "Could not save. Check the values.");
  };

  let i = 0;
  return (
    <Screen title="Settings" back tabs={false} refreshable={false}>
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <SectionTitle>Light or dark</SectionTitle>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                {dark ? <Moon size={21} color={c.foreground} /> : <Sun size={21} color={c.foreground} />}
              </View>
              <Segmented<ThemePref>
                label="Theme"
                style={{ flex: 1 }}
                value={pref}
                onChange={setPref}
                options={[
                  { value: "system", label: "System" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
              />
            </View>
            <Txt variant="caption" tone="muted" style={{ marginTop: 8 }}>
              System follows your phone. Saved on this phone.
            </Txt>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Profile</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Segmented
                label="Sex"
                value={v.sex}
                onChange={(x) => set("sex", x)}
                options={[
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                ]}
              />
              <Field label="Birth year">
                <Stepper value={v.birthYear} onChange={(x) => set("birthYear", x)} step={1} min={1920} max={2020} decimals={0} label="Birth year" />
              </Field>
              <Field label="Height (cm)">
                <Stepper value={v.heightCm} onChange={(x) => set("heightCm", x)} step={0.5} min={100} max={250} decimals={1} label="Height" />
              </Field>
              <Field label="Starting weight (kg)" hint="Used until you log weigh-ins.">
                <Stepper value={v.startWeightKg} onChange={(x) => set("startWeightKg", x)} step={0.5} min={30} max={300} decimals={1} label="Starting weight" />
              </Field>
              <Field label="Goal weight (kg)" hint="Protein is set from this.">
                <Stepper value={v.goalWeightKg} onChange={(x) => set("goalWeightKg", x)} step={0.5} min={30} max={300} decimals={1} label="Goal weight" />
              </Field>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Calorie maths</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label="Activity factor">
                <View style={{ gap: 8 }}>
                  {ACTIVITY.map((a) => (
                    <Press
                      key={a.v}
                      haptic="tick"
                      scaleTo={0.98}
                      onPress={() => set("activityFactor", a.v)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: v.activityFactor === a.v }}
                      accessibilityLabel={a.l}
                      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderRadius: RADIUS.lg, paddingHorizontal: 14, backgroundColor: v.activityFactor === a.v ? c.foreground : c.soft }}
                    >
                      <Txt variant="smallStrong" style={{ flex: 1, color: v.activityFactor === a.v ? c.background : c.foreground }}>
                        {a.l}
                      </Txt>
                      {v.activityFactor === a.v ? <Check size={17} color={c.background} strokeWidth={3} /> : null}
                    </Press>
                  ))}
                </View>
              </Field>
              <Field label="Daily deficit (kcal)" hint="Negative means a surplus.">
                <Stepper value={v.deficitKcal} onChange={(x) => set("deficitKcal", x)} step={50} min={-1000} max={1500} decimals={0} label="Deficit" />
              </Field>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Protein g/kg goal">
                    <Stepper size="sm" value={v.proteinPerKg} onChange={(x) => set("proteinPerKg", x)} step={0.1} min={0.8} max={3.5} decimals={1} label="Protein per kg" />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Fat g/kg body">
                    <Stepper size="sm" value={v.fatPerKg} onChange={(x) => set("fatPerKg", x)} step={0.1} min={0.4} max={1.5} decimals={1} label="Fat per kg" />
                  </Field>
                </View>
              </View>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Training</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label="Rotation start" hint="Sessions before this date do not move the rotation. Change it to restart from Day 1.">
                <Press
                  onPress={() => pickDate(v.rotationStart, today, (d) => set("rotationStart", d))}
                  accessibilityRole="button"
                  accessibilityLabel={`Rotation start ${formatDay(v.rotationStart, true)}. Tap to change.`}
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, borderRadius: RADIUS.lg, paddingHorizontal: 16, backgroundColor: c.soft }}
                >
                  <Txt variant="strong">{formatDay(v.rotationStart, true)}</Txt>
                  <ChevronRight size={18} color={c.mutedForeground} />
                </Press>
              </Field>
              <Field label="Barbell weight (kg)">
                <Stepper value={v.barKg} onChange={(x) => set("barKg", x)} step={2.5} min={0} max={40} label="Bar weight" />
              </Field>
              <Field label="Plates you have (kg)">
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                  {ALL_PLATES.map((p) => {
                    const on = v.plates.includes(p);
                    return <Chip key={p} label={String(p)} active={on} accessibilityLabel={`${p} kg plates`} onPress={() => set("plates", on ? v.plates.filter((x) => x !== p) : [...v.plates, p].sort((a, b) => b - a))} />;
                  })}
                </View>
              </Field>
              <SwitchRow label="Warm-up ramp" hint="Suggested warm-up sets before big lifts." value={v.warmupRamp} onChange={(x) => set("warmupRamp", x)} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.soft, borderRadius: RADIUS.lg, padding: 14 }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="smallStrong">Lighter week</Txt>
                  <Txt variant="caption" tone="muted">
                    {v.lastDeload ? `Last one started ${formatDay(v.lastDeload, true)}.` : "None logged yet."} Every 6-8 weeks helps.
                  </Txt>
                </View>
                <Button
                  label="Start today"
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
              <Txt variant="smallStrong" tone={status === "Saved" ? "ink" : "danger"} style={{ textAlign: "center" }}>
                {status}
              </Txt>
            ) : null}
            <Button label="Save settings" size="lg" busy={busy} onPress={() => void save()} testID="save-settings" />
          </View>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Sync</SectionTitle>
            <Txt variant="small" tone="muted" style={{ marginTop: 6 }} testID="sync-status">
              {sync.pending ? `${sync.pending} ${sync.pending === 1 ? "change" : "changes"} waiting to sync` : "Everything is saved on the server."}
              {!sync.online ? " You are offline." : ""}
              {sync.lastSyncedAt ? ` Last sync ${new Date(sync.lastSyncedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.` : ""}
            </Txt>
            {sync.failed > 0 ? (
              <View style={{ backgroundColor: c.warnSoft, borderRadius: RADIUS.lg, padding: 14, marginTop: 12 }}>
                <Txt variant="smallStrong" tone="warn">
                  {sync.failed} {sync.failed === 1 ? "change" : "changes"} the server refused.
                </Txt>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Button
                    label="Share them"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      const list = await outbox.failed();
                      await Share.share({ message: JSON.stringify(list, null, 1), title: "rimon-fit-unsaved-changes.json" });
                    }}
                  />
                  <Button label="Clear" size="sm" variant="ghost" onPress={() => void outbox.clearFailed()} />
                </View>
              </View>
            ) : null}
            <Button label="Sync now" variant="secondary" style={{ marginTop: 12 }} onPress={() => void refresh()} />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <SignOutButton />
          <Txt variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 14 }}>
            Rimon Fit {Constants.expoConfig?.version ?? ""} · {API_URL.replace(/^https?:\/\//, "")}
          </Txt>
        </Stagger>
      </View>
    </Screen>
  );
}
