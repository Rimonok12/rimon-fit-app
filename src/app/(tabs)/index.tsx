/** Today: the next workout in the rotation, or the live logger while one runs. */
import { router } from "expo-router";
import { ArrowRight, BedDouble, CalendarClock, Check, ChevronRight, Flame, Scale, Shuffle, Trophy } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/device/haptics";
import { dispatch, nowIso, uuid, useData } from "@/data/store";
import { addDays, formatDay, isFriday, weekdayName, type ISODate } from "@/shared/dates";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/shared/muscles";
import { planSession } from "@/shared/plan";
import { formatKg } from "@/shared/progression";
import { DAY_LABELS, DAY_TYPES, type DayType, type NextWorkout, type PlannedDay, type Variant } from "@/shared/rotation";
import { summarizeSession } from "@/shared/strength";
import type { TemplateSet } from "@/shared/templates";
import type { WorkoutState } from "@/shared/workout-ops";
import { todayView, type WorkoutContext } from "@/logic/views";
import { suggestionFor } from "@/features/workout/drafts";
import { pickDate, WorkoutLogger } from "@/features/workout/logger";
import { LoadingScreen } from "@/features/loading";
import { Sheet, Stepper } from "@/ui/controls";
import { MuscleMap } from "@/ui/graphics";
import { Button, Card, Divider, Pill, Press, SectionTitle, Stagger, Stat, Txt } from "@/ui/kit";
import { Screen, SyncBadge, ThemeToggle } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";
import { TAB_BAR_HEIGHT } from "./_layout";

function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function Today() {
  const data = useData();
  const insets = useSafeAreaInsets();
  const now = useMinuteClock();
  const [trainAnyway, setTrainAnyway] = useState(false);
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const view = useMemo(() => (data ? todayView(data, now) : null), [data, now]);
  const next: NextWorkout | null = view ? (view.state.kind === "active" ? { dayType: "back_biceps", variant: "A", dayNumber: 1 } : view.state.next) : null;
  const [choice, setChoice] = useState<{ dayType: DayType; variant: Variant } | null>(null);

  if (!data || !view || !next) return <LoadingScreen />;

  if (view.active && view.active.session?.status === "active") {
    return (
      <WorkoutLogger
        key={view.active.session.id}
        state={view.active}
        ctx={view.ctx}
        mode="live"
        restBottom={TAB_BAR_HEIGHT + insets.bottom + 12}
        onFinished={() => {
          setFinishedId(view.active!.session!.id);
          setTrainAnyway(false);
        }}
      />
    );
  }

  const chosen = choice ?? { dayType: next.dayType, variant: next.variant };
  const finishedHere = finishedId ? (data.sessionById.get(finishedId) ?? null) : null;
  const done = finishedHere ?? (view.state.kind === "done" ? view.doneToday : null);

  const start = (date: ISODate) => {
    const lib = data.libraryById;
    const plan = planSession(data.snapshot.templates[chosen.dayType][chosen.variant], lib);
    const sessionId = uuid();
    haptics.success();
    setFinishedId(null);
    dispatch({
      type: "session.start",
      data: {
        session: { id: sessionId, date, dayType: chosen.dayType, variant: chosen.variant, status: "active", startedAt: nowIso(), finishedAt: null, note: null },
        exercises: plan.map((p, position) => ({ id: uuid(), sessionId, exerciseId: p.exerciseId, position, targetSets: p.sets, group: p.group, swappedFrom: p.swappedFrom, note: null })),
      },
    });
  };

  const today = view.ctx.today;
  let i = 0;
  return (
    <Screen eyebrow={`${weekdayName(today)}, ${formatDay(today)}`} title={view.greeting} right={<><SyncBadge /><ThemeToggle /></>}>
      <Stagger index={i++}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -4 }}>
          <Pill tone="card" icon={Flame}>
            {view.streak.current} day streak
          </Pill>
          {view.deload.kind !== "none" ? (
            <Pill tone={view.deload.kind === "now" ? "warn" : "muted"} icon={CalendarClock}>
              {view.deload.kind === "now" ? "Time for a lighter week" : "Lighter week coming soon"}
            </Pill>
          ) : null}
        </View>
      </Stagger>

      <Stagger index={i++}>
        <WeekStrip schedule={view.schedule} today={today} />
      </Stagger>

      <View style={{ gap: 14, marginTop: 18 }}>
        <Stagger index={i++}>
          {done && !trainAnyway ? (
            <DoneCard state={done} next={finishedHere ? null : view.state.kind === "done" ? view.state.next : null} today={today} onAnother={() => setTrainAnyway(true)} />
          ) : view.state.kind === "rest" && !trainAnyway && !finishedHere ? (
            <RestCard next={next} onTrain={() => setTrainAnyway(true)} />
          ) : (
            <PlanCard ctx={view.ctx} templates={data.snapshot.templates} choice={chosen} next={next} onChoose={setChoice} onStart={start} />
          )}
        </Stagger>
        <Stagger index={i++}>
          <WeighInCard todayKg={view.weighIn.today} latest={view.weighIn.latest} avg7={view.weighIn.avg7} date={today} />
        </Stagger>
      </View>
    </Screen>
  );
}

