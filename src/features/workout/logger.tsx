/**
 * The workout logger (same behaviour as the web app's logger): every change
 * is an op queued on the device, shown at once and synced later.
 */
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { CalendarDays, Check, ChevronLeft, Ellipsis, Plus, Timer, Trash2 } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dispatch, nowIso, uuid } from "@/data/store";
import { ensureNotificationPermission, restTimer } from "@/device/rest-timer";
import { formatDay, weekdayName } from "@/shared/dates";
import type { Exercise } from "@/shared/plan";
import { DAY_LABELS } from "@/shared/rotation";
import { e1rm, summarizeSession } from "@/shared/strength";
import type { SessionExerciseRow, SetRow, WorkoutState } from "@/shared/workout-ops";
import type { WorkoutContext } from "@/logic/views";
import { Sheet } from "@/ui/controls";
import { Button, IconButton, Press, Stagger, Stat, Txt } from "@/ui/kit";
import { SyncBadge } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";
import { ExercisePickerSheet } from "../exercise-list";
import { defaultDraft, useDrafts, type Draft } from "./drafts";
import { ExerciseCard } from "./exercise-card";
import { RestTimerBar } from "./rest-bar";
import { ConfirmSheet, ExerciseMenuSheet, NotesSheet, PlateSheet, SwapSheet, type MenuAction } from "./sheets";

function Elapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const min = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 60000));
  return <>{min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`}</>;
}

function fromIso(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y!, m! - 1, day!);
}
function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Native date dialog; returns YYYY-MM-DD. */
export function pickDate(value: string, max: string, onPick: (d: string) => void) {
  DateTimePickerAndroid.open({
    value: fromIso(value),
    mode: "date",
    maximumDate: fromIso(max),
    onChange: (e, d) => {
      if (e.type === "set" && d) onPick(toIso(d));
    },
  });
}

export function WorkoutLogger({
  state,
  ctx,
  mode,
  restBottom,
  withBack,
  onFinished,
  onDeleted,
}: {
  state: WorkoutState;
  ctx: WorkoutContext;
  mode: "live" | "edit";
  restBottom: number;
  withBack?: boolean;
  onFinished?: () => void;
  onDeleted?: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const session = state.session!;
  const [drafts, saveDrafts, clearDrafts] = useDrafts(session.id);
  const library = ctx.library;
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  const [rpeFor, setRpeFor] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<SessionExerciseRow | null>(null);
  const [swapFor, setSwapFor] = useState<SessionExerciseRow | null>(null);
  const [platesFor, setPlatesFor] = useState<{ sx: SessionExerciseRow; kg: number } | null>(null);
  const [notesFor, setNotesFor] = useState<SessionExerciseRow | null>(null);
  const [removing, setRemoving] = useState<SessionExerciseRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [options, setOptions] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<string, number>());
  const live = mode === "live" && session.status === "active";

  // keep the screen on during a live workout, and ask once for the rest alert permission
  useEffect(() => {
    if (!live) return;
    void activateKeepAwakeAsync("workout").catch(() => {});
    void ensureNotificationPermission();
    return () => {
      void deactivateKeepAwake("workout").catch(() => {});
    };
  }, [live]);

  const setsBySx = useMemo(() => {
    const m = new Map<string, SetRow[]>();
    for (const s of state.sets) (m.get(s.sessionExerciseId) ?? m.set(s.sessionExerciseId, []).get(s.sessionExerciseId)!).push(s);
    return m;
  }, [state.sets]);

  const draftsFor = (sx: SessionExerciseRow, ex: Exercise): Draft[] => {
    const sets = setsBySx.get(sx.id) ?? [];
    const doneWorking = sets.filter((s) => s.kind !== "warmup").length;
    const needed = Math.max(0, sx.targetSets - doneWorking);
    const stored = (drafts[sx.id] ?? []).slice(0, needed);
    const lastWorking = [...sets].reverse().find((s) => s.kind === "working" || s.kind === "failure");
    const out = [...stored];
    while (out.length < needed) out.push(defaultDraft(ex, ctx.last[ex.id] ?? [], doneWorking + out.length, lastWorking ? lastWorking.weightKg : null));
    return out;
  };

  const inSession = useMemo(() => new Set(state.exercises.map((e) => e.exerciseId)), [state.exercises]);
  const nextPosition = (sxId: string) => {
    const sets = setsBySx.get(sxId) ?? [];
    return sets.length ? Math.max(...sets.map((s) => s.position)) + 1 : 0;
  };
  const groupMembers = (sx: SessionExerciseRow) => (sx.group ? state.exercises.filter((e) => e.group === sx.group) : [sx]);

  const startRest = (sx: SessionExerciseRow, ex: Exercise, kind: Draft["kind"]) => {
    if (!live) return;
    const members = groupMembers(sx);
    const idx = members.findIndex((m) => m.id === sx.id);
    if (idx >= 0 && idx < members.length - 1) {
      const y = positions.current.get(members[idx + 1]!.id);
      if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
      return;
    }
    const seconds = kind === "warmup" ? Math.min(60, ex.restSec) : ex.restSec;
    restTimer.start(seconds, `After ${ex.name}`);
  };

  const logSet = (sx: SessionExerciseRow, ex: Exercise, d: Draft) => {
    const id = uuid();
    dispatch({
      type: "set.upsert",
      data: {
        id,
        sessionExerciseId: sx.id,
        position: nextPosition(sx.id),
        weightKg: ex.loadType === "weight" || ex.loadType === "bodyweight" ? d.weightKg : 0,
        reps: Math.round(d.reps),
        kind: d.kind,
        rpe: null,
        distanceKm: d.distanceKm ?? null,
        inclinePct: null,
        speedKmh: null,
        doneAt: nowIso(),
      },
    });
    setRpeFor(d.kind === "warmup" ? null : id);
    startRest(sx, ex, d.kind);
  };

  const complete = (sx: SessionExerciseRow, ex: Exercise, i: number) => {
    const list = draftsFor(sx, ex);
    const d = list[i];
    if (!d) return;
    logSet(sx, ex, d);
    saveDrafts((prev) => ({ ...prev, [sx.id]: list.filter((_, j) => j !== i) }));
  };

  const editSet = (set: SetRow, patch: Partial<SetRow>) => dispatch({ type: "set.upsert", data: { ...set, ...patch } });

  const uncomplete = (sx: SessionExerciseRow, ex: Exercise, set: SetRow) => {
    const list = draftsFor(sx, ex);
    dispatch({ type: "set.delete", data: { id: set.id } });
    saveDrafts((prev) => ({ ...prev, [sx.id]: [{ weightKg: set.weightKg, reps: set.reps, kind: set.kind, touched: true }, ...list] }));
  };

  const upsertSx = (sx: SessionExerciseRow, patch: Partial<SessionExerciseRow>) => dispatch({ type: "sx.upsert", data: { ...sx, ...patch } });

  const onMenu = (a: MenuAction) => {
    const sx = menuFor;
    if (!sx) return;
    const ex = byId.get(sx.exerciseId)!;
    const i = state.exercises.findIndex((e) => e.id === sx.id);
    setMenuFor(null);
    switch (a) {
      case "swap":
        setSwapFor(sx);
        break;
      case "plates": {
        const kg = draftsFor(sx, ex)[0]?.weightKg ?? (setsBySx.get(sx.id) ?? []).at(-1)?.weightKg ?? 60;
        setPlatesFor({ sx, kg });
        break;
      }
      case "notes":
        setNotesFor(sx);
        break;
      case "superset": {
        const next = state.exercises[i + 1];
        if (!next) break;
        const key = next.group ?? sx.group ?? `s${uuid().slice(0, 4)}`;
        upsertSx(sx, { group: key });
        if (next.group !== key) upsertSx(next, { group: key });
        break;
      }
      case "unsuperset": {
        const members = groupMembers(sx);
        upsertSx(sx, { group: null });
        if (members.length === 2) {
          const other = members.find((m) => m.id !== sx.id);
          if (other) upsertSx(other, { group: null });
        }
        break;
      }
      case "up":
      case "down": {
        const j = a === "up" ? i - 1 : i + 1;
        const other = state.exercises[j];
        if (!other) break;
        upsertSx(sx, { position: other.position });
        upsertSx(other, { position: sx.position });
        break;
      }
      case "pain":
      case "clear-pain": {
        const injured = a === "pain";
        dispatch({ type: "exercise.prefs", data: { exerciseId: ex.id, injured } });
        if (injured) setSwapFor(sx);
        break;
      }
      case "remove": {
        if ((setsBySx.get(sx.id) ?? []).length > 0) setRemoving(sx);
        else dispatch({ type: "sx.delete", data: { id: sx.id } });
        break;
      }
    }
  };

  const doSwap = (sx: SessionExerciseRow, to: Exercise) => {
    const logged = setsBySx.get(sx.id) ?? [];
    setSwapFor(null);
    if (logged.length === 0) {
      upsertSx(sx, { exerciseId: to.id, swappedFrom: sx.swappedFrom ?? sx.exerciseId });
      saveDrafts((prev) => ({ ...prev, [sx.id]: [] }));
      return;
    }
    // sets already logged stay with the old exercise; the rest moves to the new one
    const doneWorking = logged.filter((s) => s.kind !== "warmup").length;
    const remaining = Math.max(1, sx.targetSets - doneWorking);
    for (const e of state.exercises.filter((x) => x.position > sx.position)) upsertSx(e, { position: e.position + 1 });
    upsertSx(sx, { targetSets: doneWorking });
    dispatch({
      type: "sx.upsert",
      data: { id: uuid(), sessionId: session.id, exerciseId: to.id, position: sx.position + 1, targetSets: remaining, group: sx.group, swappedFrom: sx.exerciseId, note: null },
    });
  };

  const addExercise = (ex: Exercise) => {
    setAdding(false);
    const pos = state.exercises.length ? Math.max(...state.exercises.map((e) => e.position)) + 1 : 0;
    dispatch({
      type: "sx.upsert",
      data: { id: uuid(), sessionId: session.id, exerciseId: ex.id, position: pos, targetSets: ex.category === "cardio" ? 1 : 3, group: null, swappedFrom: null, note: null },
    });
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250);
  };

  const plannedTotal = state.exercises.reduce((n, sx) => n + sx.targetSets, 0);
  const doneTotal = state.sets.filter((s) => s.kind !== "warmup").length;
  const progress = plannedTotal ? Math.min(1, doneTotal / plannedTotal) : 0;
  const [barW, setBarW] = useState(0);
  const bar = useSharedValue(0);
  useEffect(() => {
    bar.set(withTiming(progress * barW, { duration: 520, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [progress, barW, bar]);
  const barStyle = useAnimatedStyle(() => ({ width: bar.get() }));

  const summary = summarizeSession(state.sets, session.startedAt, session.finishedAt ?? nowIso());
  const prCount = state.sets.filter((s) => {
    const sx = state.exercises.find((e) => e.id === s.sessionExerciseId);
    const ex = sx ? byId.get(sx.exerciseId) : undefined;
    const b = ex ? ctx.best[ex.id] : undefined;
    if (!ex || !b || s.kind === "warmup") return false;
    const est = ex.loadType === "weight" ? e1rm(s.weightKg, s.reps) : 0;
    return (b.e1rm > 0 && est > b.e1rm) || (b.heaviest > 0 && s.weightKg > b.heaviest);
  }).length;

  const groupNames = new Map<string, string>();
  for (const sx of state.exercises) if (sx.group && !groupNames.has(sx.group)) groupNames.set(sx.group, `Superset ${String.fromCharCode(65 + groupNames.size)}`);

  const finish = () => {
    dispatch({ type: "session.update", data: { id: session.id, status: "done", finishedAt: nowIso() } });
    restTimer.stop();
    void deactivateKeepAwake("workout").catch(() => {});
    setFinishing(false);
    clearDrafts();
    onFinished?.();
  };

  const deleteWorkout = () => {
    dispatch({ type: "session.delete", data: { id: session.id } });
    restTimer.stop();
    setOptions(false);
    clearDrafts();
    onDeleted?.();
  };

  const swapTarget = swapFor ? (byId.get(swapFor.exerciseId) ?? null) : null;
  const menuEx = menuFor ? (byId.get(menuFor.exerciseId) ?? null) : null;
  const menuIndex = menuFor ? state.exercises.findIndex((e) => e.id === menuFor.id) : -1;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: c.background, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {withBack ? <IconButton icon={ChevronLeft} label="Back" variant="plain" iconSize={26} size={40} style={{ marginLeft: -8 }} onPress={() => router.back()} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Press
                onPress={() => pickDate(session.date, ctx.today, (d) => dispatch({ type: "session.update", data: { id: session.id, date: d } }))}
                accessibilityRole="button"
                accessibilityLabel={`Workout date ${weekdayName(session.date)} ${formatDay(session.date)}. Tap to change.`}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, borderRadius: RADIUS.pill, paddingHorizontal: 11, backgroundColor: c.muted }}
                hitSlop={6}
              >
                <CalendarDays size={15} color={c.foreground} strokeWidth={2.4} />
                <Text style={{ fontFamily: FONT.semibold, fontSize: 13.5, color: c.foreground }}>
                  {weekdayName(session.date, true)}, {formatDay(session.date)}
                </Text>
              </Press>
              {live ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Timer size={15} color={c.mutedForeground} strokeWidth={2.4} />
                  <Text style={{ fontFamily: FONT.semibold, fontSize: 13.5, color: c.mutedForeground, fontVariant: ["tabular-nums"] }}>
                    <Elapsed startedAt={session.startedAt} />
                  </Text>
                </View>
              ) : (
                <Txt variant="caption" tone="muted">
                  {session.status === "done" ? "Completed" : "In progress"}
                </Txt>
              )}
            </View>
            <Text numberOfLines={1} style={{ fontFamily: FONT.extrabold, fontSize: 23, letterSpacing: -0.5, color: c.foreground, marginTop: 6 }} accessibilityRole="header">
              {DAY_LABELS[session.dayType]} <Text style={{ color: c.mutedForeground }}>· {session.variant}</Text>
            </Text>
          </View>
          <SyncBadge />
          <IconButton icon={Ellipsis} label="Workout options" onPress={() => setOptions(true)} />
          {session.status === "active" ? <Button label="Finish" size="md" onPress={() => setFinishing(true)} style={{ paddingHorizontal: 18 }} testID="finish-open" /> : null}
        </View>
        <View
          onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
          accessibilityRole="progressbar"
          accessibilityLabel={`${doneTotal} of ${plannedTotal} sets done`}
          style={{ marginTop: 12, height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: c.muted }}
        >
          <Animated.View style={[{ height: 7, borderRadius: 4, backgroundColor: c.chart1 }, barStyle]} />
        </View>
      </View>

      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 12, paddingBottom: restBottom + 120 }}>
        <View style={{ gap: 12 }}>
          {state.exercises.map((sx, i) => {
            const ex = byId.get(sx.exerciseId);
            if (!ex) return null;
            const sets = setsBySx.get(sx.id) ?? [];
            const linkedNext = i < state.exercises.length - 1 && sx.group && state.exercises[i + 1]?.group === sx.group;
            return (
              <View key={sx.id} onLayout={(e) => positions.current.set(sx.id, e.nativeEvent.layout.y)}>
                <Stagger index={i}>
                  <ExerciseCard
                    sx={sx}
                    ex={ex}
                    sets={sets}
                    drafts={draftsFor(sx, ex)}
                    last={ctx.last[ex.id] ?? []}
                    best={ctx.best[ex.id]}
                    stalled={ctx.stalled.includes(ex.id)}
                    warmups={ctx.settings.warmupRamp}
                    groupLabel={sx.group ? (groupNames.get(sx.group) ?? null) : null}
                    rpeFor={rpeFor}
                    onDraft={(index, patch) => {
                      const list = draftsFor(sx, ex);
                      // a new weight carries down to the later sets not edited yet
                      const next = list.map((d, j) => (j === index ? { ...d, ...patch } : j > index && patch.weightKg !== undefined && !d.touched ? { ...d, weightKg: patch.weightKg } : d));
                      saveDrafts((prev) => ({ ...prev, [sx.id]: next }));
                    }}
                    onComplete={(index) => complete(sx, ex, index)}
                    onEditSet={editSet}
                    onUncomplete={(set) => uncomplete(sx, ex, set)}
                    onAddSet={() => upsertSx(sx, { targetSets: sx.targetSets + 1 })}
                    onRemoveDraft={() => {
                      const list = draftsFor(sx, ex);
                      upsertSx(sx, { targetSets: Math.max(0, sx.targetSets - 1) });
                      saveDrafts((prev) => ({ ...prev, [sx.id]: list.slice(0, -1) }));
                    }}
                    onLogWarmup={(weightKg, reps) => logSet(sx, ex, { weightKg, reps, kind: "warmup" })}
                    onMenu={() => setMenuFor(sx)}
                    onSwap={() => setSwapFor(sx)}
                    onRpe={(set, rpe) => editSet(set, { rpe })}
                  />
                </Stagger>
                {linkedNext ? <View style={{ marginLeft: 26, width: 4, height: 12, marginBottom: -12, backgroundColor: c.chart1 }} /> : null}
              </View>
            );
          })}
        </View>
        <Button label="Add exercise" icon={Plus} variant="outline" size="lg" onPress={() => setAdding(true)} style={{ marginTop: 16 }} />
        {session.status === "active" ? <Button label="Finish workout" icon={Check} size="lg" onPress={() => setFinishing(true)} style={{ marginTop: 10 }} /> : null}
      </ScrollView>

      {live ? <RestTimerBar bottom={restBottom} /> : null}

      <ExerciseMenuSheet
        open={!!menuFor}
        onClose={() => setMenuFor(null)}
        ex={menuEx}
        grouped={!!menuFor?.group}
        canUp={menuIndex > 0}
        canDown={menuIndex >= 0 && menuIndex < state.exercises.length - 1}
        canSuperset={menuIndex >= 0 && menuIndex < state.exercises.length - 1}
        onAction={onMenu}
      />
      <SwapSheet open={!!swapFor} onClose={() => setSwapFor(null)} target={swapTarget} library={library} inSession={inSession} onPick={(to) => swapFor && doSwap(swapFor, to)} />
      {platesFor ? (
        <PlateSheet open onClose={() => setPlatesFor(null)} ex={byId.get(platesFor.sx.exerciseId) ?? null} initialKg={platesFor.kg} barKg={ctx.settings.barKg} plates={ctx.settings.plates} />
      ) : null}
      {notesFor ? (
        <NotesSheet
          open
          onClose={() => setNotesFor(null)}
          ex={byId.get(notesFor.exerciseId) ?? null}
          onSave={(v) => {
            dispatch({ type: "exercise.prefs", data: { exerciseId: notesFor.exerciseId, note: v.note, machineSetting: v.machineSetting } });
            setNotesFor(null);
          }}
        />
      ) : null}
      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remove exercise?"
        description={removing ? `${byId.get(removing.exerciseId)?.name ?? "This exercise"} and its ${(setsBySx.get(removing.id) ?? []).length} logged sets leave this workout.` : undefined}
        confirm="Remove"
        danger
        onConfirm={() => {
          if (removing) dispatch({ type: "sx.delete", data: { id: removing.id } });
          setRemoving(null);
        }}
      />
      <ExercisePickerSheet open={adding} onClose={() => setAdding(false)} title="Add exercise" library={library} exclude={inSession} onPick={addExercise} />

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?" description="Planned sets you did not tick are not saved.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {[
            ["Duration", summary.durationMin !== null ? `${summary.durationMin} min` : "-"],
            ["Sets", String(summary.hardSets)],
            ["Volume", `${summary.volumeKg.toLocaleString("en-US")} kg`],
            ["Records", String(prCount)],
          ].map(([k, v]) => (
            <Stat key={k} label={k!} value={v!} style={{ width: "48%", flexGrow: 1 }} />
          ))}
        </View>
        <View style={{ gap: 10, marginTop: 18 }}>
          <Button label="Finish and save" icon={Check} size="lg" onPress={finish} testID="finish-confirm" />
          <Button label="Keep going" size="lg" variant="secondary" onPress={() => setFinishing(false)} />
        </View>
      </Sheet>

      <Sheet open={options} onClose={() => setOptions(false)} title="Workout options">
        <Txt variant="small" tone="muted">
          Deleting removes this workout and all {state.sets.length} logged {state.sets.length === 1 ? "set" : "sets"} from your history.
        </Txt>
        <Button label="Delete workout" icon={Trash2} variant="danger" size="lg" onPress={deleteWorkout} style={{ marginTop: 16 }} />
      </Sheet>
    </View>
  );
}
