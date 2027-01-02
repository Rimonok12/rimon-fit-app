/** One exercise: muscles, cues, e1RM trend, your settings for it and its history. */
import { router, useLocalSearchParams } from "expo-router";
import { Archive, ArchiveRestore, Check, ChevronRight, Pencil, TriangleAlert } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { openUpgrade, refresh, useCan, useData } from "@/data/store";
import { cuesFor } from "@/i18n/cues";
import { common } from "@/i18n/dict/common";
import { library as libraryDict } from "@/i18n/dict/library";
import { equipmentLabel, fmtDay, muscleLabel } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import type { Exercise } from "@/shared/plan";
import { exerciseHistory } from "@/logic/views";
import { useUnits } from "@/features/app-hooks";
import { ExerciseDemo } from "@/features/exercise-demo";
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
  const tn = useT(native);
  const tc = useT(common);
  if (!data) return <LoadingScreen />;
  if (!ex) {
    return (
      <Centered>
        <Txt tone="muted">{tn("lib.notFound")}</Txt>
        <Button label={tc("act.back")} variant="secondary" style={{ marginTop: 16 }} onPress={() => router.back()} />
      </Centered>
    );
  }
  return <Detail key={ex.id} ex={ex} />;
}

function Detail({ ex }: { ex: Exercise }) {
  const { c } = useTheme();
  const t = useT(libraryDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang } = useLang();
  const units = useUnits();
  const canCustom = useCan("custom_exercises");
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
      setStatus("saved");
      void refresh();
    } else if (r.status !== 402) setStatus(r.error === "offline" ? t("offline") : t("couldNotSave"));
  };
  const series = [...sessions].reverse().filter((s) => s.best > 0).map((s) => ({ date: s.date, value: units.toDisplay(s.best) }));
  const cues = cuesFor(ex, lang);
  let i = 0;

  return (
    <Screen
      title={ex.name}
      subtitle={ex.custom ? t("yourExercise") : t("libraryExercise")}
      back
      tabs={false}
      right={
        ex.custom ? (
          <Button
            label={tc("act.edit")}
            icon={Pencil}
            size="sm"
            variant="secondary"
            onPress={() => (canCustom ? router.push({ pathname: "/library/edit", params: { id: ex.id } }) : openUpgrade("custom_exercises"))}
          />
        ) : null
      }
    >
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <View style={{ flexDirection: "row", gap: 14 }}>
              <View style={{ backgroundColor: c.soft, borderRadius: 18, padding: 8 }}>
                <MuscleMap primary={ex.muscle} secondary={ex.secondary} width={112} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="strong">{muscleLabel(ex.muscle, lang)}</Txt>
                {ex.secondary.length ? (
                  <Txt variant="small" tone="muted">
                    + {ex.secondary.map((m) => muscleLabel(m, lang)).join(", ")}
                  </Txt>
                ) : null}
                <Txt variant="small" tone="muted" style={{ marginTop: 6 }}>
                  {equipmentLabel(ex.equipment, lang)} · {ex.compound ? t("compound") : t("isolation")} · {t(`type.${ex.category}`)}
                </Txt>
              </View>
            </View>
            <View style={{ gap: 8, marginTop: 14 }}>
              {cues.map((cue) => (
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

        <Stagger index={i++}>
          <ExerciseDemo ex={ex} />
        </Stagger>

        {ex.injured ? (
          <Stagger index={i++}>
            <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warnSoft }}>
              <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <TriangleAlert size={18} color={c.warn} style={{ marginTop: 2 }} />
                <Txt variant="small" style={{ flex: 1, color: c.warn }}>
                  {t("painTitle")} {t("painBody")}
                </Txt>
              </View>
              <Button label={t("clearPain")} size="sm" variant="secondary" style={{ marginTop: 12, alignSelf: "flex-start" }} onPress={() => void patch({ prefs: { injured: false } })} />
            </Card>
          </Stagger>
        ) : null}

        {ex.loadType === "weight" ? (
          <Stagger index={i++}>
            <Card>
              <SectionTitle>{t("e1rmTitle")}</SectionTitle>
              <View style={{ marginTop: 10 }}>
                <LineChart points={series} unit={units.label} label={t("e1rmLabel", { name: ex.name })} valueLabel={t("e1rmShort")} height={170} />
              </View>
            </Card>
          </Stagger>
        ) : null}

        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("yourSettings")}</SectionTitle>
            <View style={{ gap: 18, marginTop: 16 }}>
              <Field label={t("weightStep", { unit: tc("unit.kg") })} hint={t("weightStepHint")}>
                <Stepper value={increment} onChange={setIncrement} step={0.25} min={0} max={20} label={t("weightStepLabel")} />
              </Field>
              <Field label={t("restSec")}>
                <Stepper value={rest} onChange={setRest} step={15} min={0} max={600} decimals={0} label={t("rest")} />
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
              <Field label={t("machine")}>
                <Input value={machine} onChangeText={setMachine} placeholder={t("machinePh")} maxLength={120} accessibilityLabel={t("machine")} />
              </Field>
              <Field label={t("note")}>
                <Input value={note} onChangeText={setNote} maxLength={500} multiline accessibilityLabel={t("note")} />
              </Field>
            </View>
            {status ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14 }}>
                {status === "saved" ? <Check size={16} color={c.ink} strokeWidth={3} /> : null}
                <Txt variant="smallStrong" tone={status === "saved" ? "ink" : "danger"}>
                  {status === "saved" ? tc("act.saved") : status}
                </Txt>
              </View>
            ) : null}
            <View style={{ gap: 10, marginTop: 16 }}>
              <Button
                label={t("saveSettings")}
                size="lg"
                busy={busy}
                onPress={() =>
                  void patch({ prefs: { increment, repMin, repMax: Math.max(repMin, repMax), restSec: rest, machineSetting: machine.trim() || null, note: note.trim() || null } })
                }
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                {!ex.injured ? <Button label={t("flagPain")} icon={TriangleAlert} variant="secondary" style={{ flex: 1 }} onPress={() => void patch({ prefs: { injured: true } })} /> : null}
                <Button
                  label={ex.archived ? t("showInLibrary") : ex.custom ? t("archive") : tn("lib.hide")}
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
            <SectionTitle>{t("history")}</SectionTitle>
            {sessions.length === 0 ? (
              <Txt variant="small" tone="muted" style={{ marginTop: 8 }}>
                {t("notDone")}
              </Txt>
            ) : null}
            <View style={{ marginTop: 6 }}>
              {sessions.slice(0, 30).map((s, j) => (
                <View key={s.sessionId}>
                  {j ? <Divider /> : null}
                  <Press onPress={() => router.push(`/session/${s.sessionId}`)} scaleTo={0.98} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, minHeight: 52 }}>
                    <Txt variant="smallStrong">{fmtDay(s.date, lang, true)}</Txt>
                    <Txt variant="small" tone="muted" tabular numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>
                      {s.sets
                        .filter((x) => x.kind !== "warmup")
                        .map((x) => (ex.loadType === "duration" ? `${x.reps}s` : ex.loadType === "cardio" ? `${x.reps} ${tc("unit.min")}` : `${units.w(x.weightKg)}×${x.reps}`))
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
