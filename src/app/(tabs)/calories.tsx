/** Calories and the daily log: intake, weigh-in, steps, water, sleep and cardio. */
import { Activity, Bike, Check, Droplets, Footprints, Info, Moon, Plus, Scale, Trash2 } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/ui/text";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { dispatch, refresh, useCan, useData } from "@/data/store";
import { calories as caloriesDict } from "@/i18n/dict/calories";
import { common } from "@/i18n/dict/common";
import { fmtDay, weekdayLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { cardioKcal, metFor, sevenDayAverage } from "@/shared/calories";
import { addDays, type ISODate } from "@/shared/dates";
import { caloriesView } from "@/logic/views";
import type { Data } from "@/logic/derive";
import type { DailyRow } from "@/logic/snapshot";
import { useUnits } from "@/features/app-hooks";
import { LoadingScreen } from "@/features/loading";
import { ProLock } from "@/features/pro";
import { Field, Sheet, Stepper } from "@/ui/controls";
import { Ring } from "@/ui/graphics";
import { Button, Card, Chip, Divider, IconButton, Press, SectionTitle, Stagger, Txt } from "@/ui/kit";
import { Screen, SyncBadge } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

function Bar({ value, max }: { value: number; max: number }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 6, height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: c.muted }}>
      <View style={{ height: 7, borderRadius: 4, width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`, backgroundColor: c.chart1 }} />
    </View>
  );
}

export default function CaloriesTab() {
  const data = useData();
  const open = useCan("calories");
  const t = useT(caloriesDict);
  if (!data) return <LoadingScreen />;
  if (!open) {
    // calories, macros and the daily log are Pro; the data is kept on the server
    return (
      <Screen title={t("title")} subtitle={t("freeSub")} right={<SyncBadge />}>
        <Stagger index={0}>
          <ProLock title={t("lockTitle")} body={t("lockBody")} feature="calories" />
        </Stagger>
      </Screen>
    );
  }
  return <CaloriesScreen data={data} />;
}

function CaloriesScreen({ data }: { data: Data }) {
  const { c, dark } = useTheme();
  const t = useT(caloriesDict);
  const tc = useT(common);
  const { lang } = useLang();
  const units = useUnits();
  const view = useMemo(() => caloriesView(data.snapshot.settings, data.weights), [data]);
  const [date, setDate] = useState<ISODate>(view.today);
  const [saved, setSaved] = useState<string | null>(null);
  const [addingCardio, setAddingCardio] = useState(false);

  const byDate = useMemo(() => new Map(data.daily.map((d) => [d.date, d])), [data.daily]);
  const day: Partial<DailyRow> = byDate.get(date) ?? {};
  const weights = data.weights;
  const weightOn = weights.find((w) => w.date === date)?.weightKg ?? null;
  const kgFor = (d: ISODate) => weights.find((w) => w.date === d)?.weightKg ?? weights.at(-1)?.weightKg ?? data.snapshot.settings.startWeightKg;

  const [kcal, setKcal] = useState(day.kcal ?? 0);
  const [protein, setProtein] = useState(day.proteinG ?? 0);
  const [steps, setSteps] = useState(day.steps ?? 8000);
  const [water, setWater] = useState((day.waterMl ?? 3000) / 1000);
  const [sleep, setSleep] = useState((day.sleepMin ?? 450) / 60);
  const [kg, setKg] = useState(() => kgFor(date));

  /** Switch day and load its saved values into the form. */
  const pick = (d: ISODate) => {
    const row = byDate.get(d);
    setDate(d);
    setKcal(row?.kcal ?? 0);
    setProtein(row?.proteinG ?? 0);
    setSteps(row?.steps ?? 8000);
    setWater((row?.waterMl ?? 3000) / 1000);
    setSleep((row?.sleepMin ?? 450) / 60);
    setKg(kgFor(d));
  };
  const { targets } = view;

  const flash = (what: string) => {
    haptics.success();
    setSaved(what);
    setTimeout(() => setSaved((s) => (s === what ? null : s)), 2200);
  };
  const saveIntake = () => {
    if (dispatch({ type: "daily.upsert", data: { date, kcal: Math.round(kcal), proteinG: Math.round(protein) } })) flash("intake");
  };
  const saveCheckin = () => {
    if (dispatch({ type: "daily.upsert", data: { date, steps: Math.round(steps), waterMl: Math.round(water * 1000), sleepMin: Math.round(sleep * 60) } })) flash("checkin");
  };
  const saveWeight = () => {
    if (dispatch({ type: "bodyweight.upsert", data: { date, weightKg: Math.round(kg * 100) / 100 } })) flash("weight");
  };

  const eaten = day.kcal ?? 0;
  const proteinEaten = day.proteinG ?? 0;
  const left = targets.kcal - eaten;
  const days = Array.from({ length: 14 }, (_, k) => addDays(view.today, -k));
  const cardioDay = data.snapshot.cardio.filter((x) => x.date === date);
  const cardioOptions = data.library.filter((e) => e.category === "cardio" && !e.archived).map((e) => ({ id: e.id, name: e.name }));
  const nameOf = new Map(cardioOptions.map((o) => [o.id, o.name]));
  let i = 0;

  return (
    <Screen title={t("title")} subtitle={t(`sub.${data.snapshot.settings.goal}`)} right={<SyncBadge />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginBottom: 16 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 20 }} accessibilityRole="tablist">
        {days.slice(0, 7).map((d) => {
          const active = d === date;
          return (
            <Press
              key={d}
              haptic="tick"
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${weekdayLabel(d, lang)} ${fmtDay(d, lang)}`}
              onPress={() => pick(d)}
              style={{
                width: 54,
                height: 64,
                borderRadius: 20,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: active ? c.foreground : c.card,
                borderWidth: dark && !active ? 1 : 0,
                borderColor: c.border,
                boxShadow: !dark && !active ? "0px 1px 2px rgba(20,22,15,0.04), 0px 6px 16px -12px rgba(20,22,15,0.16)" : undefined,
              }}
            >
              <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: active ? c.background : c.mutedForeground, opacity: active ? 0.75 : 1 }}>{weekdayLabel(d, lang, true)}</Text>
              <Text style={{ fontFamily: FONT.extrabold, fontSize: 18, color: active ? c.background : c.foreground }}>{d.slice(8)}</Text>
            </Press>
          );
        })}
      </ScrollView>

      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <View style={{ width: 136, height: 136 }}>
                <Ring value={eaten} max={targets.kcal} size={136} label={t("ringLabel", { eaten, target: targets.kcal })} />
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
                  <Txt variant="h2" tabular>
                    {Math.abs(left).toLocaleString("en-US")}
                  </Txt>
                  <Txt variant="caption" tone="muted">
                    {left >= 0 ? t("left") : t("over")}
                  </Txt>
                </View>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
                <View>
                  <Txt variant="caption" tone="muted">
                    {t("target")}
                  </Txt>
                  <Txt variant="h2" tabular testID="kcal-target">
                    {targets.kcal.toLocaleString("en-US")} {tc("unit.kcal")}
                  </Txt>
                </View>
                <View>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Txt variant="smallStrong">{t("protein")}</Txt>
                    <Txt variant="small" tone="muted" tabular>
                      {proteinEaten} / {targets.proteinG} {tc("unit.g")}
                    </Txt>
                  </View>
                  <Bar value={proteinEaten} max={targets.proteinG} />
                </View>
                <View style={{ flexDirection: "row", gap: 14 }}>
                  <Txt variant="small" tabular>
                    <Txt variant="small" tone="muted">{t("fat")}</Txt> <Txt variant="smallStrong">{targets.fatG} {tc("unit.g")}</Txt>
                  </Txt>
                  <Txt variant="small" tabular>
                    <Txt variant="small" tone="muted">{t("carbs")}</Txt> <Txt variant="smallStrong">{targets.carbsG} {tc("unit.g")}</Txt>
                  </Txt>
                </View>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16, backgroundColor: c.soft, borderRadius: RADIUS.lg, padding: 12 }}>
              <Info size={16} color={c.mutedForeground} style={{ marginTop: 1 }} />
              <Txt variant="caption" tone="muted" style={{ flex: 1, fontFamily: FONT.medium }}>
                {t("estimate", {
                  from: t(view.basedOn),
                  weight: `${units.w(targets.weightKg)} ${units.label}`,
                  bmr: targets.bmr.toLocaleString("en-US"),
                  tdee: targets.tdee.toLocaleString("en-US"),
                })}
              </Txt>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{date === view.today ? t("eatenToday") : t("eatenOn", { date: fmtDay(date, lang) })}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("caloriesField")}>
                <Stepper value={kcal} onChange={setKcal} step={50} min={0} max={10000} decimals={0} label={t("calories")} testID="kcal" />
              </Field>
              <Field label={t("proteinField")}>
                <Stepper value={protein} onChange={setProtein} step={5} min={0} max={600} decimals={0} label={t("protein")} testID="protein" />
              </Field>
            </View>
            <Button label={saved === "intake" ? tc("act.saved") : t("saveIntake")} icon={saved === "intake" ? Check : undefined} size="lg" style={{ marginTop: 18 }} onPress={saveIntake} testID="save-intake" />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle icon={Scale}>{t("weighIn")}</SectionTitle>
            <Txt variant="small" tone="muted" style={{ marginTop: 4 }}>
              {t("weighHint", { avg: (() => { const a = sevenDayAverage(weights, date); return a !== null ? `${units.w(a)} ${units.label}` : "-"; })() })}
            </Txt>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
              <Stepper
                style={{ flex: 1 }}
                value={units.toDisplay(kg)}
                onChange={(v) => setKg(units.toKg(v))}
                step={units.unit === "lb" ? 0.2 : 0.1}
                min={units.unit === "lb" ? 66 : 30}
                max={units.unit === "lb" ? 660 : 300}
                decimals={1}
                label={t("bodyWeight")}
                suffix={weightOn !== null ? `✓ ${units.w(weightOn)}` : units.label}
                testID="cal-weight"
              />
              <Button label={saved === "weight" ? tc("act.saved") : tc("act.save")} onPress={saveWeight} testID="cal-save-weight" />
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("checkin")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("steps")}>
                <Stepper value={steps} onChange={setSteps} step={500} min={0} max={100000} decimals={0} label={t("steps")} />
              </Field>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label={t("waterField")}>
                    <Stepper size="sm" value={water} onChange={setWater} step={0.25} min={0} max={10} decimals={2} label={t("water")} />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={t("sleepField")}>
                    <Stepper size="sm" value={sleep} onChange={setSleep} step={0.25} min={0} max={16} decimals={2} label={t("sleep")} />
                  </Field>
                </View>
              </View>
            </View>
            <Button label={saved === "checkin" ? tc("act.saved") : t("saveCheckin")} icon={saved === "checkin" ? Check : undefined} variant="secondary" size="lg" style={{ marginTop: 18 }} onPress={saveCheckin} />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle icon={Bike} right={<Button label={tc("act.add")} icon={Plus} size="sm" variant="secondary" onPress={() => setAddingCardio(true)} />}>
              {t("cardio")}
            </SectionTitle>
            <View style={{ marginTop: 8 }}>
              {cardioDay.map((x, j) => (
                <View key={x.id}>
                  {j ? <Divider /> : null}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
                    <Activity size={18} color={c.mutedForeground} />
                    <View style={{ flex: 1 }}>
                      <Txt variant="strong" numberOfLines={1}>
                        {nameOf.get(x.exerciseId) ?? x.exerciseId}
                      </Txt>
                      <Txt variant="small" tone="muted" tabular>
                        {x.minutes} {tc("unit.min")}
                        {x.distanceKm ? ` · ${x.distanceKm} ${tc("unit.km")}` : ""}
                        {x.kcal ? ` · ${t("aboutKcal", { n: x.kcal })}` : ""}
                      </Txt>
                    </View>
                    <IconButton
                      icon={Trash2}
                      label={t("deleteCardio")}
                      variant="plain"
                      color={c.mutedForeground}
                      onPress={async () => {
                        const r = await api(`/cardio/${x.id}`, { method: "DELETE" });
                        if (r.ok) void refresh();
                      }}
                    />
                  </View>
                </View>
              ))}
              {cardioDay.length === 0 ? (
                <Txt variant="small" tone="muted" style={{ paddingVertical: 8 }}>
                  {t("noCardio")}
                </Txt>
              ) : null}
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("last14")}</SectionTitle>
            <View style={{ flexDirection: "row", marginTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Txt variant="caption" tone="muted" style={{ flex: 1.5 }}>
                {t("day")}
              </Txt>
              <Txt variant="caption" tone="muted" style={{ flex: 1, textAlign: "right" }}>
                {tc("unit.kcal")}
              </Txt>
              <View style={{ flex: 0.9, alignItems: "flex-end" }} accessibilityLabel={t("protein")}>
                <Text style={{ fontFamily: FONT.semibold, fontSize: 12.5, color: c.mutedForeground }}>{tc("unit.g")}</Text>
              </View>
              <View style={{ flex: 1, alignItems: "flex-end" }} accessibilityLabel={t("steps")}>
                <Footprints size={14} color={c.mutedForeground} />
              </View>
              <View style={{ flex: 0.7, alignItems: "flex-end" }} accessibilityLabel={t("water")}>
                <Droplets size={14} color={c.mutedForeground} />
              </View>
              <View style={{ flex: 0.7, alignItems: "flex-end" }} accessibilityLabel={t("sleep")}>
                <Moon size={14} color={c.mutedForeground} />
              </View>
              <Txt variant="caption" tone="muted" style={{ flex: 1, textAlign: "right" }}>
                {units.label}
              </Txt>
            </View>
            {days.map((d) => {
              const r: Partial<DailyRow> = byDate.get(d) ?? {};
              const w = weights.find((x) => x.date === d)?.weightKg;
              const over = r.kcal !== undefined && r.kcal !== null && r.kcal > targets.kcal + 100;
              const cell = { flex: 1, textAlign: "right" as const };
              return (
                <View key={d} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <Txt variant="caption" style={{ flex: 1.5 }} numberOfLines={1}>
                    {weekdayLabel(d, lang, true)} {fmtDay(d, lang)}
                  </Txt>
                  <Txt variant="caption" tabular style={[cell, over ? { color: c.warn, fontFamily: FONT.extrabold } : null]}>
                    {r.kcal ?? "-"}
                  </Txt>
                  <Txt variant="caption" tabular style={[cell, { flex: 0.9 }]}>
                    {r.proteinG ?? "-"}
                  </Txt>
                  <Txt variant="caption" tabular style={cell}>
                    {r.steps ? `${(r.steps / 1000).toFixed(1)}k` : "-"}
                  </Txt>
                  <Txt variant="caption" tabular style={[cell, { flex: 0.7 }]}>
                    {r.waterMl ? (r.waterMl / 1000).toFixed(1) : "-"}
                  </Txt>
                  <Txt variant="caption" tabular style={[cell, { flex: 0.7 }]}>
                    {r.sleepMin ? (r.sleepMin / 60).toFixed(1) : "-"}
                  </Txt>
                  <Txt variant="caption" tabular style={cell}>
                    {w ? units.toDisplay(w).toFixed(1) : "-"}
                  </Txt>
                </View>
              );
            })}
          </Card>
        </Stagger>
      </View>

      <CardioSheet
        open={addingCardio}
        onClose={() => setAddingCardio(false)}
        options={cardioOptions}
        date={date}
        weightKg={sevenDayAverage(weights, date) ?? kg}
        onSaved={() => {
          setAddingCardio(false);
          void refresh();
        }}
      />
    </Screen>
  );
}

