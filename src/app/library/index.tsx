/** Exercise library: search, filters, custom exercises, archived ones. */
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useData } from "@/data/store";
import { ExerciseRow, FilterBar, useExerciseFilter } from "@/features/exercise-list";
import { LoadingScreen } from "@/features/loading";
import { Button, Card, Divider, Segmented, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";

export default function Library() {
  const data = useData();
  const [show, setShow] = useState<"active" | "archived">("active");
  const f = useExerciseFilter(data?.library ?? [], { showArchived: show === "archived" });
  const [limit, setLimit] = useState(60);
  if (!data) return <LoadingScreen />;
  const count = data.library.filter((e) => !e.archived).length;
  const shown = f.items.slice(0, limit);
  return (
    <Screen title="Exercises" subtitle={`${count} in your library`} back tabs={false} right={<Button label="New" icon={Plus} size="sm" onPress={() => router.push("/library/edit")} testID="new-exercise" />}>
      <FilterBar f={f} />
      <Segmented
        label="Show"
        size="sm"
        style={{ marginTop: 12 }}
        value={show}
        onChange={setShow}
        options={[
          { value: "active", label: "In library" },
          { value: "archived", label: "Archived and hidden" },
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
            {show === "archived" ? "Nothing archived or hidden." : "Nothing matches. Try another word or filter."}
          </Txt>
        ) : null}
      </Card>
      {f.items.length > shown.length ? <Button label={`Show ${Math.min(60, f.items.length - shown.length)} more`} variant="secondary" style={{ marginTop: 12 }} onPress={() => setLimit((l) => l + 60)} /> : null}
    </Screen>
  );
}
