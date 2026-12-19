/**
 * Your split: the current split and its days, ready-made presets (free; a
 * switch restarts the rotation at day 1 today, so it asks first), rest
 * weekdays (free) and the custom split builder (Pro). Saved with PUT
 * /api/v1/split, then a fresh snapshot.
 */
import { router } from "expo-router";
import { Check, LayoutList, Plus, RotateCcw, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { TextInput, View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { openUpgrade, refresh, useCan, useData } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { split as splitDict } from "@/i18n/dict/split";
import { dayTypeLabel, groupLabel, weekdayByIndex } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { VOLUME_GROUPS, type VolumeGroup } from "@/shared/muscles";
import { PRESET_ORDER, PRESETS, type PresetId, type Split } from "@/shared/split";
import { LoadingScreen } from "@/features/loading";
import { ProBadge } from "@/features/pro";
import { ConfirmSheet } from "@/features/workout/sheets";
import { Button, Card, Press, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { Text } from "@/ui/text";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const WEEK = [6, 0, 1, 2, 3, 4, 5];
type CustomDay = { key?: string; name: string; muscles: VolumeGroup[] };

export default function SplitScreen() {
  const data = useData();
  if (!data) return <LoadingScreen />;
  return <Builder key={JSON.stringify(data.snapshot.split) + data.snapshot.restDays.join()} split={data.snapshot.split} restDays={data.snapshot.restDays} />;
}

function Builder({ split, restDays }: { split: Split; restDays: number[] }) {
  const { c, dark } = useTheme();
  const t = useT(splitDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang } = useLang();
  const canCustom = useCan("custom_split");
  const [rest, setRest] = useState(restDays);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ where: string; ok: boolean } | null>(null);
  const [confirm, setConfirm] = useState<Exclude<PresetId, "custom"> | "custom" | null>(null);
  const [days, setDays] = useState<CustomDay[]>(() => (split.preset === "custom" ? split.days.map((d) => ({ key: d.key, name: d.name ?? "", muscles: d.muscles })) : [{ name: "", muscles: [] }]));

  const put = async (where: string, body: unknown) => {
    setBusy(where);
    setStatus(null);
    const r = await api("/split", { method: "PUT", body });
    setBusy(null);
    setStatus({ where, ok: r.ok });
    if (r.ok) {
      haptics.success();
      await refresh();
    } else if (r.status !== 402) haptics.error();
  };

  const toggleRest = (d: number) => setRest((l) => (l.includes(d) ? l.filter((x) => x !== d) : l.length >= 6 ? l : [...l, d].sort((a, b) => a - b)));
  const restChanged = rest.join() !== restDays.join();
  const customValid = days.length > 0 && days.every((d) => d.name.trim().length > 0 && d.muscles.length > 0);
  const saveCustom = () => put("custom", { custom: { days: days.map((d) => ({ ...(d.key ? { key: d.key } : {}), name: d.name.trim(), muscles: d.muscles })) } });

  let i = 0;
  return (
    <Screen title={t("title")} subtitle={t("subtitle")} back tabs={false}>
      <View style={{ gap: 22 }}>
        <Stagger index={i++}>
          <Card>
            <Txt variant="label" tone="muted">
              {t("current")}
            </Txt>
            <Txt variant="title" style={{ marginTop: 4 }} testID="split-current">
              {tc(`preset.${split.preset}`)}
            </Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
              {split.days.map((d, n) => (
                <View key={d.key} style={{ borderRadius: RADIUS.pill, backgroundColor: c.muted, paddingHorizontal: 11, paddingVertical: 6 }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.foreground }}>
                    {n + 1}. {dayTypeLabel(d.key, split, lang)}
                  </Text>
                </View>
              ))}
            </View>
            <Button label={t("templates")} icon={LayoutList} variant="secondary" size="sm" style={{ alignSelf: "flex-start", marginTop: 14 }} onPress={() => router.push("/templates")} />
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Txt variant="label" tone="muted">
            {t("presets")}
          </Txt>
          <Txt variant="small" tone="muted" style={{ marginTop: 4, marginBottom: 12 }}>
            {t("switchNote")}
          </Txt>
          <View style={{ gap: 12 }}>
            {PRESET_ORDER.map((p) => {
              const active = split.preset === p;
              return (
                <Card key={p} style={active ? { borderColor: c.primary, borderWidth: 2 } : undefined}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt variant="h3">{tc(`preset.${p}`)}</Txt>
                      <Txt variant="small" tone="muted" style={{ marginTop: 2 }}>
                        {tc(`preset.${p}.about`)}
                      </Txt>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                        {PRESETS[p].days.map((d, n) => (
                          <View key={d.key} style={{ borderRadius: RADIUS.pill, backgroundColor: c.soft, paddingHorizontal: 9, paddingVertical: 4 }}>
                            <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: c.foreground }}>
                              {n + 1}. {tc(`day.${d.key}` as "day.push")}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                    {active ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 36, borderRadius: RADIUS.pill, backgroundColor: c.primary, paddingHorizontal: 12 }}>
                        <Check size={14} color={c.primaryForeground} strokeWidth={3} />
                        <Text style={{ fontFamily: FONT.bold, fontSize: 12.5, color: c.primaryForeground }}>{t("inUse")}</Text>
                      </View>
                    ) : (
                      <Button label={t("use")} size="sm" variant="secondary" disabled={busy !== null} onPress={() => setConfirm(p)} testID={`use-${p}`} />
                    )}
                  </View>
                  {status?.where === `preset:${p}` && !status.ok ? (
                    <Txt variant="smallStrong" tone="danger" style={{ marginTop: 8 }}>
                      {t("failed")}
                    </Txt>
                  ) : null}
                </Card>
              );
            })}
          </View>
        </Stagger>

        <Stagger index={i++}>
          <Txt variant="label" tone="muted">
            {t("restTitle")}
          </Txt>
          <Txt variant="small" tone="muted" style={{ marginTop: 4, marginBottom: 12 }}>
            {t("restHint")} {tn("split.restWarn")}
          </Txt>
          <Card>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {WEEK.map((d) => {
                const on = rest.includes(d);
                const lastTraining = !on && rest.length >= 6;
                return (
                  <Press
                    key={d}
                    haptic="tick"
                    disabled={lastTraining}
                    onPress={() => toggleRest(d)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled: lastTraining }}
                    accessibilityLabel={weekdayByIndex(d, lang)}
                    testID={`split-rest-${d}`}
                    style={{ flex: 1, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? c.foreground : c.border, backgroundColor: on ? c.foreground : c.card }}
                  >
                    <Text style={{ fontFamily: FONT.bold, fontSize: 12.5, color: on ? c.background : c.foreground }} numberOfLines={1}>
                      {weekdayByIndex(d, lang, true)}
                    </Text>
                  </Press>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
              <Button label={t("saveRest")} disabled={busy !== null || !restChanged} busy={busy === "rest"} onPress={() => void put("rest", { restDays: rest })} testID="save-rest" />
              {restChanged ? <Button label={tc("act.reset")} icon={RotateCcw} variant="ghost" size="sm" onPress={() => setRest(restDays)} /> : null}
              {status?.where === "rest" ? (
                <Txt variant="smallStrong" tone={status.ok ? "ink" : "danger"}>
                  {status.ok ? t("saved") : t("failed")}
                </Txt>
              ) : null}
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Txt variant="label" tone="muted">
              {t("customTitle")}
            </Txt>
            <ProBadge />
          </View>
          <Txt variant="small" tone="muted" style={{ marginTop: 4, marginBottom: 12 }}>
            {t("customHint")}
          </Txt>
          {!canCustom ? (
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }} testID="pro-lock">
                <Txt variant="strong">{t("lockedTitle")}</Txt>
                <Txt variant="small" tone="muted" style={{ marginTop: 2 }}>
                  {t("lockedBody")}
                </Txt>
              </View>
              <Button label={tc("act.upgrade")} size="sm" onPress={() => openUpgrade("custom_split")} testID="custom-upgrade" />
            </Card>
          ) : (
            <View style={{ gap: 12 }}>
              {days.map((d, n) => (
                <Card key={n}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: FONT.extrabold, fontSize: 14, color: c.foreground }}>{n + 1}</Text>
                    </View>
                    <TextInput
                      value={d.name}
                      maxLength={32}
                      placeholder={t("dayNamePlaceholder")}
                      placeholderTextColor={c.mutedForeground}
                      accessibilityLabel={t("dayName", { n: n + 1 })}
                      onChangeText={(v) => setDays((l) => l.map((x, k) => (k === n ? { ...x, name: v } : x)))}
                      selectionColor={c.ink}
                      testID={`custom-day-${n}`}
                      style={{ flex: 1, height: 50, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: c.input, backgroundColor: dark ? c.soft : c.card, paddingHorizontal: 14, fontFamily: FONT.semibold, fontSize: 16, color: c.foreground }}
                    />
                    <Press
                      haptic="tick"
                      disabled={days.length <= 1}
                      onPress={() => setDays((l) => l.filter((_, k) => k !== n))}
                      accessibilityRole="button"
                      accessibilityLabel={t("removeDay", { n: n + 1 })}
                      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.dangerSoft, alignItems: "center", justifyContent: "center" }}
                    >
                      <Trash2 size={17} color={c.danger} />
                    </Press>
                  </View>
                  <Txt variant="caption" tone="muted" style={{ marginTop: 12, marginBottom: 8 }}>
                    {t("muscles")}
                  </Txt>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                    {VOLUME_GROUPS.map((g) => {
                      const on = d.muscles.includes(g);
                      return (
                        <Press
                          key={g}
                          haptic="tick"
                          onPress={() => setDays((l) => l.map((x, k) => (k === n ? { ...x, muscles: on ? x.muscles.filter((m) => m !== g) : [...x.muscles, g] } : x)))}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={groupLabel(g, lang)}
                          style={{ height: 40, borderRadius: RADIUS.pill, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.foreground : c.muted }}
                        >
                          <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: on ? c.background : c.mutedForeground }}>{groupLabel(g, lang)}</Text>
                        </Press>
                      );
                    })}
                  </View>
                </Card>
              ))}
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                <Button label={t("addDay")} icon={Plus} variant="outline" disabled={days.length >= 7} onPress={() => setDays((l) => [...l, { name: "", muscles: [] }])} />
                <Button label={t("saveCustom")} disabled={!customValid || busy !== null} busy={busy === "custom"} onPress={() => setConfirm("custom")} testID="save-custom" />
                {status?.where === "custom" ? (
                  <Txt variant="smallStrong" tone={status.ok ? "ink" : "danger"}>
                    {status.ok ? t("saved") : t("failed")}
                  </Txt>
                ) : null}
              </View>
            </View>
          )}
        </Stagger>
      </View>

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "custom" ? tn("split.customSaveTitle") : confirm ? tn("split.useTitle", { name: tc(`preset.${confirm}`) }) : ""}
        description={t("switchNote")}
        confirm={tn("split.useConfirm")}
        onConfirm={() => {
          const target = confirm;
          setConfirm(null);
          if (target === "custom") void saveCustom();
          else if (target) void put(`preset:${target}`, { preset: target });
        }}
      />
    </Screen>
  );
}
