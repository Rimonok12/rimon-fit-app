/**
 * Searchable exercise list with muscle-group and equipment chips. Used by the
 * library, "Add exercise", "Swap" (browse all) and the template editor.
 */
import { ChevronRight, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/ui/text";
import { filterLibrary, type LibraryFilter } from "@/shared/library";
import type { Equipment } from "@/shared/library-types";
import { workout } from "@/i18n/dict/workout";
import { equipmentLabel, groupLabel, muscleLabel } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { EQUIPMENT_LABELS, VOLUME_GROUPS } from "@/shared/muscles";
import type { Exercise } from "@/shared/plan";
import { Input, Sheet } from "@/ui/controls";
import { MuscleMap } from "@/ui/graphics";
import { Chip, Press, Txt } from "@/ui/kit";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export type GroupChip = NonNullable<LibraryFilter["group"]> | "all";

export const GROUP_CHIPS: GroupChip[] = ["all", ...VOLUME_GROUPS, "cardio", "mobility"];
const EQUIPMENT = Object.keys(EQUIPMENT_LABELS) as Equipment[];

export function useExerciseFilter(library: Exercise[], opts: { exclude?: Set<string>; categories?: Exercise["category"][]; showArchived?: boolean } = {}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<GroupChip>("all");
  const [equipment, setEquipment] = useState<Equipment | "">("");
  const { exclude, categories, showArchived } = opts;
  const items = useMemo(() => {
    const base = library.filter((e) => (showArchived ? e.archived : !e.archived) && !exclude?.has(e.id) && (!categories || categories.includes(e.category)));
    return filterLibrary(base, { query, group: group === "all" ? null : group, equipment: equipment || null });
  }, [library, exclude, categories, query, group, equipment, showArchived]);
  return { query, setQuery, group, setGroup, equipment, setEquipment, items };
}

export function FilterBar({ f }: { f: ReturnType<typeof useExerciseFilter> }) {
  const { c } = useTheme();
  const t = useT(workout);
  const { lang } = useLang();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ justifyContent: "center" }}>
        <Search size={18} color={c.mutedForeground} style={{ position: "absolute", left: 16, zIndex: 1 }} />
        <Input value={f.query} onChangeText={f.setQuery} placeholder={t("picker.placeholder")} accessibilityLabel={t("picker.search")} returnKeyType="search" style={{ paddingLeft: 44, backgroundColor: c.soft }} testID="exercise-search" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} keyboardShouldPersistTaps="handled">
        {GROUP_CHIPS.map((g) => (
          <Chip key={g} label={g === "all" ? t("picker.all") : groupLabel(g, lang)} active={f.group === g} onPress={() => f.setGroup(g)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} keyboardShouldPersistTaps="handled">
        <Chip label={t("picker.anyEquipment")} active={f.equipment === ""} onPress={() => f.setEquipment("")} />
        {EQUIPMENT.map((k) => (
          <Chip key={k} label={equipmentLabel(k, lang)} active={f.equipment === k} onPress={() => f.setEquipment(f.equipment === k ? "" : k)} />
        ))}
      </ScrollView>
    </View>
  );
}

export function ExerciseRow({ ex, onPress, chevron = false, index }: { ex: Exercise; onPress: () => void; chevron?: boolean; index?: number }) {
  const { c } = useTheme();
  const t = useT(workout);
  const tn = useT(native);
  const { lang } = useLang();
  return (
    <Press onPress={onPress} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={ex.name} testID={index !== undefined ? `swap-option-${index}` : `exercise-row-${ex.id}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, minHeight: 64 }}>
      {index !== undefined ? (
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: index < 3 ? c.primary : c.muted, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: index < 3 ? c.primaryForeground : c.foreground }}>{index + 1}</Text>
        </View>
      ) : (
        <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
          <MuscleMap primary={ex.muscle} secondary={ex.secondary} width={42} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Txt variant="strong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {ex.name}
          </Txt>
          {ex.custom ? (
            <View style={{ backgroundColor: c.muted, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Text style={{ fontFamily: FONT.bold, fontSize: 10, color: c.mutedForeground, letterSpacing: 0.6 }}>{t("picker.mine").toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        <Txt variant="small" tone="muted" numberOfLines={1}>
          {muscleLabel(ex.muscle, lang)} · {equipmentLabel(ex.equipment, lang)}
          {ex.injured ? ` · ${t("picker.pain")}` : ""}
          {ex.archived ? ` · ${tn("picker.archived")}` : ""}
        </Txt>
      </View>
      {chevron ? <ChevronRight size={18} color={c.mutedForeground} /> : null}
    </Press>
  );
}

/** Bottom sheet to pick one exercise. */
export function ExercisePickerSheet({
  open,
  onClose,
  title,
  library,
  exclude,
  categories,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  library: Exercise[];
  exclude?: Set<string>;
  categories?: Exercise["category"][];
  onPick: (ex: Exercise) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open ? <PickerBody library={library} exclude={exclude} categories={categories} onPick={onPick} /> : null}
    </Sheet>
  );
}

export function PickerBody({ library, exclude, categories, onPick }: { library: Exercise[]; exclude?: Set<string>; categories?: Exercise["category"][]; onPick: (ex: Exercise) => void }) {
  const { c } = useTheme();
  const t = useT(workout);
  const tn = useT(native);
  const f = useExerciseFilter(library, { exclude, categories });
  const shown = f.items.slice(0, 80);
  return (
    <View>
      <FilterBar f={f} />
      <View style={{ marginTop: 6 }}>
        {shown.map((ex, i) => (
          <View key={ex.id} style={i ? { borderTopWidth: 1, borderTopColor: c.border } : undefined}>
            <ExerciseRow ex={ex} onPress={() => onPick(ex)} />
          </View>
        ))}
        {f.items.length === 0 ? (
          <Txt variant="small" tone="muted" style={{ textAlign: "center", paddingVertical: 28 }}>
            {t("picker.empty")}
          </Txt>
        ) : null}
        {f.items.length > shown.length ? (
          <Txt variant="caption" tone="muted" style={{ textAlign: "center", paddingVertical: 12 }}>
            {tn("picker.more", { n: f.items.length - shown.length })}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}
