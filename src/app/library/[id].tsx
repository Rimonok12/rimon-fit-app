/** One exercise: muscles, cues, e1RM trend, your settings for it and its history. */
import { router, useLocalSearchParams } from "expo-router";
import { Archive, ArchiveRestore, Check, ChevronRight, Pencil, TriangleAlert } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { refresh, useData } from "@/data/store";
import { formatDay } from "@/shared/dates";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/shared/muscles";
import type { Exercise } from "@/shared/plan";
import { formatKg } from "@/shared/progression";
import { exerciseHistory } from "@/logic/views";
import { LoadingScreen } from "@/features/loading";
import { Field, Input, Stepper } from "@/ui/controls";
import { LineChart, MuscleMap } from "@/ui/graphics";
import { Button, Card, Divider, Press, SectionTitle, Stagger, Txt } from "@/ui/kit";
import { Centered, Screen } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const ex = data?.libraryById.get(id) ?? null;
  if (!data) return <LoadingScreen />;
  if (!ex) {
    return (
      <Centered>
        <Txt tone="muted">This exercise is not in your library.</Txt>
        <Button label="Back" variant="secondary" style={{ marginTop: 16 }} onPress={() => router.back()} />
      </Centered>
    );
  }
  return <Detail key={ex.id} ex={ex} />;
}

