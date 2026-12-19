/** Edit one template: order, sets, supersets, add and remove. Saved online, like the web app. */
import { useLocalSearchParams } from "expo-router";
import { ArrowDown, ArrowUp, Check, Link2, Plus, RotateCcw, Trash2 } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Text } from "@/ui/text";
import Animated, { LinearTransition } from "react-native-reanimated";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { refresh, useCan, useData } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { templates as templatesDict } from "@/i18n/dict/templates";
import { muscleLabel } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import type { DayType, Variant } from "@/shared/rotation";
import type { TemplateItem } from "@/shared/templates";
import { useDayLabel } from "@/features/app-hooks";
import { ExercisePickerSheet } from "@/features/exercise-list";
import { LoadingScreen } from "@/features/loading";
import { ProLock } from "@/features/pro";
import { Stepper } from "@/ui/controls";
import { Button, Card, IconButton, Press, Txt } from "@/ui/kit";
import { Centered, Screen } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function TemplateEditorScreen() {
  const { day, variant } = useLocalSearchParams<{ day: string; variant: string }>();
  const data = useData();
  const tn = useT(native);
  if (!data) return <LoadingScreen />;
  const days = data.snapshot.split.days.map((d) => d.key);
  if (!days.includes(day) || (variant !== "A" && variant !== "B")) {
    return (
      <Centered>
        <Txt tone="muted">{tn("tpl.unknown")}</Txt>
      </Centered>
    );
  }
  return <Editor day={day} variant={variant} dayIndex={days.indexOf(day)} initial={data.snapshot.templates[day]?.[variant] ?? []} />;
}

