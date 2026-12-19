/** Edit one template: order, sets, supersets, add and remove. Saved online, like the web app. */
import { useLocalSearchParams } from "expo-router";
import { ArrowDown, ArrowUp, Check, Link2, Plus, RotateCcw, Trash2 } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { refresh, useData } from "@/data/store";
import { MUSCLE_LABELS } from "@/shared/muscles";
import { DAY_LABELS, DAY_TYPES, type DayType, type Variant } from "@/shared/rotation";
import { DEFAULT_TEMPLATES, type TemplateItem } from "@/shared/templates";
import { ExercisePickerSheet } from "@/features/exercise-list";
import { LoadingScreen } from "@/features/loading";
import { Stepper } from "@/ui/controls";
import { Button, Card, IconButton, Press, Txt } from "@/ui/kit";
import { Centered, Screen } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function TemplateEditorScreen() {
  const { day, variant } = useLocalSearchParams<{ day: string; variant: string }>();
  const data = useData();
  if (!data) return <LoadingScreen />;
  if (!DAY_TYPES.includes(day as DayType) || (variant !== "A" && variant !== "B")) {
    return (
      <Centered>
        <Txt tone="muted">Unknown template.</Txt>
      </Centered>
    );
  }
  return <Editor day={day as DayType} variant={variant} initial={data.snapshot.templates[day as DayType][variant]} />;
}

function Editor({ day, variant, initial }: { day: DayType; variant: Variant; initial: TemplateItem[] }) {
  const { c } = useTheme();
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
      setStatus("Saved");
      void refresh();
    } else setStatus(r.error === "offline" ? "You are offline. Templates need a connection to save." : "Could not save.");
  };

  return (
    <Screen title={`${DAY_LABELS[day]} · ${variant}`} subtitle={`Day ${DAY_TYPES.indexOf(day) + 1}, template ${variant}`} back tabs={false} refreshable={false}>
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
                      {ex ? MUSCLE_LABELS[ex.muscle] : ""}
                      {ex?.injured ? " · pain flagged" : ""}
                      {it.group ? " · superset" : ""}
                    </Txt>
                  </View>
                  <IconButton icon={ArrowUp} label="Move up" size={40} iconSize={17} disabled={i === 0} onPress={() => move(i, -1)} />
                  <IconButton icon={ArrowDown} label="Move down" size={40} iconSize={17} disabled={i === items.length - 1} onPress={() => move(i, 1)} />
                  <IconButton icon={Trash2} label={`Remove ${ex?.name ?? "exercise"}`} size={40} iconSize={17} color={c.danger} style={{ backgroundColor: c.dangerSoft }} onPress={() => setItems((l) => l.filter((_, k) => k !== i))} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
                  <Txt variant="smallStrong" tone="muted">
                    Sets
                  </Txt>
                  <Stepper size="sm" style={{ width: 132 }} value={it.sets} onChange={(v) => setItems((l) => l.map((x, k) => (k === i ? { ...x, sets: v } : x)))} step={1} min={1} max={10} decimals={0} label="Sets" />
                  {i < items.length - 1 ? (
                    <Press
                      haptic="tick"
                      onPress={() => toggleSuperset(i)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: linkedNext }}
                      accessibilityLabel={linkedNext ? "Superset with next, tap to unlink" : "Link with next as a superset"}
                      style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 6, height: 40, borderRadius: RADIUS.pill, paddingHorizontal: 12, backgroundColor: linkedNext ? c.foreground : c.muted }}
                    >
                      <Link2 size={14} color={linkedNext ? c.background : c.mutedForeground} />
                      <Text style={{ fontFamily: FONT.semibold, fontSize: 12.5, color: linkedNext ? c.background : c.mutedForeground }}>{linkedNext ? "Superset" : "Link next"}</Text>
                    </Press>
                  ) : null}
                </View>
              </Card>
            </Animated.View>
          );
        })}
        <Button label="Add exercise" icon={Plus} variant="outline" size="lg" onPress={() => setAdding(true)} />
        {status ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {status === "Saved" ? <Check size={16} color={c.ink} strokeWidth={3} /> : null}
            <Txt variant="smallStrong" tone={status === "Saved" ? "ink" : "danger"}>
              {status}
            </Txt>
          </View>
        ) : null}
        <Button label="Save template" size="lg" busy={busy} disabled={items.length === 0} onPress={() => void save()} />
        <Button label="Reset to default" icon={RotateCcw} variant="ghost" onPress={() => setItems(DEFAULT_TEMPLATES[day][variant])} />
      </View>
      <ExercisePickerSheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add to template"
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