function Detail({ ex }: { ex: Exercise }) {
  const { c } = useTheme();
  const data = useData()!;
  const sessions = useMemo(() => exerciseHistory(data.sessions, ex), [data.sessions, ex]);
  const [increment, setIncrement] = useState(ex.increment);
  const [repMin, setRepMin] = useState(ex.repMin);
  const [repMax, setRepMax] = useState(ex.repMax);
  const [rest, setRest] = useState(ex.restSec);
  const [machine, setMachine] = useState(ex.machineSetting ?? "");
  const [note, setNote] = useState(ex.note ?? "");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const patch = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await api(`/exercises/${ex.id}`, { method: "PATCH", body });
    setBusy(false);
    if (r.ok) {
      haptics.success();
      setStatus("Saved");
      void refresh();
    } else setStatus(r.error === "offline" ? "You are offline. This needs a connection." : "Could not save.");
  };
  const series = [...sessions].reverse().filter((s) => s.best > 0).map((s) => ({ date: s.date, value: s.best }));
  let i = 0;

  return (
    <Screen title={ex.name} subtitle={ex.custom ? "Your exercise" : "Library exercise"} back tabs={false} right={ex.custom ? <Button label="Edit" icon={Pencil} size="sm" variant="secondary" onPress={() => router.push({ pathname: "/library/edit", params: { id: ex.id } })} /> : null}>
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <View style={{ flexDirection: "row", gap: 14 }}>
              <View style={{ backgroundColor: c.soft, borderRadius: 18, padding: 8 }}>
                <MuscleMap primary={ex.muscle} secondary={ex.secondary} width={112} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="strong">{MUSCLE_LABELS[ex.muscle]}</Txt>
                {ex.secondary.length ? (
                  <Txt variant="small" tone="muted">
                    + {ex.secondary.map((m) => MUSCLE_LABELS[m]).join(", ")}
                  </Txt>
                ) : null}
                <Txt variant="small" tone="muted" style={{ marginTop: 6 }}>
                  {EQUIPMENT_LABELS[ex.equipment]} · {ex.compound ? "compound" : "isolation"} · {ex.category}
                </Txt>
              </View>
            </View>
            <View style={{ gap: 8, marginTop: 14 }}>
              {ex.cues.map((cue) => (
                <View key={cue} style={{ flexDirection: "row", gap: 9 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.chart1, marginTop: 8 }} />
                  <Txt variant="small" style={{ flex: 1 }}>
                    {cue}
                  </Txt>
                </View>
              ))}
            </View>
          </Card>
        </Stagger>

        {ex.injured ? (
          <Stagger index={i++}>
            <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warnSoft }}>
              <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <TriangleAlert size={18} color={c.warn} style={{ marginTop: 2 }} />
                <Txt variant="small" style={{ flex: 1, color: c.warn }}>
                  Pain flagged. It is swapped out of your plans until you clear it.
                </Txt>
              </View>
              <Button label="Clear pain flag" size="sm" variant="secondary" style={{ marginTop: 12, alignSelf: "flex-start" }} onPress={() => void patch({ prefs: { injured: false } })} />
            </Card>
          </Stagger>
        ) : null}

        {ex.loadType === "weight" ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle>Estimated 1RM</SectionTitle>
              <View style={{ marginTop: 10 }}>
                <LineChart points={series} unit="kg" label={`${ex.name} estimated one-rep max`} valueLabel="e1RM" height={170} />
              </View>
            </Card>
          </Stagger>
        ) : null}

        <Stagger index={i++}>
          <Card>
            <SectionTitle>Your settings</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label="Weight step (kg)" hint="Added when every set reaches the top of the range.">
                <Stepper value={increment} onChange={setIncrement} step={0.25} min={0} max={20} label="Weight step" />
              </Field>
              <Field label="Rest (seconds)">
                <Stepper value={rest} onChange={setRest} step={15} min={0} max={600} decimals={0} label="Rest" />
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
              <Field label="Machine settings">
                <Input value={machine} onChangeText={setMachine} placeholder="Seat 4, pad 6" maxLength={120} accessibilityLabel="Machine settings" />
              </Field>
              <Field label="Note">
                <Input value={note} onChangeText={setNote} maxLength={500} multiline accessibilityLabel="Note" />
              </Field>
            </View>
            {status ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14 }}>
                {status === "Saved" ? <Check size={16} color={c.ink} strokeWidth={3} /> : null}
                <Txt variant="smallStrong" tone={status === "Saved" ? "ink" : "danger"}>
                  {status}
                </Txt>
              </View>
            ) : null}
            <View style={{ gap: 10, marginTop: 16 }}>
              <Button
                label="Save settings"
                size="lg"
                busy={busy}
                onPress={() =>
                  void patch({ prefs: { increment, repMin, repMax: Math.max(repMin, repMax), restSec: rest, machineSetting: machine.trim() || null, note: note.trim() || null } })
                }
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                {!ex.injured ? <Button label="Flag pain" icon={TriangleAlert} variant="secondary" style={{ flex: 1 }} onPress={() => void patch({ prefs: { injured: true } })} /> : null}
                <Button
                  label={ex.archived ? "Show in library" : ex.custom ? "Archive" : "Hide"}
                  icon={ex.archived ? ArchiveRestore : Archive}
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => void patch({ archived: !ex.archived })}
                  testID="archive-exercise"
                />
              </View>
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card>
            <SectionTitle>History</SectionTitle>
            {sessions.length === 0 ? (
              <Txt variant="small" tone="muted" style={{ marginTop: 8 }}>
                Not done yet.
              </Txt>
            ) : null}
            <View style={{ marginTop: 6 }}>
              {sessions.slice(0, 30).map((s, j) => (
                <View key={s.sessionId}>
                  {j ? <Divider /> : null}
                  <Press onPress={() => router.push(`/session/${s.sessionId}`)} scaleTo={0.98} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, minHeight: 52 }}>
                    <Txt variant="smallStrong">{formatDay(s.date, true)}</Txt>
                    <Txt variant="small" tone="muted" tabular numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>
                      {s.sets
                        .filter((x) => x.kind !== "warmup")
                        .map((x) => (ex.loadType === "duration" ? `${x.reps}s` : ex.loadType === "cardio" ? `${x.reps} min` : `${formatKg(x.weightKg)}×${x.reps}`))
                        .join(", ")}
                    </Txt>
                    <ChevronRight size={16} color={c.mutedForeground} />
                  </Press>
                </View>
              ))}
            </View>
          </Card>
        </Stagger>
      </View>
    </Screen>
  );
}
