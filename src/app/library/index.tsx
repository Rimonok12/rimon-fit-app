/** Exercise library: search, filters, custom exercises, archived ones. */
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { openUpgrade, useCan, useData } from "@/data/store";
import { library as libraryDict } from "@/i18n/dict/library";
import { workout } from "@/i18n/dict/workout";
import { native } from "@/i18n/native";
import { useT } from "@/i18n/use";
import { ExerciseRow, FilterBar, useExerciseFilter } from "@/features/exercise-list";
import { LoadingScreen } from "@/features/loading";
import { Button, Card, Divider, Segmented, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";

export default function Library() {
  const data = useData();
  const t = useT(libraryDict);
  const tw = useT(workout);
  const tn = useT(native);
  const canCustom = useCan("custom_exercises");
  const [show, setShow] = useState<"active" | "archived">("active");
  const f = useExerciseFilter(data?.library ?? [], { showArchived: show === "archived" });
  const [limit, setLimit] = useState(60);
  if (!data) return <LoadingScreen />;
  const count = data.library.filter((e) => !e.archived).length;
  const shown = f.items.slice(0, limit);
  return (
    <Screen
      title={t("title")}
      subtitle={t("inLibrary", { n: count })}
      back
      tabs={false}
      right={<Button label={tn("lib.new")} icon={Plus} size="sm" onPress={() => (canCustom ? router.push("/library/edit") : openUpgrade("custom_exercises"))} testID="new-exercise" />}
    >
      <FilterBar f={f} />
      <Segmented
        label={tn("lib.show")}
        size="sm"
        style={{ marginTop: 12 }}
        value={show}
        onChange={setShow}
        options={[
          { value: "active", label: tn("lib.inLibrary") },
          { value: "archived", label: tn("lib.archivedTab") },
        ]}
      />
      <Card padded={false} style={{ marginTop: 14, paddingHorizontal: 16 }}>
        {shown.map((ex, i) => (
          <View key={ex.id}>
            {i ? <Divider inset={60} /> : null}
            <ExerciseRow ex={ex} chevron onPress={() => router.push(`/library/${ex.id}`)} />
          </View>
        ))}
        {f.items.length === 0 ? (
          <Txt variant="small" tone="muted" style={{ textAlign: "center", paddingVertical: 28 }}>
            {show === "archived" ? tn("lib.noneArchived") : tw("picker.empty")}
          </Txt>
        ) : null}
      </Card>
      {f.items.length > shown.length ? <Button label={tn("lib.showMore", { n: Math.min(60, f.items.length - shown.length) })} variant="secondary" style={{ marginTop: 12 }} onPress={() => setLimit((l) => l + 60)} /> : null}
    </Screen>
  );
}
