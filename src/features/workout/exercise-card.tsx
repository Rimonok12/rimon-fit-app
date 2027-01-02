/**
 * One exercise in a workout: header with the muscle map, last time's sets and
 * the progression hint, the warm-up ramp, then one row per set with kg and
 * reps steppers and a tick button.
 */
import { router } from "expo-router";
import { Check, ChevronDown, Ellipsis, Flame, Play, Plus, Repeat2, Target, TrendingDown, TrendingUp, Trophy, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Animated, { LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { haptics } from "@/device/haptics";
import { useCan } from "@/data/store";
import { cuesFor } from "@/i18n/cues";
import type { T } from "@/i18n/core";
import { common } from "@/i18n/dict/common";
import { workout } from "@/i18n/dict/workout";
import { equipmentLabel, muscleLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import type { Exercise } from "@/shared/plan";
import type { Suggestion } from "@/shared/progression";
import { e1rm, isTopSet, type SetKind } from "@/shared/strength";
import { warmupRamp } from "@/shared/warmup";
import type { SessionExerciseRow, SetRow } from "@/shared/workout-ops";
import type { PastSession } from "@/logic/views";
import { Stepper } from "@/ui/controls";
import { MuscleMap } from "@/ui/graphics";
import { Appear, IconButton, Press, Txt } from "@/ui/kit";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";
import { useUnits, type Units } from "../app-hooks";
import { suggestionFor, type Draft } from "./drafts";

const KIND_ORDER: SetKind[] = ["working", "warmup", "drop", "failure"];

/** The progression advice as a sentence in the reader's language (null when there is none). Same as the web card. */
function suggestionText(t: T<(typeof workout)["en"]>, s: Suggestion, ex: Exercise, units: Units): string | null {
  const range = { min: ex.repMin, max: ex.repMax };
  if (s.reason === "none") return null;
  if (ex.loadType === "duration") {
    if (s.reason === "start") return t("sug.startHold", range);
    return s.reason === "increase" ? t("sug.holdUp") : t("sug.holdRepeat");
  }
  if (s.reason === "start" || s.weightKg === null) return t("sug.start", range);
  const load = { kg: units.w(s.weightKg), unit: units.label };
  if (s.reason === "increase") return t("sug.increase", { ...load, max: ex.repMax });
  if (s.reason === "reduce") return t("sug.reduce", { ...load, min: ex.repMin });
  return t("sug.repeat", load);
}

export interface ExerciseCardProps {
  sx: SessionExerciseRow;
  ex: Exercise;
  sets: SetRow[];
  drafts: Draft[];
  last: PastSession[];
  best: { e1rm: number; heaviest: number } | undefined;
  stalled: boolean;
  warmups: boolean;
  groupLabel: string | null;
  rpeFor: string | null;
  onDraft: (index: number, patch: Partial<Draft>) => void;
  onComplete: (index: number) => void;
  onEditSet: (set: SetRow, patch: Partial<SetRow>) => void;
  onUncomplete: (set: SetRow) => void;
  onAddSet: () => void;
  onRemoveDraft: () => void;
  onLogWarmup: (weightKg: number, reps: number) => void;
  onMenu: () => void;
  onSwap: () => void;
  onRpe: (set: SetRow, rpe: number | null) => void;
}

export function ExerciseCard(p: ExerciseCardProps) {
  const { ex, sx, sets, drafts, last, best } = p;
  const { c, dark } = useTheme();
  const t = useT(workout);
  const tc = useT(common);
  const { lang } = useLang();
  const units = useUnits();
  const hints = useCan("progression_hints");
  const [open, setOpen] = useState(false);
  const suggestion = suggestionFor(ex, last, units.unit);
  const advice = hints ? suggestionText(t, suggestion, ex, units) : null;
  const prevTop = (last[0]?.sets ?? []).filter(isTopSet);
  const doneWorking = sets.filter((s) => s.kind !== "warmup").length;
  const allDone = drafts.length === 0 && sets.length > 0;
  const firstDraftKg = drafts[0]?.weightKg ?? (hints ? suggestion.weightKg : prevTop[0]?.weightKg) ?? 0;
  const ramp = p.warmups && ex.compound && ex.loadType === "weight" && sets.length === 0 && firstDraftKg > 0 ? warmupRamp(firstDraftKg, ex.equipment) : [];
  const kgStep = ex.loadType === "bodyweight" ? ex.increment || 2.5 : ex.increment || 1;
  const kgMin = ex.loadType === "bodyweight" ? -150 : 0;

  let workingNo = 0;
  const labelFor = (kind: SetKind) => {
    if (kind === "warmup") return t("set.warmup");
    if (kind === "drop") return t("set.drop");
    workingNo++;
    return String(workingNo);
  };
  let topIndex = -1;
  const SuggestIcon = suggestion.reason === "increase" ? TrendingUp : suggestion.reason === "reduce" ? TrendingDown : suggestion.reason === "start" ? Target : Repeat2;
  const range = ex.loadType === "duration" ? t("secRange", { min: ex.repMin, max: ex.repMax }) : ex.loadType === "cardio" ? tc("unit.min") : `${ex.repMin}-${ex.repMax}`;
  const cues = cuesFor(ex, lang);

  return (
    <View
      accessibilityLabel={ex.name}
      testID={`exercise-${ex.id}`}
      style={[
        styles.card,
        { backgroundColor: c.card, borderColor: dark ? c.border : "rgba(226,226,218,0.7)" },
        !dark && styles.shadow,
        p.groupLabel ? { borderLeftWidth: 4, borderLeftColor: c.chart1 } : null,
      ]}
    >
      <View style={styles.header}>
        <Press
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={ex.name}
          scaleTo={0.98}
          style={styles.headerMain}
        >
          <View style={[styles.thumb, { backgroundColor: c.soft }]}>
            <MuscleMap primary={ex.muscle} secondary={ex.secondary} width={46} />
          </View>
          <View style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
            {p.groupLabel ? (
              <Txt variant="label" tone="ink" style={{ fontSize: 10.5 }}>
                {p.groupLabel}
              </Txt>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Txt variant="h3" numberOfLines={2} style={{ flexShrink: 1 }}>
                {ex.name}
              </Txt>
              <ChevronDown size={16} color={c.mutedForeground} style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }} />
            </View>
            <Txt variant="caption" tone="muted" numberOfLines={2} style={{ fontFamily: FONT.medium, fontSize: 13 }}>
              {muscleLabel(ex.muscle, lang)} · {equipmentLabel(ex.equipment, lang)} · {sx.targetSets}×{range}
              {ex.machineSetting ? ` · ${ex.machineSetting}` : ""}
            </Txt>
          </View>
        </Press>
        <IconButton icon={Repeat2} label={t("swap", { name: ex.name })} onPress={p.onSwap} size={44} iconSize={18} />
        <IconButton icon={Ellipsis} label={t("moreFor", { name: ex.name })} onPress={p.onMenu} size={44} iconSize={18} testID={`menu-${ex.id}`} />
      </View>

      {open ? (
        <Appear duration={260} style={[styles.cues, { backgroundColor: c.soft }]}>
          {cues.map((cue) => (
            <View key={cue} style={{ flexDirection: "row", gap: 9 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.chart1, marginTop: 8 }} />
              <Txt variant="small" style={{ flex: 1 }}>
                {cue}
              </Txt>
            </View>
          ))}
          {ex.note ? (
            <Txt variant="small" tone="muted" style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
              {t("note", { note: ex.note })}
            </Txt>
          ) : null}
          <Press
            onPress={() => router.push({ pathname: "/library/[id]", params: { id: ex.id } })}
            accessibilityRole="button"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: c.primaryTint, marginTop: 2 }}
          >
            <Play size={13} color={c.ink} strokeWidth={2.6} />
            <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.ink }}>
              {lang === "bn" ? "অ্যানিমেটেড ডেমো ও মাসল দেখুন" : "View animated demo & muscles"}
            </Text>
          </Press>
        </Appear>
      ) : null}

      {ex.loadType !== "cardio" ? (
        <View style={styles.badges}>
          {prevTop.length ? (
            <View style={[styles.badge, { backgroundColor: c.muted }]}>
              <Text style={[styles.badgeText, { color: c.mutedForeground }]} numberOfLines={2}>
                {t("last", { list: prevTop.map((s) => (ex.loadType === "duration" ? t("secShort", { n: s.reps }) : `${units.w(s.weightKg)}×${s.reps}`)).join(", ") })}
              </Text>
            </View>
          ) : null}
          {advice ? (
            <View
              testID={`hint-${ex.id}`}
              style={[styles.badge, { backgroundColor: suggestion.reason === "increase" ? c.primary : suggestion.reason === "reduce" ? c.warnSoft : c.soft }]}
            >
              <SuggestIcon size={14} strokeWidth={2.5} color={suggestion.reason === "increase" ? c.primaryForeground : suggestion.reason === "reduce" ? c.warn : c.foreground} />
              <Text
                numberOfLines={2}
                style={[styles.badgeText, { fontFamily: FONT.semibold, color: suggestion.reason === "increase" ? c.primaryForeground : suggestion.reason === "reduce" ? c.warn : c.foreground }]}
              >
                {advice}
              </Text>
            </View>
          ) : null}
          {p.stalled && hints ? (
            <Press onPress={p.onSwap} style={[styles.badge, { backgroundColor: c.warnSoft }]} accessibilityRole="button" accessibilityLabel={t("stalled")}>
              <Flame size={14} color={c.warn} strokeWidth={2.5} />
              <Text style={[styles.badgeText, { color: c.warn, fontFamily: FONT.semibold }]}>{t("stalled")}</Text>
            </Press>
          ) : null}
        </View>
      ) : null}

      {ramp.length ? (
        <View style={{ marginTop: 14 }}>
          <Txt variant="label" tone="muted" style={{ marginBottom: 8 }}>
            {t("warmup")}
          </Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ramp.map((w) => (
              <Press
                key={`${w.weightKg}-${w.reps}`}
                haptic="tick"
                onPress={() => p.onLogWarmup(w.weightKg, w.reps)}
                accessibilityRole="button"
                accessibilityLabel={t("logWarmup", { kg: units.w(w.weightKg), unit: units.label, reps: w.reps })}
                style={[styles.warm, { borderColor: c.input }]}
              >
                <Text style={[styles.warmText, { color: c.foreground }]}>
                  {units.w(w.weightKg)} × {w.reps}
                </Text>
              </Press>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 12, gap: 6 }} accessibilityLabel={t("setsOf", { name: ex.name })}>
        {sets.map((s) => {
          const label = labelFor(s.kind);
          if (isTopSet(s)) topIndex++;
          const est = ex.loadType === "weight" ? e1rm(s.weightKg, s.reps) : 0;
          const pr = s.kind !== "warmup" && !!best && ((best.e1rm > 0 && est > best.e1rm) || (best.heaviest > 0 && s.weightKg > best.heaviest && ex.loadType !== "duration"));
          const prev = s.kind === "warmup" ? undefined : prevTop[topIndex];
          return (
            <Animated.View key={s.id} layout={LinearTransition.duration(220)}>
              <SetLine
                ex={ex}
                label={label}
                kind={s.kind}
                weightKg={s.weightKg}
                reps={s.reps}
                prevKg={prev?.weightKg}
                prevReps={prev?.reps}
                done
                pr={pr}
                kgStep={kgStep}
                kgMin={kgMin}
                onKind={(kind) => p.onEditSet(s, { kind })}
                onWeight={(v) => p.onEditSet(s, { weightKg: v })}
                onReps={(v) => p.onEditSet(s, { reps: Math.round(v) })}
                onCheck={() => p.onUncomplete(s)}
              />
              {p.rpeFor === s.id && ex.loadType !== "cardio" ? <RpeChips value={s.rpe} onPick={(v) => p.onRpe(s, v)} /> : null}
            </Animated.View>
          );
        })}
        {drafts.map((d, i) => {
          const label = labelFor(d.kind);
          const prev = d.kind === "warmup" ? undefined : prevTop[doneWorking + i];
          return (
            <Animated.View key={`d${i}`} layout={LinearTransition.duration(220)}>
              <SetLine
                ex={ex}
                label={label}
                kind={d.kind}
                weightKg={d.weightKg}
                reps={d.reps}
                prevKg={prev?.weightKg}
                prevReps={prev?.reps}
                done={false}
                pr={false}
                kgStep={kgStep}
                kgMin={kgMin}
                onKind={(kind) => p.onDraft(i, { kind })}
                onWeight={(v) => p.onDraft(i, { weightKg: v, touched: true })}
                onReps={(v) => p.onDraft(i, { reps: v, touched: true })}
                onCheck={() => p.onComplete(i)}
                testID={`todo-${ex.id}-${i}`}
              />
            </Animated.View>
          );
        })}
      </View>

      <View style={styles.footer}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Press onPress={p.onAddSet} haptic="tick" accessibilityRole="button" accessibilityLabel={`${t("addSet")}: ${ex.name}`} style={styles.footBtn}>
            <Plus size={17} color={c.ink} strokeWidth={2.6} />
            <Text style={[styles.footText, { color: c.ink }]}>{t("addSet")}</Text>
          </Press>
          {drafts.length > 0 ? (
            <Press onPress={p.onRemoveDraft} haptic="tick" accessibilityRole="button" accessibilityLabel={`${t("removeSet")}: ${ex.name}`} style={styles.footBtn}>
              <X size={17} color={c.mutedForeground} strokeWidth={2.6} />
              <Text style={[styles.footText, { color: c.mutedForeground }]}>{t("removeSet")}</Text>
            </Press>
          ) : null}
        </View>
        {allDone ? (
          <Appear from="fade" duration={260} style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingRight: 6 }}>
            <Check size={16} color={c.success} strokeWidth={3} />
            <Text style={[styles.footText, { color: c.success }]}>{tc("act.done")}</Text>
          </Appear>
        ) : null}
      </View>
    </View>
  );
}

