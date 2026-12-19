/** Progress: weight trend, weekly hard sets per muscle, e1RM, records, consistency. */
import { router } from "expo-router";
import { ChevronRight, Trophy } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useData } from "@/data/store";
import { addDays, formatDay } from "@/shared/dates";
import { formatKg } from "@/shared/progression";
import { progressView } from "@/logic/views";
import type { MeasureKey } from "@/logic/snapshot";
import { LoadingScreen } from "@/features/loading";
import { Heatmap, LineChart, VolumeBars } from "@/ui/graphics";
import { Card, Chip, Divider, Press, SectionTitle, Segmented, Stagger, Stat, Txt } from "@/ui/kit";
import { Screen, SyncBadge } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

type Range = "30" | "90" | "365" | "all";
const M_LABELS: Record<MeasureKey, string> = { waistCm: "Waist", chestCm: "Chest", armsCm: "Arms", thighsCm: "Thighs", neckCm: "Neck", hipsCm: "Hips" };

export default function ProgressTab() {
  const data = useData();
  const { c } = useTheme();
  const p = useMemo(() => (data ? progressView(data) : null), [data]);
  const [range, setRange] = useState<Range>("90");
  const [lift, setLift] = useState<string | null>(null);
  const [week, setWeek] = useState<"this" | "last" | null>(null);
  const [mKey, setMKey] = useState<MeasureKey>("waistCm");
  const [allPrs, setAllPrs] = useState(false);
  if (!p) return <LoadingScreen />;

  const lifts = [...p.prs.filter((r) => (p.series[r.exerciseId]?.length ?? 0) > 0)].sort((a, b) => b.sessions - a.sessions || b.e1rm - a.e1rm);
  const liftId = lift ?? lifts[0]?.exerciseId ?? "";
  const thisWeekEmpty = Object.values(p.volume.current).every((v) => v === 0);
  const wk = week ?? (thisWeekEmpty ? "last" : "this");
  const weights = range === "all" ? p.weights : p.weights.filter((w) => w.date >= addDays(p.today, -Number(range)));
  const mSeries = p.measurements.filter((m) => m[mKey] !== null).map((m) => ({ date: m.date, value: m[mKey] as number }));
  const prs = allPrs ? p.prs : p.prs.slice(0, 8);
  let i = 0;

  return (
    <Screen title="Progress" subtitle={`${p.workouts.total} workouts · ${p.streak.current} day streak (best ${p.streak.best})`} right={<SyncBadge />}>
      <Stagger index={i++}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Stat
            label="Body weight (7-day)"
            value={p.avgNow !== null ? `${p.avgNow.toFixed(1)} kg` : "-"}
            sub={p.avgChange !== null ? `${p.avgChange > 0 ? "+" : ""}${p.avgChange} kg in 4 weeks` : "Log weigh-ins for a trend"}
            style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }}
          />
          <Stat label="This week" value={`${p.workouts.thisWeek} ${p.workouts.thisWeek === 1 ? "workout" : "workouts"}`} sub="Friday is rest" style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }} />
          <Stat label="Streak" value={`${p.streak.current} days`} sub={`Best ${p.streak.best}`} style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }} />
          <Stat
            label="Waist to height"
            value={p.whtr !== null ? p.whtr.toFixed(2) : "-"}
            sub={p.whtr !== null ? (p.whtr < 0.5 ? "Under 0.5: healthy range" : "Aim for under 0.5") : "Add a waist measurement"}
            style={{ width: "48%", flexGrow: 1, backgroundColor: c.card }}
          />
        </View>
      </Stagger>

      <View style={{ gap: 14, marginTop: 14 }}>
        <Stagger index={i++}>
          <Card>
            <SectionTitle>Body weight</SectionTitle>
            <Segmented
              label="Range"
              size="sm"
              style={{ marginTop: 12, marginBottom: 14 }}
              value={range}
              onChange={setRange}
              options={[
                { value: "30", label: "30d" },
                { value: "90", label: "90d" },
                { value: "365", label: "1y" },
                { value: "all", label: "All" },
              ]}
            />
            <LineChart points={weights} unit="kg" label="Body weight trend" valueLabel="7-day average" rawLabel="weigh-in" />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Hard sets per muscle</SectionTitle>
            <Segmented
              label="Week"
              size="sm"
              style={{ marginTop: 12, marginBottom: 14 }}
              value={wk}
              onChange={setWeek}
              options={[
                { value: "this", label: "This week" },
                { value: "last", label: "Last week" },
              ]}
            />
            <VolumeBars sets={wk === "this" ? p.volume.current : p.volume.last} previous={wk === "this" ? p.volume.last : p.volume.before} />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Estimated 1RM</SectionTitle>
            {lifts.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} style={{ marginTop: 12, marginBottom: 14, marginHorizontal: -18 }} contentInset={{ left: 18 }}>
                <View style={{ width: 11 }} />
                {lifts.slice(0, 12).map((l) => (
                  <Chip key={l.exerciseId} label={l.name} active={l.exerciseId === liftId} onPress={() => setLift(l.exerciseId)} />
                ))}
                <View style={{ width: 11 }} />
              </ScrollView>
            ) : (
              <View style={{ height: 12 }} />
            )}
            <LineChart points={p.series[liftId] ?? []} unit="kg" label="Estimated one-rep max" valueLabel="e1RM" />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle icon={Trophy}>Personal records</SectionTitle>
            {p.prs.length === 0 ? (
              <Txt variant="small" tone="muted" style={{ marginTop: 10 }}>
                Records appear after your first logged sets.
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
                      accessibilityLabel={`${r.name}: e1RM ${r.e1rm.toFixed(1)} kg${r.date ? `, set on ${formatDay(r.date, true)}` : ""}`}
                      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, minHeight: 60 }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt variant="strong" numberOfLines={1}>
                          {r.name}
                        </Txt>
                        <Txt variant="small" tone="muted" numberOfLines={1} tabular>
                          {r.set ? `${formatKg(r.set.weightKg)} × ${r.set.reps}` : "-"} · heaviest {formatKg(r.heaviest)} kg{r.date ? ` · ${formatDay(r.date)}` : ""}
                        </Txt>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Txt variant="h3" tabular>
                          {r.e1rm.toFixed(1)}
                        </Txt>
                        <Txt variant="caption" tone="muted">
                          e1RM kg
                        </Txt>
                      </View>
                      <ChevronRight size={16} color={c.mutedForeground} />
                    </Press>
                  </View>
                ))}
                {p.prs.length > 8 ? (
                  <Press onPress={() => setAllPrs((v) => !v)} accessibilityRole="button" testID="pr-toggle" style={{ paddingVertical: 12, alignItems: "center" }}>
                    <Txt variant="smallStrong" tone="ink">
                      {allPrs ? "Show fewer" : `Show all ${p.prs.length}`}
                    </Txt>
                  </Press>
                ) : null}
              </View>
            )}
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Consistency</SectionTitle>
            <View style={{ marginTop: 14 }}>
              <Heatmap cells={p.heat} today={p.today} />
            </View>
            <View style={{ marginTop: 22 }}>
              <SectionTitle>Weekly volume</SectionTitle>
              <View style={{ marginTop: 10 }}>
                <LineChart points={p.tonnage} unit="t" label="Weekly volume" valueLabel="Volume" height={150} zeroBased decimals={2} />
              </View>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle
              right={
                <Press onPress={() => router.push("/body")} accessibilityRole="button" style={{ paddingVertical: 8 }}>
                  <Txt variant="smallStrong" tone="ink">
                    Log measurements
                  </Txt>
                </Press>
              }
            >
              Measurements
            </SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} style={{ marginTop: 10, marginBottom: 14 }}>
              {(Object.keys(M_LABELS) as MeasureKey[]).map((k) => (
                <Chip key={k} label={M_LABELS[k]} active={k === mKey} onPress={() => setMKey(k)} />
              ))}
            </ScrollView>
            <LineChart points={mSeries} unit="cm" label={`${M_LABELS[mKey]} measurement`} valueLabel={M_LABELS[mKey]} height={160} />
          </Card>
        </Stagger>
      </View>
    </Screen>
  );
}