function Editor({ day, variant, dayIndex, initial }: { day: DayType; variant: Variant; dayIndex: number; initial: TemplateItem[] }) {
  const { c } = useTheme();
  const t = useT(templatesDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang } = useLang();
  const dayLabel = useDayLabel();
  const canEdit = useCan("template_editor");
  const data = useData()!;
  const byId = data.libraryById;
  const [items, setItems] = useState<TemplateItem[]>(initial);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const exclude = useMemo(() => new Set(items.map((i) => i.exerciseId)), [items]);

  const move = (i: number, dir: -1 | 1) =>
    setItems((list) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = list.slice();
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const toggleSuperset = (i: number) =>
    setItems((list) => {
      const a = list[i]!;
      const b = list[i + 1];
      if (!b) return list;
      const linked = a.group && a.group === b.group;
      const next = list.slice();
      if (linked) {
        next[i + 1] = { ...b, group: null };
        if (!list.some((x, k) => k !== i && k !== i + 1 && x.group === a.group)) next[i] = { ...a, group: null };
      } else {
        const key = a.group ?? b.group ?? `s${Math.random().toString(36).slice(2, 6)}`;
        next[i] = { ...a, group: key };
        next[i + 1] = { ...b, group: key };
      }
      return next;
    });

  const save = async () => {
    setBusy(true);
    const r = await api(`/templates/${day}/${variant}`, { method: "PUT", body: { items } });
    setBusy(false);
    if (r.ok) {
      haptics.success();
      setStatus("saved");
      void refresh();
    } else if (r.status !== 402) setStatus(r.error === "offline" ? t("offline") : t("failed"));
  };

  /** "Reset" restores what the server suggests for this day, place and experience. */
  const reset = async () => {
    const r = await api<{ suggested: TemplateItem[] }>(`/templates/${day}/${variant}`);
    if (r.ok) setItems(r.data.suggested);
    else if (r.status !== 402) setStatus(r.error === "offline" ? t("offline") : t("failed"));
  };

  const title = `${dayLabel(day)} · ${variant}`;
  const subtitle = tn("tpl.dayVariant", { day: tc("day.short", { n: dayIndex + 1 }), v: variant });

  if (!canEdit) {
    // free: the suggested template, read only, with the lock
    return (
      <Screen title={title} subtitle={subtitle} back tabs={false} refreshable={false}>
        <View style={{ gap: 10 }}>
          <Card padded={false}>
            {initial.map((it, i) => {
              const ex = byId.get(it.exerciseId);
              return (
                <View key={`${it.exerciseId}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.foreground }}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt variant="strong" numberOfLines={1}>
                      {ex?.name ?? it.exerciseId}
                    </Txt>
                    <Txt variant="caption" tone="muted">
                      {ex ? muscleLabel(ex.muscle, lang) : ""}
                    </Txt>
                  </View>
                  <Txt variant="smallStrong" tabular>
                    {it.sets}×
                  </Txt>
                </View>
              );
            })}
            {initial.length === 0 ? (
              <Txt variant="small" tone="muted" style={{ padding: 16 }}>
                {tn("tpl.empty")}
              </Txt>
            ) : null}
          </Card>
          <ProLock title={t("lockedTitle")} body={t("lockedBody")} feature="template_editor" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={title} subtitle={subtitle} back tabs={false} refreshable={false}>
      <View style={{ gap: 10 }}>
        {items.map((it, i) => {
          const ex = byId.get(it.exerciseId);
          const linkedNext = !!it.group && items[i + 1]?.group === it.group;
          return (
            <Animated.View key={`${it.exerciseId}-${i}`} layout={LinearTransition.duration(240)}>
              <Card style={[{ padding: 14 }, it.group ? { borderLeftWidth: 4, borderLeftColor: c.chart1 } : null]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.foreground }}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt variant="strong" numberOfLines={1}>
                      {ex?.name ?? it.exerciseId}
                    </Txt>
                    <Txt variant="caption" tone="muted" numberOfLines={1}>
                      {ex ? muscleLabel(ex.muscle, lang) : ""}
                      {ex?.injured ? ` · ${t("painFlagged")}` : ""}
                      {it.group ? ` · ${t("superset")}` : ""}
                    </Txt>
                  </View>
                  <IconButton icon={ArrowUp} label={t("moveUp")} size={40} iconSize={17} disabled={i === 0} onPress={() => move(i, -1)} />
                  <IconButton icon={ArrowDown} label={t("moveDown")} size={40} iconSize={17} disabled={i === items.length - 1} onPress={() => move(i, 1)} />
                  <IconButton icon={Trash2} label={`${t("remove")}: ${ex?.name ?? ""}`} size={40} iconSize={17} color={c.danger} style={{ backgroundColor: c.dangerSoft }} onPress={() => setItems((l) => l.filter((_, k) => k !== i))} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
                  <Txt variant="smallStrong" tone="muted">
                    {t("sets")}
                  </Txt>
                  <Stepper size="sm" style={{ width: 132 }} value={it.sets} onChange={(v) => setItems((l) => l.map((x, k) => (k === i ? { ...x, sets: v } : x)))} step={1} min={1} max={10} decimals={0} label={t("sets")} />
                  {i < items.length - 1 ? (
                    <Press
                      haptic="tick"
                      onPress={() => toggleSuperset(i)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: linkedNext }}
                      accessibilityLabel={linkedNext ? tn("tpl.unlink") : t("supersetNext")}
                      style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 6, height: 40, borderRadius: RADIUS.pill, paddingHorizontal: 12, backgroundColor: linkedNext ? c.foreground : c.muted }}
                    >
                      <Link2 size={14} color={linkedNext ? c.background : c.mutedForeground} />
                      <Text style={{ fontFamily: FONT.semibold, fontSize: 12.5, color: linkedNext ? c.background : c.mutedForeground }}>{linkedNext ? t("superset") : t("linkNext")}</Text>
                    </Press>
                  ) : null}
                </View>
              </Card>
            </Animated.View>
          );
        })}
        <Button label={t("add")} icon={Plus} variant="outline" size="lg" onPress={() => setAdding(true)} />
        {status ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {status === "saved" ? <Check size={16} color={c.ink} strokeWidth={3} /> : null}
            <Txt variant="smallStrong" tone={status === "saved" ? "ink" : "danger"}>
              {status === "saved" ? t("saved") : status}
            </Txt>
          </View>
        ) : null}
        <Button label={t("save")} size="lg" busy={busy} disabled={items.length === 0} onPress={() => void save()} testID="save-template" />
        <Button label={t("reset")} icon={RotateCcw} variant="ghost" onPress={() => void reset()} />
      </View>
      <ExercisePickerSheet
        open={adding}
        onClose={() => setAdding(false)}
        title={t("addTitle")}
        library={data.library}
        exclude={exclude}
        onPick={(ex) => {
          setItems((l) => [...l, { exerciseId: ex.id, sets: 3, group: null }]);
          setAdding(false);
        }}
      />
    </Screen>
  );
}