function SetLine({
  ex,
  label,
  kind,
  weightKg,
  reps,
  prevKg,
  prevReps,
  done,
  pr,
  kgStep,
  kgMin,
  onKind,
  onWeight,
  onReps,
  onCheck,
  testID,
}: {
  ex: Exercise;
  label: string;
  kind: SetKind;
  weightKg: number;
  reps: number;
  prevKg?: number;
  prevReps?: number;
  done: boolean;
  pr: boolean;
  kgStep: number;
  kgMin: number;
  onKind: (k: SetKind) => void;
  onWeight: (v: number) => void;
  onReps: (v: number) => void;
  onCheck: () => void;
  testID?: string;
}) {
  const { c } = useTheme();
  const t = useT(workout);
  const tc = useT(common);
  const units = useUnits();
  const nextKind = KIND_ORDER[(KIND_ORDER.indexOf(kind) + 1) % KIND_ORDER.length]!;
  const showKg = ex.loadType === "weight" || ex.loadType === "bodyweight";
  const repsLabel = ex.loadType === "duration" ? t("set.sec") : ex.loadType === "cardio" ? tc("unit.min") : tc("unit.reps");
  const kindName = tc(`kind.${kind}`);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (done) pop.set(withSequence(withTiming(0.7, { duration: 1 }), withSpring(1, { damping: 9, stiffness: 260 })));
  }, [done, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const kindBg = pr ? c.primary : kind === "warmup" ? c.warnSoft : kind === "drop" ? c.muted : "transparent";
  const kindFg = pr ? c.primaryForeground : kind === "warmup" ? c.warn : kind === "drop" ? c.mutedForeground : c.foreground;
  return (
    <View testID={testID ?? undefined} style={[styles.setRow, { backgroundColor: done ? c.primaryTint : "transparent" }]}>
      <Press
        onPress={() => onKind(nextKind)}
        haptic="tick"
        accessibilityRole="button"
        accessibilityLabel={pr ? t("set.kindPr", { kind: kindName }) : t("set.kind", { kind: kindName })}
        style={[styles.kind, { backgroundColor: kindBg }]}
        hitSlop={6}
      >
        {pr ? <Trophy size={15} color={kindFg} strokeWidth={2.6} /> : <Text style={[styles.kindText, { color: kindFg }]}>{label}</Text>}
        {kind === "failure" ? (
          <View style={[styles.fail, { backgroundColor: c.danger }]}>
            <Text style={styles.failText}>{t("set.failure")}</Text>
          </View>
        ) : null}
      </Press>
      {showKg ? (
        <Stepper
          style={{ flex: 1.15, minWidth: 0 }}
          size="sm"
          value={units.toDisplay(weightKg)}
          onChange={(v) => onWeight(units.toKg(v))}
          step={units.step(kgStep)}
          min={units.toDisplay(kgMin)}
          max={units.toDisplay(1000)}
          label={units.label}
          suffix={prevKg !== undefined ? t("set.last", { v: units.w(prevKg) }) : ex.loadType === "bodyweight" ? `+${units.label}` : units.label}
          testID={testID ? `${testID}-kg` : undefined}
        />
      ) : null}
      <Stepper
        style={{ flex: 1, minWidth: 0, marginLeft: showKg ? 4 : 0 }}
        size="sm"
        value={reps}
        onChange={onReps}
        step={ex.loadType === "duration" ? 5 : 1}
        min={0}
        max={ex.loadType === "duration" ? 3600 : 999}
        decimals={0}
        label={repsLabel}
        suffix={prevReps !== undefined ? t("set.last", { v: prevReps }) : repsLabel}
        testID={testID ? `${testID}-reps` : undefined}
      />
      <Animated.View style={popStyle}>
        <Press
          onPress={() => {
            haptics.success();
            onCheck();
          }}
          accessibilityRole="button"
          accessibilityState={{ checked: done }}
          accessibilityLabel={done ? t("set.undo", { label }) : t("set.complete", { label })}
          testID={testID ? `${testID}-check` : undefined}
          scaleTo={0.88}
          style={[styles.check, done ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.input }]}
        >
          <Check size={22} color={done ? c.primaryForeground : c.mutedForeground} strokeWidth={3} />
        </Press>
      </Animated.View>
    </View>
  );
}

