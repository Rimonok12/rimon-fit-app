/** Add a custom exercise, or edit one of yours (?id=...). Needs a connection, like the web app. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { refresh, useData } from "@/data/store";
import { CATEGORIES, EQUIPMENT, LOAD_TYPES, MUSCLES, PATTERNS, type Category, type Equipment, type LoadType, type Muscle, type Pattern } from "@/shared/library-types";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/shared/muscles";
import type { Exercise } from "@/shared/plan";
import { LoadingScreen } from "@/features/loading";
import { Field, Input, Stepper, SwitchRow } from "@/ui/controls";
import { Button, Card, Chip, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";

const LOAD_LABELS: Record<LoadType, string> = { weight: "Weight × reps", bodyweight: "Bodyweight reps (+kg)", duration: "Hold for time", cardio: "Cardio (minutes)" };

function ChipRow<T extends string>({ values, value, label, onChange }: { values: readonly T[]; value: T; label: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} style={{ marginHorizontal: -18 }}>
      <View style={{ width: 11 }} />
      {values.map((v) => (
        <Chip key={v} label={label(v)} active={v === value} onPress={() => onChange(v)} />
      ))}
      <View style={{ width: 11 }} />
    </ScrollView>
  );
}

export default function EditExercise() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const data = useData();
  const existing = id ? (data?.libraryById.get(id) ?? null) : null;
  if (!data) return <LoadingScreen />;
  return <Form key={existing?.id ?? "new"} existing={existing && existing.custom ? existing : null} />;
}

function Form({ existing }: { existing: Exercise | null }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [category, setCategory] = useState<Category>(existing?.category ?? "strength");
  const [muscle, setMuscle] = useState<Muscle>(existing?.muscle ?? "chest");
  const [secondary, setSecondary] = useState<Muscle[]>(existing?.secondary ?? []);
  const [equipment, setEquipment] = useState<Equipment>(existing?.equipment ?? "machine");
  const [pattern, setPattern] = useState<Pattern>(existing?.pattern ?? "horizontal_press");
  const [loadType, setLoadType] = useState<LoadType>(existing?.loadType ?? "weight");
  const [compound, setCompound] = useState(existing?.compound ?? false);
  const [cues, setCues] = useState((existing?.cues ?? []).join("\n"));
  const [restSec, setRest] = useState(existing?.restSec ?? 90);
  const [increment, setIncrement] = useState(existing?.increment ?? 2.5);
  const [repMin, setRepMin] = useState(existing?.repMin ?? 8);
  const [repMax, setRepMax] = useState(existing?.repMax ?? 12);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggleSecondary = (m: Muscle) => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : s.length >= 4 ? s : [...s, m]));

  const submit = async () => {
    if (name.trim().length < 2) {
      setError("Give it a name (at least 2 letters).");
      return;
    }
    setBusy(true);
    setError("");
    const body = {
      name: name.trim(),
      category,
      muscle,
      secondary: secondary.filter((m) => m !== muscle),
      equipment,
      pattern: category === "cardio" ? "cardio" : category === "mobility" ? "mobility" : pattern,
      loadType: category === "cardio" ? "cardio" : loadType,
      compound,
      cues: cues.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 5),
      restSec: Math.round(restSec),
      increment,
      repMin: Math.round(repMin),
      repMax: Math.round(Math.max(repMin, repMax)),
    };
    const r = existing ? await api(`/exercises/${existing.id}`, { method: "PATCH", body: { custom: body } }) : await api<{ id: string }>("/exercises", { body });
    setBusy(false);
    if (!r.ok) {
      setError(r.error === "offline" ? "You are offline. Adding an exercise needs a connection." : "Check the fields and try again.");
      return;
    }
    haptics.success();
    await refresh();
    const newId = existing ? existing.id : (r.data as { id: string }).id;
    router.replace(`/library/${newId}`);
  };

  return (
    <Screen title={existing ? "Edit exercise" : "New exercise"} subtitle="Your own exercise, private to you." back tabs={false} refreshable={false}>
      <View style={{ gap: 14 }}>
        <Card>
          <View style={{ gap: 18 }}>
            <Field label="Name">
              <Input value={name} onChangeText={setName} placeholder="Belt squat" maxLength={80} accessibilityLabel="Name" testID="exercise-name" />
            </Field>
            <Field label="Type">
              <ChipRow values={CATEGORIES} value={category} label={(v) => v[0]!.toUpperCase() + v.slice(1)} onChange={setCategory} />
            </Field>
            <Field label="Main muscle">
              <ChipRow values={MUSCLES} value={muscle} label={(v) => MUSCLE_LABELS[v]} onChange={setMuscle} />
            </Field>
            <Field label="Equipment">
              <ChipRow values={EQUIPMENT} value={equipment} label={(v) => EQUIPMENT_LABELS[v]} onChange={setEquipment} />
            </Field>
            {category === "strength" ? (
              <Field label="Movement">
                <ChipRow values={PATTERNS.filter((p) => p !== "cardio" && p !== "mobility")} value={pattern} label={(v) => v.replace(/_/g, " ")} onChange={setPattern} />
              </Field>
            ) : null}
            <Field label="Also works (up to 4)">
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {MUSCLES.filter((m) => m !== muscle && m !== "cardio" && m !== "full_body").map((m) => (
                  <Chip key={m} label={MUSCLE_LABELS[m]} active={secondary.includes(m)} onPress={() => toggleSecondary(m)} />
                ))}
              </View>
            </Field>
            {category !== "cardio" ? (
              <Field label="How it is logged">
                <ChipRow values={LOAD_TYPES.filter((l) => l !== "cardio")} value={loadType} label={(v) => LOAD_LABELS[v]} onChange={setLoadType} />
              </Field>
            ) : null}
            <SwitchRow label="Multi-joint" hint="Gets warm-up sets and longer rest." value={compound} onChange={setCompound} />
            <Field label="Form cues" hint="One per line, up to 5.">
              <Input value={cues} onChangeText={setCues} multiline accessibilityLabel="Form cues" />
            </Field>
          </View>
        </Card>
        <Card>
          <View style={{ gap: 18 }}>
            <Field label="Rest (seconds)">
              <Stepper value={restSec} onChange={setRest} step={15} min={0} max={600} decimals={0} label="Rest" />
            </Field>
            <Field label="Weight step (kg)">
              <Stepper value={increment} onChange={setIncrement} step={0.25} min={0} max={20} label="Weight step" />
            </Field>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Field label="Reps: bottom">
                  <Stepper size="sm" value={repMin} onChange={setRepMin} step={1} min={1} max={50} decimals={0} label="Bottom of rep range" />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Reps: top">
                  <Stepper size="sm" value={repMax} onChange={setRepMax} step={1} min={1} max={100} decimals={0} label="Top of rep range" />
                </Field>
              </View>
            </View>
          </View>
        </Card>
        {error ? (
          <Txt variant="smallStrong" tone="danger">
            {error}
          </Txt>
        ) : null}
        <Button label={existing ? "Save changes" : "Create exercise"} size="lg" busy={busy} onPress={() => void submit()} testID="save-exercise" />
      </View>
    </Screen>
  );
}
