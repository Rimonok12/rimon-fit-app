/**
 * Clear target-muscle breakdown + animated exercise movement demo.
 * Unlocked for the owner (OWNER_PHONES) and active Pro / trial accounts.
 */
import { Gauge, Lock, Pause, Play, Sparkles } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { openUpgrade, useCan } from "@/data/store";
import { ExerciseAnimator } from "@/features/exercise-animator";
import { cuesFor } from "@/i18n/cues";
import { muscleLabel } from "@/i18n/format";
import { useLang } from "@/i18n/use";
import type { Exercise } from "@/shared/plan";
import { MuscleMap } from "@/ui/graphics";
import { Button, Card, SectionTitle, Txt } from "@/ui/kit";
import { Text } from "@/ui/text";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const PHASES = [
  { en: "Lower with control", bn: "ধীরে নিচে নামান", ms: 2000, pct: 25 },
  { en: "Brief pause & brace", bn: "হালকা বিরতি ও কোর টাইট", ms: 800, pct: 50 },
  { en: "Drive up smoothly", bn: "শক্তি দিয়ে উপরে তুলুন", ms: 1400, pct: 75 },
  { en: "Squeeze target muscle", bn: "টার্গেট মাসলে চাপ ধরে রাখুন", ms: 900, pct: 100 },
] as const;