function RpeChips({ value, onPick }: { value: number | null; onPick: (v: number | null) => void }) {
  const { c } = useTheme();
  const t = useT(workout);
  const opts = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];
  return (
    <Appear duration={240}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: "center", paddingVertical: 6, paddingHorizontal: 4 }} accessibilityLabel={t("rpe.aria")}>
        <Txt variant="label" tone="muted" style={{ paddingRight: 4 }}>
          {t("rpe.label")}
        </Txt>
        {opts.map((o) => (
          <Press
            key={o}
            haptic="tick"
            onPress={() => onPick(value === o ? null : o)}
            accessibilityRole="button"
            accessibilityState={{ selected: value === o }}
            accessibilityLabel={`RPE ${o}`}
            style={{ height: 40, minWidth: 46, paddingHorizontal: 10, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center", backgroundColor: value === o ? c.foreground : c.muted }}
          >
            <Text style={{ fontFamily: FONT.bold, fontSize: 14.5, color: value === o ? c.background : c.foreground }}>{o}</Text>
          </Press>
        ))}
      </ScrollView>
    </Appear>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 26, borderWidth: 1, padding: 14 },
  shadow: { boxShadow: "0px 1px 2px rgba(20,22,15,0.04), 0px 8px 22px -14px rgba(20,22,15,0.16)" },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  headerMain: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 12, minWidth: 0 },
  thumb: { width: 54, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  cues: { marginTop: 12, borderRadius: 16, padding: 12, gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6, maxWidth: "100%" },
  badgeText: { fontFamily: FONT.medium, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  warm: { height: 40, borderRadius: RADIUS.pill, borderWidth: 1.5, borderStyle: "dashed", paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  warmText: { fontFamily: FONT.bold, fontSize: 14, fontVariant: ["tabular-nums"] },
  setRow: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 18, paddingVertical: 6, paddingHorizontal: 2 },
  kind: { width: 26, height: 26, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  kindText: { fontFamily: FONT.extrabold, fontSize: 13.5, fontVariant: ["tabular-nums"] },
  fail: { position: "absolute", top: -5, right: -5, borderRadius: 8, paddingHorizontal: 4 },
  failText: { fontFamily: FONT.extrabold, fontSize: 9, color: "#fff" },
  check: { width: 40, height: 40, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  footBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 10, borderRadius: RADIUS.pill },
  footText: { fontFamily: FONT.bold, fontSize: 14.5 },
});
