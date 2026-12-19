/** The six A/B templates of the rotation. */
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Text, View } from "react-native";
import { useData } from "@/data/store";
import { DAY_LABELS, DAY_TYPES } from "@/shared/rotation";
import { LoadingScreen } from "@/features/loading";
import { Card, Press, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function Templates() {
  const data = useData();
  const { c } = useTheme();
  if (!data) return <LoadingScreen />;
  const name = data.libraryById;
  const templates = data.snapshot.templates;
  return (
    <Screen title="Templates" subtitle="Each day alternates A and B, so the workout changes every cycle." back tabs={false}>
      <View style={{ gap: 12 }}>
        {DAY_TYPES.flatMap((d, i) =>
          (["A", "B"] as const).map((v, j) => (
            <Stagger key={`${d}${v}`} index={i * 2 + j}>
              <Card padded={false}>
                <Press
                  onPress={() => router.push({ pathname: "/templates/[day]/[variant]", params: { day: d, variant: v } })}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={`Day ${i + 1} ${v}: ${DAY_LABELS[d]}`}
                  style={{ flexDirection: "row", alignItems: "flex-start", gap: 14, padding: 16 }}
                >
                  <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: c.foreground }}>
                      {i + 1}
                      {v}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="strong">{DAY_LABELS[d]}</Txt>
                    <Txt variant="small" tone="muted" numberOfLines={2} style={{ marginTop: 2 }}>
                      {templates[d][v].map((it) => `${name.get(it.exerciseId)?.name ?? it.exerciseId} ${it.sets}×`).join(" · ")}
                    </Txt>
                  </View>
                  <ChevronRight size={18} color={c.mutedForeground} style={{ marginTop: 12 }} />
                </Press>
              </Card>
            </Stagger>
          )),
        )}
      </View>
    </Screen>
  );
}
