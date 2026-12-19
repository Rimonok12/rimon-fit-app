/** History: every workout grouped by training week (Saturday to Friday). */
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { useData } from "@/data/store";
import { formatDay, weekStart, weekdayName } from "@/shared/dates";
import { DAY_LABELS, dayNumber } from "@/shared/rotation";
import { sessionList, type SessionListItem } from "@/logic/views";
import { LoadingScreen } from "@/features/loading";
import { Card, Divider, Press, Stagger, Txt } from "@/ui/kit";
import { Screen, SyncBadge } from "@/ui/screen";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function HistoryTab() {
  const data = useData();
  const { c } = useTheme();
  const sessions = useMemo(() => (data ? sessionList(data.sessions).slice(0, 200) : []), [data]);
  const weeks = useMemo(() => {
    const m = new Map<string, SessionListItem[]>();
    for (const s of sessions) {
      const k = weekStart(s.date);
      (m.get(k) ?? m.set(k, []).get(k)!).push(s);
    }
    return [...m.entries()];
  }, [sessions]);
  if (!data) return <LoadingScreen />;
  const done = sessions.filter((s) => s.status === "done").length;
  return (
    <Screen title="History" subtitle={`${done} ${done === 1 ? "workout" : "workouts"} logged`} right={<SyncBadge />}>
      {sessions.length === 0 ? (
        <Card>
          <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 12 }}>
            No workouts yet. Your first one shows up here.
          </Txt>
        </Card>
      ) : (
        <View style={{ gap: 22 }}>
          {weeks.map(([wk, list], i) => (
            <Stagger key={wk} index={i}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, paddingHorizontal: 4 }}>
                <Txt variant="smallStrong" tone="muted">
                  Week of {formatDay(wk, true)}
                </Txt>
                <Txt variant="caption" tone="muted" tabular>
                  {list.reduce((n, s) => n + s.hardSets, 0)} sets · {(list.reduce((n, s) => n + s.volumeKg, 0) / 1000).toFixed(1)} t
                </Txt>
              </View>
              <Card padded={false}>
                {list.map((s, j) => (
                  <View key={s.id}>
                    {j ? <Divider inset={76} /> : null}
                    <Press
                      onPress={() => router.push(`/session/${s.id}`)}
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`${DAY_LABELS[s.dayType]}, ${weekdayName(s.date)} ${formatDay(s.date)}, ${s.hardSets} sets`}
                      testID="history-item"
                      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 72 }}
                    >
                      <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: s.status === "active" ? c.primary : c.muted, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: s.status === "active" ? c.primaryForeground : c.foreground }}>
                          {dayNumber(s.dayType)}
                          {s.variant}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt variant="strong" numberOfLines={1}>
                          {DAY_LABELS[s.dayType]}
                        </Txt>
                        <Txt variant="small" tone="muted" numberOfLines={1}>
                          {weekdayName(s.date, true)} {formatDay(s.date)} · {s.exercises} exercises · {s.hardSets} sets{s.status === "active" ? " · in progress" : ""}
                        </Txt>
                      </View>
                      <Txt variant="smallStrong" tabular>
                        {s.volumeKg.toLocaleString("en-US")} kg
                      </Txt>
                      <ChevronRight size={17} color={c.mutedForeground} />
                    </Press>
                  </View>
                ))}
              </Card>
            </Stagger>
          ))}
        </View>
      )}
    </Screen>
  );
}
