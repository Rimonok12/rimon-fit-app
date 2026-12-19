/** History: every workout grouped by training week (Saturday to Friday). */
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useMemo } from "react";
import { View } from "react-native";
import { Text } from "@/ui/text";
import { useData, useApp, usePlan } from "@/data/store";
import { history as historyDict } from "@/i18n/dict/history";
import { fmtDay, weekdayLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { weekStart } from "@/shared/dates";
import { dayNumber } from "@/shared/rotation";
import { sessionList, type SessionListItem } from "@/logic/views";
import { useDayLabel, useUnits } from "@/features/app-hooks";
import { LoadingScreen } from "@/features/loading";
import { ProLock } from "@/features/pro";
import { Card, Divider, Press, Stagger, Txt } from "@/ui/kit";
import { Screen, SyncBadge } from "@/ui/screen";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function HistoryTab() {
  const data = useData();
  const { c } = useTheme();
  const t = useT(historyDict);
  const { lang } = useLang();
  const dayLabel = useDayLabel();
  const units = useUnits();
  const plan = usePlan();
  const locked = useApp((s) => s.snapshot?.locked ?? []);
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
  const days = data.snapshot.split.days.map((d) => d.key);
  const olderHeld = !plan.entitlements.full_history && locked.some((l) => l.startsWith("history_before_"));
  return (
    <Screen title={t("title")} subtitle={t("logged", { n: done })} right={<SyncBadge />}>
      {sessions.length === 0 ? (
        <Card>
          <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 12 }}>
            {t("empty")}
          </Txt>
        </Card>
      ) : (
        <View style={{ gap: 22 }}>
          {weeks.map(([wk, list], i) => (
            <Stagger key={wk} index={i}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, paddingHorizontal: 4 }}>
                <Txt variant="smallStrong" tone="muted">
                  {t("weekOf", { date: fmtDay(wk, lang, true) })}
                </Txt>
                <Txt variant="caption" tone="muted" tabular>
                  {t("weekTotals", { sets: list.reduce((n, s) => n + s.hardSets, 0), t: (list.reduce((n, s) => n + s.volumeKg, 0) / 1000).toFixed(1) })}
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
                      accessibilityLabel={`${dayLabel(s.dayType)}, ${t("itemMeta", { date: `${weekdayLabel(s.date, lang)} ${fmtDay(s.date, lang)}`, ex: s.exercises, sets: s.hardSets })}`}
                      testID="history-item"
                      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 72 }}
                    >
                      <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: s.status === "active" ? c.primary : c.muted, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: s.status === "active" ? c.primaryForeground : c.foreground }}>
                          {dayNumber(s.dayType, days) || ""}
                          {s.variant}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt variant="strong" numberOfLines={1}>
                          {dayLabel(s.dayType)}
                        </Txt>
                        <Txt variant="small" tone="muted" numberOfLines={1}>
                          {t("itemMeta", { date: `${weekdayLabel(s.date, lang, true)} ${fmtDay(s.date, lang)}`, ex: s.exercises, sets: s.hardSets })}
                          {s.status === "active" ? ` · ${t("inProgress")}` : ""}
                        </Txt>
                      </View>
                      <Txt variant="smallStrong" tabular>
                        {Math.round(units.toDisplay(s.volumeKg)).toLocaleString("en-US")} {units.label}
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
      {olderHeld ? (
        <Stagger index={weeks.length + 1} style={{ marginTop: 22 }}>
          <ProLock title={t("lockedOlder")} body={t("lockedOlderBody")} feature="full_history" />
        </Stagger>
      ) : null}
    </Screen>
  );
}
