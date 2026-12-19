/** Any past (or running) workout, fully editable. */
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useData } from "@/data/store";
import { workoutContext } from "@/logic/views";
import { WorkoutLogger } from "@/features/workout/logger";
import { LoadingScreen } from "@/features/loading";
import { Button, Txt } from "@/ui/kit";
import { Centered } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const state = data?.sessionById.get(id) ?? null;
  const ctx = useMemo(() => (data ? workoutContext(data, id) : null), [data, id]);
  if (!data || !ctx) return <LoadingScreen />;
  if (!state?.session) {
    return (
      <Centered>
        <Txt tone="muted">This workout was deleted.</Txt>
        <Button label="Back to history" variant="secondary" style={{ marginTop: 16 }} onPress={() => router.back()} />
      </Centered>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <WorkoutLogger
          state={state}
          ctx={ctx}
          mode={state.session.status === "active" ? "live" : "edit"}
          restBottom={insets.bottom + 16}
          withBack
          onFinished={() => router.back()}
          onDeleted={() => router.back()}
        />
    </View>
  );
}