function WeekStrip({ schedule, today }: { schedule: PlannedDay[]; today: ISODate }) {
  const { c, dark } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 6, marginTop: 18 }} accessibilityLabel="This week's plan">
      {schedule.map((d) => {
        const isToday = d.date === today;
        return (
          <View
            key={d.date}
            accessible
            accessibilityLabel={`${weekdayName(d.date)}: ${d.rest ? "rest" : `Day ${d.workout!.dayNumber} ${d.workout!.variant}`}`}
            style={{
              flex: 1,
              alignItems: "center",
              paddingVertical: 11,
              borderRadius: 22,
              backgroundColor: isToday ? c.foreground : c.card,
              borderWidth: dark && !isToday ? 1 : 0,
              borderColor: c.border,
              boxShadow: !dark && !isToday ? "0px 1px 2px rgba(20,22,15,0.04), 0px 6px 16px -12px rgba(20,22,15,0.16)" : undefined,
            }}
          >
            <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: isToday ? c.background : c.mutedForeground, opacity: isToday ? 0.75 : 1 }}>{weekdayName(d.date, true)}</Text>
            <View style={{ height: 24, justifyContent: "center", marginTop: 2 }}>
              {d.rest ? (
                <BedDouble size={18} color={isToday ? c.background : c.foreground} strokeWidth={2.2} />
              ) : (
                <Text style={{ fontFamily: FONT.extrabold, fontSize: 16, color: isToday ? c.background : c.foreground }}>
                  {d.workout!.dayNumber}
                  {d.workout!.variant}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function PlanCard({
  ctx,
  templates,
  choice,
  next,
  onChoose,
  onStart,
}: {
  ctx: WorkoutContext;
  templates: TemplateSet;
  choice: { dayType: DayType; variant: Variant };
  next: NextWorkout;
  onChoose: (c: { dayType: DayType; variant: Variant }) => void;
  onStart: (date: ISODate) => void;
}) {
  const { c } = useTheme();
  const [picking, setPicking] = useState(false);
  const [past, setPast] = useState(false);
  const [date, setDate] = useState(ctx.today);
  const lib = useMemo(() => new Map(ctx.library.map((e) => [e.id, e])), [ctx.library]);
  const plan = useMemo(() => planSession(templates[choice.dayType][choice.variant], lib), [templates, choice, lib]);
  const isNext = choice.dayType === next.dayType && choice.variant === next.variant;
  const muscles = [...new Set(plan.map((p) => lib.get(p.exerciseId)!.muscle))];

  return (
    <Card padded={false}>
      <View style={{ flexDirection: "row", gap: 12, padding: 18, paddingBottom: 14 }}>
        <View style={{ flex: 1 }}>
          <Txt variant="label" tone="ink" testID="plan-eyebrow">
            {isNext ? "Up next" : "Your pick"} · Day {DAY_TYPES.indexOf(choice.dayType) + 1} · Template {choice.variant}
          </Txt>
          <Txt variant="title" style={{ marginTop: 6 }} testID="plan-title">
            {DAY_LABELS[choice.dayType]}
          </Txt>
          <Txt variant="small" tone="muted" style={{ marginTop: 2 }}>
            {plan.length} exercises · {plan.reduce((n, p) => n + p.sets, 0)} working sets
          </Txt>
        </View>
        <MuscleMap primary={muscles[0] ?? "chest"} secondary={muscles.slice(1)} width={96} label={`Muscles: ${muscles.map((m) => MUSCLE_LABELS[m]).join(", ")}`} />
      </View>
      <Divider />
      {plan.map((p, i) => {
        const ex = lib.get(p.exerciseId)!;
        const s = suggestionFor(ex, ctx.last[ex.id] ?? []);
        return (
          <View key={p.exerciseId}>
            {i ? <Divider /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 13 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.foreground }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="strong" numberOfLines={1}>
                  {ex.name}
                </Txt>
                <Txt variant="small" tone="muted" numberOfLines={1}>
                  {p.sets} × {ex.repMin}-{ex.repMax} · {EQUIPMENT_LABELS[ex.equipment]}
                  {p.swappedFrom ? " · swapped (pain flag)" : ""}
                </Txt>
              </View>
              {s.weightKg !== null ? (
                <View style={{ borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: s.reason === "increase" ? c.primary : c.muted }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: s.reason === "increase" ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>
                    {s.reason === "increase" ? "↑ " : ""}
                    {formatKg(s.weightKg)} kg
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
      <Divider />
      <View style={{ padding: 18, gap: 10 }}>
        {past ? (
          <Press
            onPress={() => pickDate(date, ctx.today, setDate)}
            accessibilityRole="button"
            accessibilityLabel={`Workout date ${formatDay(date, true)}. Tap to change.`}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.soft, borderRadius: RADIUS.lg, paddingHorizontal: 16, minHeight: 52 }}
          >
            <Txt variant="smallStrong">Workout date</Txt>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Txt variant="strong">
                {weekdayName(date, true)} {formatDay(date, true)}
              </Txt>
              <ChevronRight size={18} color={c.mutedForeground} />
            </View>
          </Press>
        ) : null}
        <Button
          label={past && date !== ctx.today ? `Log workout for ${formatDay(date)}` : "Start workout"}
          iconRight={ArrowRight}
          size="lg"
          onPress={() => onStart(past ? date : ctx.today)}
          testID="start-workout"
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Change" icon={Shuffle} variant="secondary" style={{ flex: 1 }} onPress={() => setPicking(true)} testID="change-workout" />
          <Button label={past ? "Today" : "Past date"} icon={CalendarClock} variant="secondary" style={{ flex: 1 }} onPress={() => setPast((p) => !p)} />
        </View>
      </View>
      <Sheet open={picking} onClose={() => setPicking(false)} title="Pick a workout" description="The rotation continues from whatever you finish.">
        <View style={{ gap: 8 }}>
          {DAY_TYPES.flatMap((d) =>
            (["A", "B"] as const).map((v) => {
              const active = d === choice.dayType && v === choice.variant;
              const up = d === next.dayType && v === next.variant;
              return (
                <Press
                  key={`${d}${v}`}
                  haptic="tick"
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Day ${DAY_TYPES.indexOf(d) + 1} ${v}: ${DAY_LABELS[d]}${up ? ", up next" : ""}`}
                  onPress={() => {
                    onChoose({ dayType: d, variant: v });
                    setPicking(false);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: active ? c.foreground : c.border, backgroundColor: active ? c.foreground : c.card }}
                >
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: active ? "rgba(255,255,255,0.14)" : c.muted, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: active ? c.background : c.foreground }}>
                      {DAY_TYPES.indexOf(d) + 1}
                      {v}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontFamily: FONT.bold, fontSize: 16, color: active ? c.background : c.foreground }}>{DAY_LABELS[d]}</Text>
                  {up ? (
                    <View style={{ borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: c.primary }}>
                      <Text style={{ fontFamily: FONT.bold, fontSize: 12, color: c.primaryForeground }}>Up next</Text>
                    </View>
                  ) : null}
                </Press>
              );
            }),
          )}
        </View>
      </Sheet>
    </Card>
  );
}

function RestCard({ next, onTrain }: { next: NextWorkout; onTrain: () => void }) {
  const { c } = useTheme();
  return (
    <Card style={{ padding: 22 }}>
      <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
        <BedDouble size={26} color={c.foreground} />
      </View>
      <Txt variant="title" style={{ marginTop: 16 }}>
        Friday is rest day
      </Txt>
      <Txt tone="muted" style={{ marginTop: 6 }}>
        Muscles grow while you recover. Walk, stretch, sleep well and hit your protein.
      </Txt>
      <Txt variant="smallStrong" style={{ marginTop: 16 }}>
        Tomorrow: Day {next.dayNumber} · {DAY_LABELS[next.dayType]} ({next.variant})
      </Txt>
      <Button label="Train anyway" variant="secondary" onPress={onTrain} style={{ marginTop: 16, alignSelf: "flex-start" }} />
    </Card>
  );
}

function DoneCard({ state, next, today, onAnother }: { state: WorkoutState; next: NextWorkout | null; today: ISODate; onAnother: () => void }) {
  const { c } = useTheme();
  const s = state.session!;
  const sum = summarizeSession(state.sets, s.startedAt, s.finishedAt);
  const tomorrow = addDays(today, 1);
  return (
    <Card style={{ padding: 22 }}>
      <Animated.View entering={ZoomIn.springify().damping(12)} style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
        <Check size={26} color={c.primaryForeground} strokeWidth={3} />
      </Animated.View>
      <Txt variant="title" style={{ marginTop: 16 }} testID="workout-done">
        Workout done
      </Txt>
      <Txt tone="muted" style={{ marginTop: 2 }}>
        {DAY_LABELS[s.dayType]} · Template {s.variant}
      </Txt>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Stat label="Time" value={sum.durationMin !== null ? `${sum.durationMin}m` : "-"} style={{ flex: 1 }} />
        <Stat label="Sets" value={String(sum.hardSets)} style={{ flex: 1 }} />
        <Stat label="Volume" value={`${(sum.volumeKg / 1000).toFixed(1)}t`} style={{ flex: 1 }} />
      </View>
      {next ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 }}>
          <Trophy size={17} color={c.ink} />
          <Txt variant="smallStrong">{isFriday(tomorrow) ? "Tomorrow is Friday rest." : `Tomorrow: ${DAY_LABELS[next.dayType]} (${next.variant})`}</Txt>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
        <Button label="View" iconRight={ChevronRight} variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/session/${s.id}`)} />
        <Button label="Another workout" variant="ghost" style={{ flex: 1 }} onPress={onAnother} />
      </View>
    </Card>
  );
}

function WeighInCard({ todayKg, latest, avg7, date }: { todayKg: number | null; latest: number | null; avg7: number | null; date: ISODate }) {
  const { c } = useTheme();
  const [kg, setKg] = useState(todayKg ?? latest ?? 86);
  const [editing, setEditing] = useState(todayKg === null);
  const save = () => {
    if (dispatch({ type: "bodyweight.upsert", data: { date, weightKg: Math.round(kg * 10) / 10 } })) {
      haptics.success();
      setEditing(false);
    }
  };
  return (
    <Card>
      <SectionTitle icon={Scale} right={avg7 ? <Txt variant="caption" tone="muted" tabular>7-day avg {avg7.toFixed(1)} kg</Txt> : null}>
        Morning weigh-in
      </SectionTitle>
      {!editing && todayKg !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }} testID="weight-saved">
          <Check size={20} color={c.ink} strokeWidth={3} />
          <Txt variant="h3" style={{ flex: 1 }}>
            {formatKg(todayKg)} kg logged today
          </Txt>
          <Button label="Edit" variant="ghost" size="sm" onPress={() => setEditing(true)} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
          <Stepper style={{ flex: 1 }} value={kg} onChange={setKg} step={0.1} min={30} max={300} decimals={1} label="Body weight" suffix="kg" testID="weigh-in" />
          <Button label="Save" onPress={save} testID="save-weight" />
        </View>
      )}
    </Card>
  );
}