function CardioSheet({
  open,
  onClose,
  options,
  date,
  weightKg,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  options: { id: string; name: string }[];
  date: ISODate;
  weightKg: number;
  onSaved: () => void;
}) {
  const { c } = useTheme();
  const t = useT(caloriesDict);
  const tc = useT(common);
  const { lang } = useLang();
  const units = useUnits();
  const [exerciseId, setExerciseId] = useState(options[0]?.id ?? "");
  const [minutes, setMinutes] = useState(20);
  const [distance, setDistance] = useState(0);
  const [incline, setIncline] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const kcal = cardioKcal(metFor(exerciseId), weightKg, minutes);
  return (
    <Sheet open={open} onClose={onClose} title={t("addCardio")} description={t("forDate", { date: fmtDay(date, lang, true) })}>
      <View style={{ gap: 18 }}>
        <Field label={t("activity")}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            {options.map((o) => (
              <Chip key={o.id} label={o.name} active={o.id === exerciseId} onPress={() => setExerciseId(o.id)} />
            ))}
          </View>
        </Field>
        <Field label={t("minutes")}>
          <Stepper value={minutes} onChange={setMinutes} step={5} min={1} max={600} decimals={0} label={t("minutes")} />
        </Field>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label={t("distanceField")}>
              <Stepper size="sm" value={distance} onChange={setDistance} step={0.5} min={0} max={200} decimals={1} label={t("distance")} />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("inclineField")}>
              <Stepper size="sm" value={incline} onChange={setIncline} step={1} min={0} max={30} decimals={0} label={t("incline")} />
            </Field>
          </View>
        </View>
        <Field label={t("speedField")}>
          <Stepper value={speed} onChange={setSpeed} step={0.5} min={0} max={30} decimals={1} label={t("speed")} />
        </Field>
        <View style={{ backgroundColor: c.soft, borderRadius: RADIUS.lg, padding: 14 }}>
          <Txt variant="small">{t("cardioEst", { kcal: `${kcal} ${tc("unit.kcal")}`, weight: `${units.w(weightKg)} ${units.label}` })}</Txt>
        </View>
        {error ? (
          <Txt variant="smallStrong" tone="danger">
            {error}
          </Txt>
        ) : null}
        <Button
          label={t("saveCardio")}
          size="lg"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const r = await api("/cardio", {
              body: { date, exerciseId, minutes: Math.round(minutes), distanceKm: distance || null, inclinePct: incline || null, speedKmh: speed || null, kcal, note: null },
            });
            setBusy(false);
            if (r.ok) onSaved();
            else if (r.status !== 402) setError(r.error === "offline" ? t("offline") : t("failed"));
          }}
        />
      </View>
    </Sheet>
  );
}
