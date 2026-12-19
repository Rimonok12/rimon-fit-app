/** Add a custom exercise, or edit one of yours (?id=...). Needs a connection, like the web app. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { refresh, useCan, useData } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { library as libraryDict } from "@/i18n/dict/library";
import { equipmentLabel, muscleLabel } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { CATEGORIES, EQUIPMENT, LOAD_TYPES, MUSCLES, PATTERNS, type Category, type Equipment, type LoadType, type Muscle, type Pattern } from "@/shared/library-types";
import type { Exercise } from "@/shared/plan";
import { LoadingScreen } from "@/features/loading";
import { ProLock } from "@/features/pro";
import { Field, Input, Stepper, SwitchRow } from "@/ui/controls";
import { Button, Card, Chip, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";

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
  const canCustom = useCan("custom_exercises");
  const t = useT(libraryDict);
  if (!data) return <LoadingScreen />;
  if (!canCustom) {
    return (
      <Screen title={t("newExercise")} back tabs={false} refreshable={false}>
        <ProLock title={t("lockTitle")} body={t("lockBody")} feature="custom_exercises" />
      </Screen>
    );
  }
  return <Form key={existing?.id ?? "new"} existing={existing && existing.custom ? existing : null} />;
}

function Form({ existing }: { existing: Exercise | null }) {
  const t = useT(libraryDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang } = useLang();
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
      setError(tn("lib.nameShort"));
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
      if (r.status !== 402) setError(r.error === "offline" ? t("offline") : t("checkFields"));
      return;
    }
    haptics.success();
    await refresh();
    const newId = existing ? existing.id : (r.data as { id: string }).id;
    router.replace(`/library/${newId}`);
  };

  return (
    <Screen title={existing ? t("editExercise") : t("newExercise")} subtitle={tn("lib.editSub")} back tabs={false} refreshable={false}>
      <View style={{ gap: 14 }}>
        <Card>
          <View style={{ gap: 18 }}>
            <Field label={t("name")}>
              <Input value={name} onChangeText={setName} placeholder={t("namePh")} maxLength={80} accessibilityLabel={t("name")} testID="exercise-name" />
            </Field>
            <Field label={t("type")}>
              <ChipRow values={CATEGORIES} value={category} label={(v) => t(`cat.${v}`)} onChange={setCategory} />
            </Field>
            <Field label={t("mainMuscle")}>
              <ChipRow values={MUSCLES} value={muscle} label={(v) => muscleLabel(v, lang)} onChange={setMuscle} />
            </Field>
            <Field label={t("equipment")}>
              <ChipRow values={EQUIPMENT} value={equipment} label={(v) => equipmentLabel(v, lang)} onChange={setEquipment} />
            </Field>
            {category === "strength" ? (
              <Field label={t("movement")}>
                <ChipRow values={PATTERNS.filter((p) => p !== "cardio" && p !== "mobility")} value={pattern} label={(v) => t(`pat.${v}`)} onChange={setPattern} />
              </Field>
            ) : null}
            <Field label={t("alsoWorks")}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {MUSCLES.filter((m) => m !== muscle && m !== "cardio" && m !== "full_body").map((m) => (
                  <Chip key={m} label={muscleLabel(m, lang)} active={secondary.includes(m)} onPress={() => toggleSecondary(m)} />
                ))}
              </View>
            </Field>
            {category !== "cardio" ? (
              <Field label={t("loggedHow")}>
                <ChipRow values={LOAD_TYPES.filter((l) => l !== "cardio")} value={loadType} label={(v) => t(`load.${v}`)} onChange={setLoadType} />
              </Field>
            ) : null}
            <SwitchRow label={t("multiJoint")} hint={tn("lib.multiJointHint")} value={compound} onChange={setCompound} />
            <Field label={t("cues")} hint={t("cuesHint")}>
              <Input value={cues} onChangeText={setCues} multiline accessibilityLabel={t("cues")} />
            </Field>
          </View>
        </Card>
        <Card>
          <View style={{ gap: 18 }}>
            <Field label={t("restSec")}>
              <Stepper value={restSec} onChange={setRest} step={15} min={0} max={600} decimals={0} label={t("rest")} />
            </Field>
            <Field label={t("weightStep", { unit: tc("unit.kg") })}>
              <Stepper value={increment} onChange={setIncrement} step={0.25} min={0} max={20} label={t("weightStepLabel")} />
            </Field>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Field label={t("repBottom")}>
                  <Stepper size="sm" value={repMin} onChange={setRepMin} step={1} min={1} max={50} decimals={0} label={t("repBottomLabel")} />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label={t("repTop")}>
                  <Stepper size="sm" value={repMax} onChange={setRepMax} step={1} min={1} max={100} decimals={0} label={t("repTopLabel")} />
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
        <Button label={existing ? t("saveChanges") : t("create")} size="lg" busy={busy} onPress={() => void submit()} testID="save-exercise" />
      </View>
    </Screen>
  );
}
