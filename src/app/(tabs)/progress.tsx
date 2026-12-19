/**
 * Progress: weekly summary and body-weight log for everyone; with Pro the
 * weight trend, weekly hard sets per muscle, e1RM, records, consistency and
 * measurements (same split as the web Progress page).
 */
import { router } from "expo-router";
import { ChevronRight, Trophy } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useData, usePlan } from "@/data/store";
import { progress as progressDict } from "@/i18n/dict/progress";
import { native } from "@/i18n/native";
import { fmtDay, weekdayByIndex, weekdayLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { addDays } from "@/shared/dates";
import { progressView } from "@/logic/views";
import type { MeasureKey } from "@/logic/snapshot";
import { useUnits } from "@/features/app-hooks";
import { LoadingScreen } from "@/features/loading";
import { ProLock } from "@/features/pro";
import { Heatmap, LineChart, VolumeBars } from "@/ui/graphics";
import { Card, Chip, Divider, Press, SectionTitle, Segmented, Stagger, Stat, Txt } from "@/ui/kit";
import { Screen, SyncBadge } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

type Range = "30" | "90" | "365" | "all";
const M_KEYS: MeasureKey[] = ["waistCm", "chestCm", "armsCm", "thighsCm", "neckCm", "hipsCm"];

export default function ProgressTab() {
  const data = useData();
  const { c } = useTheme();
  const t = useT(progressDict);
  const tn = useT(native);
  const { lang } = useLang();
  const units = useUnits();
  const plan = usePlan();
  const p = useMemo(() => (data ? progressView(data) : null), [data]);
  const [range, setRange] = useState<Range>("90");
  const [lift, setLift] = useState<string | null>(null);
  const [week, setWeek] = useState<"this" | "last" | null>(null);
  const [mKey, setMKey] = useState<MeasureKey>("waistCm");
  const [allPrs, setAllPrs] = useState(false);
  if (!p || !data) return <LoadingScreen />;

  const can = plan.entitlements;
  const disp = (kg: number) => (units.unit === "kg" ? kg : units.toDisplay(kg));
  const one = (kg: number) => disp(kg).toFixed(1);
  const restDays = data.snapshot.restDays;
  const restText =
    restDays.length === 0
      ? t("rest.none")
      : restDays.length === 1
        ? t("rest.one", { day: weekdayByIndex(restDays[0]!, lang) })
        : t("rest.many", { days: restDays.map((d) => weekdayByIndex(d, lang, true)).join(", ") });

  const lifts = [...p.prs.filter((r) => (p.series[r.exerciseId]?.length ?? 0) > 0)].sort((a, b) => b.sessions - a.sessions || b.e1rm - a.e1rm);
  const liftId = lift ?? lifts[0]?.exerciseId ?? "";
  const thisWeekEmpty = Object.values(p.volume.current).every((v) => v === 0);
  const wk = week ?? (thisWeekEmpty ? "last" : "this");
  const toUnits = <T extends { value: number; raw?: number }>(list: T[]) => (units.unit === "kg" ? list : list.map((x) => ({ ...x, value: units.toDisplay(x.value), raw: x.raw === undefined ? undefined : units.toDisplay(x.raw) })));
  const weights = toUnits(range === "all" ? p.weights : p.weights.filter((w) => w.date >= addDays(p.today, -Number(range))));
  const mSeries = p.measurements.filter((m) => m[mKey] !== null).map((m) => ({ date: m.date, value: m[mKey] as number }));
  const prs = allPrs ? p.prs : p.prs.slice(0, 8);
  const changeText = p.avgChange !== null ? t("tile.change", { v: `${p.avgChange > 0 ? "+" : ""}${disp(p.avgChange)} ${units.label}` }) : t("tile.noTrend");
  let i = 0;

  return (
    <Screen title={t("title")} subtitle={t("subtitle", { n: p.workouts.total, s: p.streak.current, b: p.streak.best })} right={<SyncBadge />}>
      {can.charts ? (
        <Stagger index={i++}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label={t("tile.weight")} value={p.avgNow !== null ? `${one(p.avgNow)} ${units.label}` : "-"} sub={changeText} style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }} />
            <Stat
              label={t("thisWeek")}
              value={p.workouts.thisWeek === 1 ? t("tile.weekValueOne") : t("tile.weekValue", { n: p.workouts.thisWeek })}
              sub={restText}
              style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }}
            />
            <Stat label={t("tile.streak")} value={t("tile.streakValue", { n: p.streak.current })} sub={t("tile.best", { n: p.streak.best })} style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }} />
            <Stat
              label={t("tile.whtr")}
              value={p.whtr !== null ? p.whtr.toFixed(2) : "-"}
              sub={p.whtr !== null ? (p.whtr < 0.5 ? t("tile.whtrOk") : t("tile.whtrAim")) : t("tile.whtrNone")}
              style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }}
            />
          </View>
        </Stagger>
      ) : (
        <Stagger index={i++}>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 }} testID="week-summary">
              <SectionTitle>{t("thisWeek")}</SectionTitle>
              <Txt variant="caption" tone="muted">
                {t("week.of", { date: fmtDay(p.week.start, lang) })}
              </Txt>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
              <Stat label={t("week.workouts")} value={String(p.workouts.thisWeek)} sub={restText} style={{ width: "48%", flexGrow: 1 }} />
              <Stat label={t("week.sets")} value={String(p.week.hardSets)} style={{ width: "48%", flexGrow: 1 }} />
              <Stat label={t("week.volume")} value={t("week.volumeValue", { t: (p.week.volumeKg / 1000).toFixed(1) })} style={{ width: "48%", flexGrow: 1 }} />
              <Stat label={t("week.streak")} value={t("tile.streakValue", { n: p.streak.current })} sub={t("tile.best", { n: p.streak.best })} style={{ width: "48%", flexGrow: 1 }} />
            </View>
          </Card>
        </Stagger>
      )}

      <View style={{ gap: 14, marginTop: 14 }}>
        <Stagger index={i++}>
          {can.charts ? (
            <Card>
              <SectionTitle>{t("chart.weight")}</SectionTitle>
              <Segmented
                label={t("range")}
                size="sm"
                style={{ marginTop: 12, marginBottom: 14 }}
                value={range}
                onChange={setRange}
                options={[
                  { value: "30", label: t("range.30") },
                  { value: "90", label: t("range.90") },
                  { value: "365", label: t("range.365") },
                  { value: "all", label: t("range.all") },
                ]}
              />
              <LineChart points={weights} unit={units.label} label={t("weightTrend")} valueLabel={t("avg7")} rawLabel={t("weighIn")} />
            </Card>
          ) : (
            <Card>
              <SectionTitle>{t("log.title")}</SectionTitle>
              <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
                <View style={{ flexShrink: 1 }}>
                  <Txt variant="caption" tone="muted">
                    {t("log.avg")}
                  </Txt>
                  <Txt variant="title" tabular>
                    {p.avgNow !== null ? `${one(p.avgNow)} ${units.label}` : "-"}
                  </Txt>
                </View>
                <Txt variant="caption" tone="muted" style={{ textAlign: "right", flexShrink: 1 }}>
                  {changeText}
                </Txt>
              </View>
              {p.weighIns.length ? (
                <View style={{ marginTop: 14 }} testID="weigh-in-log">
                  <Txt variant="caption" tone="muted">
                    {t("log.recent")}
                  </Txt>
                  {p.weighIns.map((w, j) => (
                    <View key={w.date}>
                      {j ? <Divider /> : null}
                      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 10 }}>
                        <Txt variant="small" tone="muted">
                          {weekdayLabel(w.date, lang, true)} {fmtDay(w.date, lang)}
                        </Txt>
                        <Txt variant="smallStrong" tabular>
                          {units.w(w.weightKg)} {units.label}
                        </Txt>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <Txt variant="small" tone="muted" style={{ marginTop: 14, backgroundColor: c.soft, borderRadius: 14, padding: 12 }}>
                  {t("log.empty")}
                </Txt>
              )}
            </Card>
          )}
        </Stagger>

        {can.muscle_volume ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle>{t("hardSets")}</SectionTitle>
              <Segmented
                label={t("week")}
                size="sm"
                style={{ marginTop: 12, marginBottom: 14 }}
                value={wk}
                onChange={setWeek}
                options={[
                  { value: "this", label: t("thisWeek") },
                  { value: "last", label: t("lastWeek") },
                ]}
              />
              <VolumeBars sets={wk === "this" ? p.volume.current : p.volume.last} previous={wk === "this" ? p.volume.last : p.volume.before} />
            </Card>
          </Stagger>
        ) : null}

        {can.charts ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle>{t("e1rmTitle")}</SectionTitle>
              {lifts.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} style={{ marginTop: 12, marginBottom: 14, marginHorizontal: -18 }}>
                  <View style={{ width: 11 }} />
                  {lifts.slice(0, 12).map((l) => (
                    <Chip key={l.exerciseId} label={l.name} active={l.exerciseId === liftId} onPress={() => setLift(l.exerciseId)} />
                  ))}
                  <View style={{ width: 11 }} />
                </ScrollView>
              ) : (
                <View style={{ height: 12 }} />
              )}
              <LineChart points={toUnits(p.series[liftId] ?? [])} unit={units.label} label={t("e1rmLabel")} valueLabel={t("e1rm")} />
            </Card>
          </Stagger>
        ) : null}

        {can.records ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle icon={Trophy}>{t("records")}</SectionTitle>
              {p.prs.length === 0 ? (
                <Txt variant="small" tone="muted" style={{ marginTop: 10 }}>
                  {t("noRecords")}
                </Txt>
              ) : (
                <View style={{ marginTop: 8 }} testID="pr-list">
                  {prs.map((r, j) => (
                    <View key={r.exerciseId}>
                      {j ? <Divider /> : null}
                      <Press
                        onPress={() => router.push(`/library/${r.exerciseId}`)}
                        scaleTo={0.98}
                        accessibilityRole="button"
                        accessibilityLabel={`${r.name}: ${t("pr.e1rm")} ${one(r.e1rm)} ${units.label}${r.date ? `, ${fmtDay(r.date, lang, true)}` : ""}`}
                        style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, minHeight: 60 }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Txt variant="strong" numberOfLines={1}>
                            {r.name}
                          </Txt>
                          <Txt variant="small" tone="muted" numberOfLines={1} tabular>
                            {r.set ? `${units.w(r.set.weightKg)} × ${r.set.reps}` : "-"} · {t("pr.heaviest")} {units.w(r.heaviest)} {units.label}
                            {r.date ? ` · ${fmtDay(r.date, lang)}` : ""}
                          </Txt>
                        </View>
                        <View style={{ alignItems: "flex-end" }}>
                          <Txt variant="h3" tabular>
                            {one(r.e1rm)}
                          </Txt>
                          <Txt variant="caption" tone="muted">
                            {t("pr.e1rm")} {units.label}
                          </Txt>
                        </View>
                        <ChevronRight size={16} color={c.mutedForeground} />
                      </Press>
                    </View>
                  ))}
                  {p.prs.length > 8 ? (
                    <Press onPress={() => setAllPrs((v) => !v)} accessibilityRole="button" testID="pr-toggle" style={{ paddingVertical: 12, alignItems: "center", minHeight: 48 }}>
                      <Txt variant="smallStrong" tone="ink">
                        {allPrs ? tn("pr.fewer") : tn("pr.all", { n: p.prs.length })}
                      </Txt>
                    </Press>
                  ) : null}
                </View>
              )}
            </Card>
          </Stagger>
        ) : null}

        {can.charts ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle>{t("consistency")}</SectionTitle>
              <View style={{ marginTop: 14 }}>
                <Heatmap cells={p.heat} today={p.today} />
              </View>
              <View style={{ marginTop: 22 }}>
                <SectionTitle>{t("tonnage")}</SectionTitle>
                <View style={{ marginTop: 10 }}>
                  <LineChart points={p.tonnage} unit={t("unitT")} label={t("tonnageLabel")} valueLabel={t("volume")} height={150} zeroBased decimals={2} />
                </View>
              </View>
            </Card>
          </Stagger>
        ) : null}

        {can.measurements ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle
                right={
                  <Press onPress={() => router.push("/body")} accessibilityRole="button" style={{ paddingVertical: 8, minHeight: 44, justifyContent: "center" }}>
                    <Txt variant="smallStrong" tone="ink">
                      {t("logMeasurements")}
                    </Txt>
                  </Press>
                }
              >
                {t("measurements")}
              </SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} style={{ marginTop: 10, marginBottom: 14 }}>
                {M_KEYS.map((k) => (
                  <Chip key={k} label={t(`m.${k}`)} active={k === mKey} onPress={() => setMKey(k)} />
                ))}
              </ScrollView>
              <LineChart points={mSeries} unit="cm" label={t("measurementOf", { m: t(`m.${mKey}`) })} valueLabel={t(`m.${mKey}`)} height={160} />
            </Card>
          </Stagger>
        ) : null}

        {!can.charts && !can.records ? (
          <Stagger index={i++}>
            <ProLock title={t("lock.charts")} body={t("lock.chartsBody")} feature="charts" />
          </Stagger>
        ) : null}
        {!can.muscle_volume ? (
          <Stagger index={i++}>
            <ProLock title={t("lock.volume")} body={t("lock.volumeBody")} feature="muscle_volume" />
          </Stagger>
        ) : null}
      </View>
    </Screen>
  );
}
