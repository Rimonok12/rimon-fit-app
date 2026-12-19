/** Today: the next workout of the user's own split, or the live logger while one runs. */
import { router } from "expo-router";
import { ArrowRight, BedDouble, CalendarClock, Check, ChevronRight, Flame, Scale, Shuffle, Trophy } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { haptics } from "@/device/haptics";
import { dispatch, nowIso, useCan, useData, uuid } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { today as todayDict } from "@/i18n/dict/today";
import { equipmentLabel, fmtDay, longDate, muscleLabel, weekdayByIndex, weekdayLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { addDays, weekday, type ISODate } from "@/shared/dates";
import { planSession } from "@/shared/plan";
import { isRestDay, type DayType, type NextWorkout, type PlannedDay, type Variant } from "@/shared/rotation";
import { isTopSet, summarizeSession } from "@/shared/strength";
import type { TemplateSet } from "@/shared/templates";
import type { WorkoutState } from "@/shared/workout-ops";
import { todayView, type WorkoutContext } from "@/logic/views";
import { useDayLabel, useUnits } from "@/features/app-hooks";
import { LoadingScreen } from "@/features/loading";
import { ExpiryBanner, TrialPill } from "@/features/pro";
import { suggestionFor } from "@/features/workout/drafts";
import { pickDate, WorkoutLogger } from "@/features/workout/logger";
import { Sheet, Stepper } from "@/ui/controls";
import { MuscleMap } from "@/ui/graphics";
import { Appear, Button, Card, Divider, Pill, Press, SectionTitle, Stagger, Stat, Txt } from "@/ui/kit";
import { Screen, SyncBadge, ThemeToggle } from "@/ui/screen";
import { Text } from "@/ui/text";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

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
  const now = useMinuteClock();
  const t = useT(todayDict);
  const { lang } = useLang();
  const hints = useCan("progression_hints");
  const supersets = useCan("supersets");
  // "Train anyway" on a rest day, and "Another workout" after one is done, are separate choices
  const [restOverride, setRestOverride] = useState(false);
  const [another, setAnother] = useState(false);
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const view = useMemo(() => (data ? todayView(data, now, { hints }) : null), [data, now, hints]);
  const firstDay = data?.snapshot.split.days[0]?.key ?? "back_biceps";
  const next: NextWorkout | null = view ? (view.state.kind === "active" ? { dayType: firstDay, variant: "A", dayNumber: 1 } : view.state.next) : null;
  const [choice, setChoice] = useState<{ dayType: DayType; variant: Variant } | null>(null);

  if (!data || !view || !next) return <LoadingScreen />;

  if (view.active && view.active.session?.status === "active") {
    return (
      <WorkoutLogger
        key={view.active.session.id}
        state={view.active}
        ctx={view.ctx}
        mode="live"
        restBottom={12}
        onFinished={() => {
          setFinishedId(view.active!.session!.id);
          setRestOverride(false);
          setAnother(false);
        }}
      />
    );
  }

  // a pick from an older split falls back to the next workout of the current one
  const days = data.snapshot.split.days.map((d) => d.key);
  const chosen = choice && days.includes(choice.dayType) ? choice : { dayType: next.dayType, variant: next.variant };
  const finishedHere = finishedId ? (data.sessionById.get(finishedId) ?? null) : null;
  const done = finishedHere ?? (view.state.kind === "done" ? view.doneToday : null);

  const start = (date: ISODate) => {
    const lib = data.libraryById;
    const plan = planSession(data.snapshot.templates[chosen.dayType]?.[chosen.variant] ?? [], lib).map((p) => (supersets ? p : { ...p, group: null }));
    const sessionId = uuid();
    haptics.success();
    setFinishedId(null);
    setAnother(false);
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
    <Screen eyebrow={longDate(today, lang)} title={t(view.greeting)} right={<><SyncBadge /><ThemeToggle /></>}>
      <ExpiryBanner />
      <Stagger index={i++}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -4 }}>
          <Pill tone="card" icon={Flame}>
            {t("streak", { n: view.streak.current })}
          </Pill>
          <TrialPill />
          {view.deload.kind !== "none" ? (
            <Pill tone={view.deload.kind === "now" ? "warn" : "muted"} icon={CalendarClock}>
              {view.deload.kind === "now" ? t("deloadNow") : t("deloadSoon")}
            </Pill>
          ) : null}
        </View>
      </Stagger>

      <Stagger index={i++}>
        <WeekStrip schedule={view.schedule} today={today} />
      </Stagger>

      <View style={{ gap: 14, marginTop: 18 }}>
        <Stagger index={i++}>
          {done && !another ? (
            <DoneCard
              state={done}
              next={finishedHere ? null : view.state.kind === "done" ? view.state.next : null}
              today={today}
              restDays={view.rotation.restDays}
              onAnother={() => setAnother(true)}
            />
          ) : view.state.kind === "rest" && !restOverride && !finishedHere ? (
            <RestCard next={next} today={today} onTrain={() => setRestOverride(true)} />
          ) : (
            <PlanCard ctx={view.ctx} templates={data.snapshot.templates} days={days} choice={chosen} next={next} hints={hints} onChoose={setChoice} onStart={start} />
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
  const t = useT(todayDict);
  const tc = useT(common);
  const { lang } = useLang();
  const dayLabel = useDayLabel();
  return (
    <View style={{ flexDirection: "row", gap: 6, marginTop: 18 }} accessibilityLabel={t("weekPlan")} testID="week-strip">
      {schedule.map((d) => {
        const isToday = d.date === today;
        return (
          <View
            key={d.date}
            accessible
            accessibilityLabel={`${weekdayLabel(d.date, lang)}: ${d.rest ? t("rest") : `${tc("day.short", { n: d.workout!.dayNumber })} ${d.workout!.variant}, ${dayLabel(d.workout!.dayType)}`}`}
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
            <Text style={{ fontFamily: FONT.semibold, fontSize: 12, color: isToday ? c.background : c.mutedForeground, opacity: isToday ? 0.75 : 1 }} numberOfLines={1}>
              {weekdayLabel(d.date, lang, true)}
            </Text>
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
  days,
  choice,
  next,
  hints,
  onChoose,
  onStart,
}: {
  ctx: WorkoutContext;
  templates: TemplateSet;
  days: DayType[];
  choice: { dayType: DayType; variant: Variant };
  next: NextWorkout;
  hints: boolean;
  onChoose: (c: { dayType: DayType; variant: Variant }) => void;
  onStart: (date: ISODate) => void;
}) {
  const { c } = useTheme();
  const t = useT(todayDict);
  const tc = useT(common);
  const { lang } = useLang();
  const units = useUnits();
  const dayLabel = useDayLabel();
  const [picking, setPicking] = useState(false);
  const [past, setPast] = useState(false);
  const [date, setDate] = useState(ctx.today);
  const lib = useMemo(() => new Map(ctx.library.map((e) => [e.id, e])), [ctx.library]);
  const plan = useMemo(() => planSession(templates[choice.dayType]?.[choice.variant] ?? [], lib), [templates, choice, lib]);
  const isNext = choice.dayType === next.dayType && choice.variant === next.variant;
  const muscles = [...new Set(plan.map((p) => lib.get(p.exerciseId)!.muscle))];

  return (
    <Card padded={false}>
      <View style={{ flexDirection: "row", gap: 12, padding: 18, paddingBottom: 14 }}>
        <View style={{ flex: 1 }}>
          <Txt variant="label" tone="ink" testID="plan-eyebrow">
            {isNext ? t("upNext") : t("yourPick")} · {tc("day.short", { n: days.indexOf(choice.dayType) + 1 })} · {tc("day.template", { v: choice.variant })}
          </Txt>
          <Txt variant="title" style={{ marginTop: 6 }} testID="plan-title">
            {dayLabel(choice.dayType)}
          </Txt>
          <Txt variant="small" tone="muted" style={{ marginTop: 2 }}>
            {t("planMeta", { n: plan.length, sets: plan.reduce((n, p) => n + p.sets, 0) })}
          </Txt>
        </View>
        <MuscleMap primary={muscles[0] ?? "chest"} secondary={muscles.slice(1)} width={96} label={t("muscles", { list: muscles.map((m) => muscleLabel(m, lang)).join(", ") })} />
      </View>
      <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 10 }}>
        {past ? (
          <Press
            onPress={() => pickDate(date, ctx.today, setDate)}
            accessibilityRole="button"
            accessibilityLabel={`${t("workoutDate")}: ${fmtDay(date, lang, true)}`}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.soft, borderRadius: RADIUS.lg, paddingHorizontal: 16, minHeight: 52 }}
          >
            <Txt variant="smallStrong">{t("workoutDate")}</Txt>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Txt variant="strong">
                {weekdayLabel(date, lang, true)} {fmtDay(date, lang, true)}
              </Txt>
              <ChevronRight size={18} color={c.mutedForeground} />
            </View>
          </Press>
        ) : null}
        <Button
          label={past && date !== ctx.today ? t("logFor", { date: fmtDay(date, lang) }) : t("start")}
          iconRight={ArrowRight}
          size="lg"
          onPress={() => onStart(past ? date : ctx.today)}
          testID="start-workout"
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label={t("change")} icon={Shuffle} variant="secondary" style={{ flex: 1 }} onPress={() => setPicking(true)} testID="change-workout" />
          <Button label={past ? tc("when.today") : t("pastDate")} icon={CalendarClock} variant="secondary" style={{ flex: 1 }} onPress={() => setPast((p) => !p)} />
        </View>
      </View>
      <Divider />
      {plan.map((p, i) => {
        const ex = lib.get(p.exerciseId)!;
        const s = suggestionFor(ex, ctx.last[ex.id] ?? [], units.unit);
        const lastTop = (ctx.last[ex.id]?.[0]?.sets ?? []).filter(isTopSet);
        const showKg = hints ? s.weightKg : lastTop.length ? Math.max(...lastTop.map((x) => x.weightKg)) : null;
        const up = hints && s.reason === "increase";
        return (
          <View key={`${p.exerciseId}-${i}`}>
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
                  {p.sets} × {ex.repMin}-{ex.repMax} · {equipmentLabel(ex.equipment, lang)}
                  {p.swappedFrom ? ` · ${t("swappedPain")}` : ""}
                </Txt>
              </View>
              {showKg !== null && ex.loadType !== "cardio" && ex.loadType !== "duration" ? (
                <View style={{ borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: up ? c.primary : c.muted }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: up ? c.primaryForeground : c.foreground, fontVariant: ["tabular-nums"] }}>
                    {up ? "↑ " : ""}
                    {units.w(showKg)} {units.label}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
      <Sheet open={picking} onClose={() => setPicking(false)} title={t("pickTitle")} description={t("pickBody")}>
        <View style={{ gap: 8 }}>
          {days.flatMap((d) =>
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
                  accessibilityLabel={`${tc("day.short", { n: days.indexOf(d) + 1 })} ${v}: ${dayLabel(d)}${up ? `, ${t("upNext")}` : ""}`}
                  testID={`pick-${d}-${v}`}
                  onPress={() => {
                    onChoose({ dayType: d, variant: v });
                    setPicking(false);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: active ? c.foreground : c.border, backgroundColor: active ? c.foreground : c.card }}
                >
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: active ? "rgba(255,255,255,0.14)" : c.muted, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: FONT.extrabold, fontSize: 15, color: active ? c.background : c.foreground }}>
                      {days.indexOf(d) + 1}
                      {v}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontFamily: FONT.bold, fontSize: 16, color: active ? c.background : c.foreground }}>{dayLabel(d)}</Text>
                  {up ? (
                    <View style={{ borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: c.primary }}>
                      <Text style={{ fontFamily: FONT.bold, fontSize: 12, color: c.primaryForeground }}>{t("upNext")}</Text>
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

function RestCard({ next, today, onTrain }: { next: NextWorkout; today: ISODate; onTrain: () => void }) {
  const { c } = useTheme();
  const t = useT(todayDict);
  const tc = useT(common);
  const { lang } = useLang();
  const dayLabel = useDayLabel();
  return (
    <Card style={{ padding: 22 }}>
      <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
        <BedDouble size={26} color={c.foreground} />
      </View>
      <Txt variant="title" style={{ marginTop: 16 }} testID="rest-title">
        {t("restTitle", { day: weekdayByIndex(weekday(today), lang) })}
      </Txt>
      <Txt tone="muted" style={{ marginTop: 6 }}>
        {t("restBody")}
      </Txt>
      <Txt variant="smallStrong" style={{ marginTop: 16 }}>
        {t("restNext", { day: tc("day.short", { n: next.dayNumber }), name: dayLabel(next.dayType), v: next.variant })}
      </Txt>
      <Button label={t("trainAnyway")} variant="secondary" onPress={onTrain} style={{ marginTop: 16, alignSelf: "flex-start" }} testID="train-anyway" />
    </Card>
  );
}

function DoneCard({ state, next, today, restDays, onAnother }: { state: WorkoutState; next: NextWorkout | null; today: ISODate; restDays: readonly number[]; onAnother: () => void }) {
  const { c } = useTheme();
  const t = useT(todayDict);
  const dayLabel = useDayLabel();
  const s = state.session!;
  const sum = summarizeSession(state.sets, s.startedAt, s.finishedAt);
  const tomorrow = addDays(today, 1);
  return (
    <Card style={{ padding: 22 }}>
      <Appear from="zoom" duration={420} style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
        <Check size={26} color={c.primaryForeground} strokeWidth={3} />
      </Appear>
      <Txt variant="title" style={{ marginTop: 16 }} testID="workout-done">
        {t("doneTitle")}
      </Txt>
      <Txt tone="muted" style={{ marginTop: 2 }}>
        {t("doneSub", { name: dayLabel(s.dayType), v: s.variant })}
      </Txt>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Stat label={t("statTime")} value={sum.durationMin !== null ? `${sum.durationMin}m` : "-"} style={{ flex: 1 }} />
        <Stat label={t("statSets")} value={String(sum.hardSets)} style={{ flex: 1 }} />
        <Stat label={t("statVolume")} value={`${(sum.volumeKg / 1000).toFixed(1)}t`} style={{ flex: 1 }} />
      </View>
      {next ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 }}>
          <Trophy size={17} color={c.ink} />
          <Txt variant="smallStrong" style={{ flex: 1 }}>
            {isRestDay(tomorrow, restDays) ? t("tomorrowRest") : t("tomorrowNext", { name: dayLabel(next.dayType), v: next.variant })}
          </Txt>
        </View>
      ) : null}
      <View style={{ gap: 6, marginTop: 16 }}>
        <Button label={t("view")} iconRight={ChevronRight} variant="secondary" onPress={() => router.push(`/session/${s.id}`)} />
        <Button label={t("another")} variant="ghost" onPress={onAnother} testID="another-workout" />
      </View>
    </Card>
  );
}

function WeighInCard({ todayKg, latest, avg7, date }: { todayKg: number | null; latest: number | null; avg7: number | null; date: ISODate }) {
  const { c } = useTheme();
  const t = useT(todayDict);
  const tc = useT(common);
  const units = useUnits();
  const [value, setValue] = useState(() => units.toDisplay(todayKg ?? latest ?? 70));
  const [editing, setEditing] = useState(todayKg === null);
  const save = () => {
    if (dispatch({ type: "bodyweight.upsert", data: { date, weightKg: units.toKg(Math.round(value * 10) / 10) } })) {
      haptics.success();
      setEditing(false);
    }
  };
  return (
    <Card>
      <SectionTitle icon={Scale} right={avg7 ? <Txt variant="caption" tone="muted" tabular>{t("avg7", { kg: `${units.w(avg7)} ${units.label}` })}</Txt> : null}>
        {t("weighIn")}
      </SectionTitle>
      {!editing && todayKg !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }} testID="weight-saved">
          <Check size={20} color={c.ink} strokeWidth={3} />
          <Txt variant="h3" style={{ flex: 1 }}>
            {t("loggedToday", { kg: `${units.w(todayKg)} ${units.label}` })}
          </Txt>
          <Button label={tc("act.edit")} variant="ghost" size="sm" onPress={() => setEditing(true)} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
          <Stepper
            style={{ flex: 1 }}
            value={value}
            onChange={setValue}
            step={units.unit === "lb" ? 0.2 : 0.1}
            min={units.unit === "lb" ? 66 : 30}
            max={units.unit === "lb" ? 660 : 300}
            decimals={1}
            label={t("bodyWeight")}
            suffix={units.label}
            testID="weigh-in"
          />
          <Button label={tc("act.save")} onPress={save} testID="save-weight" />
        </View>
      )}
    </Card>
  );
}