export function ExerciseDemo({ ex }: { ex: Exercise }) {
  const { c } = useTheme();
  const canWatch = useCan("exercise_video");
  const { lang } = useLang();
  const bn = lang === "bn";
  const cues = cuesFor(ex, lang);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!canWatch || !playing) {
      pulse.set(1);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(withTiming(1.04, { duration: slow ? 1500 : 900 }), withTiming(0.97, { duration: slow ? 1500 : 900 })),
        -1,
        true,
      ),
    );
  }, [canWatch, playing, slow, pulse]);

  useEffect(() => {
    if (!canWatch || !playing) return;
    const baseMs = PHASES[phaseIdx]?.ms ?? 1500;
    const id = setTimeout(() => setPhaseIdx((p) => (p + 1) % PHASES.length), slow ? baseMs * 1.8 : baseMs);
    return () => clearTimeout(id);
  }, [canWatch, playing, slow, phaseIdx]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const phase = PHASES[phaseIdx] ?? PHASES[0];
  const cueIdx = cues.length > 0 ? phaseIdx % cues.length : -1;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <SectionTitle>{bn ? "টার্গেট মাসল ও ডেমো" : "Target Muscle & Demo"}</SectionTitle>
          {!canWatch ? (
            <View style={[styles.proBadge, { backgroundColor: c.primary }]}>
              <Text style={[styles.proText, { color: c.primaryForeground }]}>PRO</Text>
            </View>
          ) : null}
        </View>
        {canWatch ? (
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Button
              label={slow ? "0.5×" : "1×"}
              icon={Gauge}
              size="sm"
              variant={slow ? "primary" : "secondary"}
              onPress={() => setSlow((s) => !s)}
            />
            <Button
              label={playing ? (bn ? "পজ" : "Pause") : bn ? "চালান" : "Play"}
              icon={playing ? Pause : Play}
              size="sm"
              variant="secondary"
              onPress={() => setPlaying((p) => !p)}
            />
          </View>
        ) : null}
      </View>

      {/* Clear target muscle chips — always visible */}
      <View style={styles.chips}>
        <View style={[styles.chip, { backgroundColor: c.primaryTint }]}>
          <View style={[styles.dot, { backgroundColor: c.chart1 }]} />
          <Text style={[styles.chipText, { color: c.foreground }]}>
            {bn ? "মূল টার্গেট: " : "Primary: "}
            {muscleLabel(ex.muscle, lang)}
          </Text>
        </View>
        {ex.secondary.map((m) => (
          <View key={m} style={[styles.chip, { backgroundColor: c.muted }]}>
            <View style={[styles.dotSm, { backgroundColor: c.chart1, opacity: 0.55 }]} />
            <Text style={[styles.chipText, { color: c.mutedForeground }]}>{muscleLabel(m, lang)}</Text>
          </View>
        ))}
      </View>

      {canWatch ? (
        <View style={[styles.stage, { backgroundColor: c.soft }]}>
          <ExerciseAnimator pattern={ex.pattern} playing={playing} slow={slow} />
          <View style={styles.mapRow}>
            <Animated.View style={[styles.mapWrap, pulseStyle]}>
              <MuscleMap primary={ex.muscle} secondary={ex.secondary} width={150} highlight />
            </Animated.View>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.sides}>
                <Text style={[styles.sideLabel, { color: c.mutedForeground }]}>{bn ? "সামনে / পেছনে" : "FRONT / BACK"}</Text>
              </View>
              <View style={styles.phaseTitle}>
                <Sparkles size={14} color={c.chart1} />
                <Txt variant="small" style={{ fontFamily: FONT.bold, flex: 1 }}>
                  {bn ? phase.bn : phase.en}
                </Txt>
              </View>
              <View style={[styles.track, { backgroundColor: c.muted }]}>
                <View style={[styles.fill, { backgroundColor: c.chart1, width: `${phase.pct}%` }]} />
              </View>
              <Txt variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
                {bn ? `ধাপ ${phaseIdx + 1}/${PHASES.length}` : `Phase ${phaseIdx + 1}/${PHASES.length}`}
              </Txt>
            </View>
          </View>
          {cueIdx >= 0 ? (
            <Txt variant="small" tone="muted" style={{ width: "100%" }}>
              {bn ? "টিপস: " : "Form cue: "}
              <Text style={{ color: c.foreground, fontFamily: FONT.semibold }}>{cues[cueIdx]}</Text>
            </Txt>
          ) : null}
        </View>
      ) : (
        <View style={[styles.lockBox, { backgroundColor: c.soft }]}>
          <View style={{ width: "100%", opacity: 0.22 }} pointerEvents="none">
            <ExerciseAnimator pattern={ex.pattern} playing={false} />
          </View>
          <View style={[StyleSheet.absoluteFill, styles.lockOverlay, { backgroundColor: c.card + "CC" }]}>
            <View style={[styles.lockIcon, { backgroundColor: c.card, borderColor: c.border }]}>
              <Lock size={18} color={c.foreground} />
            </View>
            <Txt variant="small" style={{ textAlign: "center", fontFamily: FONT.semibold, maxWidth: 260 }}>
              {bn
                ? "ব্যায়ামের অ্যানিমেটেড ডেমো ও ফর্ম গাইড দেখতে Pro সাবস্ক্রিপশন চালু করুন।"
                : "Upgrade to Pro to watch animated exercise demos and form guides."}
            </Txt>
            <Button
              label={bn ? "Pro আনলক করুন" : "Unlock Pro"}
              size="sm"
              onPress={() => openUpgrade("exercise_video")}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  proBadge: { borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2 },
  proText: { fontFamily: FONT.extrabold, fontSize: 10, letterSpacing: 0.6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontFamily: FONT.semibold, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotSm: { width: 6, height: 6, borderRadius: 3 },
  stage: { borderRadius: 20, padding: 12, alignItems: "center", gap: 10 },
  mapRow: { flexDirection: "row", alignItems: "center", gap: 12, width: "100%" },
  mapWrap: { alignItems: "center", justifyContent: "center" },
  sides: { flexDirection: "row" },
  sideLabel: { fontFamily: FONT.bold, fontSize: 10, letterSpacing: 0.8 },
  phaseTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  track: { height: 7, borderRadius: 4, overflow: "hidden", width: "100%" },
  fill: { height: "100%", borderRadius: 4 },
  lockBox: { borderRadius: 20, padding: 12, alignItems: "center", justifyContent: "center", overflow: "hidden", minHeight: 176 },
  lockOverlay: { alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  lockIcon: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
