/** The A/B templates of every day in the user's split. */
import { router } from "expo-router";
import { ChevronRight, LayoutList } from "lucide-react-native";
import { View } from "react-native";
import { Text } from "@/ui/text";
import { useData } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { templates as templatesDict } from "@/i18n/dict/templates";
import { useT } from "@/i18n/use";
import { useDayLabel } from "@/features/app-hooks";
import { LoadingScreen } from "@/features/loading";
import { Button, Card, Press, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function Templates() {
  const data = useData();
  const { c } = useTheme();
  const t = useT(templatesDict);
  const tc = useT(common);
  const dayLabel = useDayLabel();
  if (!data) return <LoadingScreen />;
  const name = data.libraryById;
  const templates = data.snapshot.templates;
  const split = data.snapshot.split;
  return (
    <Screen title={t("title")} subtitle={t("subtitle")} back tabs={false}>
      <Stagger index={0}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="label" tone="muted">
              {t("split")}
            </Txt>
            <Txt variant="h3" style={{ marginTop: 4 }}>
              {tc(`preset.${split.preset}`)}
            </Txt>
          </View>
          <Button label={t("changeSplit")} icon={LayoutList} size="sm" variant="secondary" onPress={() => router.push("/split")} testID="templates-change-split" />
        </Card>
      </Stagger>
      <View style={{ gap: 12 }}>
        {split.days.flatMap((d, i) =>
          (["A", "B"] as const).map((v, j) => {
            const items = templates[d.key]?.[v] ?? [];
            return (
              <Stagger key={`${d.key}${v}`} index={1 + i * 2 + j}>
                <Card padded={false}>
                  <Press
                    onPress={() => router.push({ pathname: "/templates/[day]/[variant]", params: { day: d.key, variant: v } })}
                    scaleTo={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={`${tc("day.short", { n: i + 1 })} ${v}: ${dayLabel(d.key)}`}
                    style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, padding: 16 }}
                  >
                    <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: c.foreground }}>
                        {i + 1}
                        {v}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt variant="strong">{dayLabel(d.key)}</Txt>
                      <Txt variant="small" tone="muted" numberOfLines={2} style={{ marginTop: 2 }}>
                        {items.map((it) => `${name.get(it.exerciseId)?.name ?? it.exerciseId} ${it.sets}×`).join(" · ")}
                      </Txt>
                    </View>
                    <ChevronRight size={18} color={c.mutedForeground} style={{ marginTop: 12 }} />
                  </Press>
                </Card>
              </Stagger>
            );
          }),
        )}
      </View>
    </Screen>
  );
}
