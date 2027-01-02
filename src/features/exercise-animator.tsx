/**
 * 60fps offline biomechanical exercise movement animator using react-native-svg
 * + react-native-reanimated. Zero network dependency and zero video bloat.
 */
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop } from "react-native-svg";
import type { Pattern } from "@/shared/library-types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type AnimKind =
  | "bench"
  | "ohp"
  | "fly"
  | "pulldown"
  | "row"
  | "curl"
  | "triceps"
  | "lateral"
  | "squat"
  | "hinge"
  | "calf"
  | "core"
  | "cardio";

function kindOf(pattern: Pattern): AnimKind {
  switch (pattern) {
    case "horizontal_press":
    case "incline_press":
    case "decline_press":
    case "close_grip_press":
    case "dip":
      return "bench";
    case "vertical_press":
    case "upright_row":
    case "shrug":
      return "ohp";
    case "fly":
    case "rear_delt":
    case "pullover":
      return "fly";
    case "vertical_pull":
      return "pulldown";
    case "horizontal_pull":
    case "back_extension":
      return "row";
    case "curl":
    case "wrist":
    case "grip":
      return "curl";
    case "triceps_extension":
    case "pushdown":
      return "triceps";
    case "lateral_raise":
    case "front_raise":
      return "lateral";
    case "squat":
    case "lunge":
    case "leg_extension":
    case "adduction":
    case "abduction":
      return "squat";
    case "hinge":
    case "hip_thrust":
    case "leg_curl":
      return "hinge";
    case "calf_raise":
      return "calf";
    case "crunch":
    case "leg_raise":
    case "anti_extension":
    case "anti_rotation":
    case "rotation":
      return "core";
    default:
      return "cardio";
  }
}

export function ExerciseAnimator({
  pattern,
  playing,
  slow = false,
}: {
  pattern: Pattern;
  playing: boolean;
  slow?: boolean;
}) {
  const kind = kindOf(pattern);
  const progress = useSharedValue(0);
  const halfMs = slow ? 2200 : 1150;

  useEffect(() => {
    if (!playing) {
      progress.set(0.35);
      return;
    }
    progress.set(0);
    progress.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: halfMs, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: halfMs, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [playing, halfMs, progress]);

  const pulseProps = useAnimatedProps(() => ({
    r: 9 + progress.get() * 5,
    opacity: 0.7 + progress.get() * 0.3,
  }));

  const barLiftStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (kind === "bench") return { transform: [{ translateY: -p * 34 }] };
    if (kind === "ohp") return { transform: [{ translateY: -p * 40 }] };
    if (kind === "pulldown") return { transform: [{ translateY: p * 36 }] };
    if (kind === "squat") return { transform: [{ translateY: p * 32 }] };
    if (kind === "calf") return { transform: [{ translateY: -p * 16 }] };
    if (kind === "row") return { transform: [{ translateX: p * 18 }, { translateY: -p * 18 }] };
    if (kind === "curl") return { transform: [{ translateY: -p * 26 }] };
    if (kind === "triceps") return { transform: [{ translateY: p * 26 }] };
    if (kind === "fly" || kind === "lateral") return { transform: [{ translateY: -p * 28 }, { scaleX: 1 + p * 0.25 }] };
    if (kind === "hinge") return { transform: [{ rotate: `${p * 34}deg` }] };
    if (kind === "core") return { transform: [{ rotate: `${-p * 22}deg` }] };
    return { transform: [{ translateX: (p - 0.5) * 18 }] };
  });

  return (
    <View style={styles.stage}>
      <Svg viewBox="0 0 320 200" width="100%" height="100%">
        <Defs>
          <RadialGradient id="exGlow" cx="50%" cy="48%" r="45%">
            <Stop offset="0%" stopColor="#c5ec4a" stopOpacity={0.18} />
            <Stop offset="100%" stopColor="#11130e" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={320} height={200} fill="url(#exGlow)" />
        <Line x1={24} y1={168} x2={296} y2={168} stroke="#2c3125" strokeWidth={2.5} strokeLinecap="round" />

        {/* Static body anchor per movement family */}
        {kind === "bench" ? (
          <>
            <Rect x={78} y={126} width={164} height={10} rx={5} fill="#2c3125" />
            <Line x1={100} y1={136} x2={100} y2={168} stroke="#2c3125" strokeWidth={5} />
            <Line x1={220} y1={136} x2={220} y2={168} stroke="#2c3125" strokeWidth={5} />
            <Circle cx={102} cy={112} r={11} fill="#d9ddd2" />
            <Line x1={115} y1={118} x2={188} y2={118} stroke="#d9ddd2" strokeWidth={10} strokeLinecap="round" />
            <Line x1={188} y1={118} x2={224} y2={132} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <Line x1={224} y1={132} x2={232} y2={164} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <AnimatedCircle cx={148} cy={116} fill="#c5ec4a" animatedProps={pulseProps} />
          </>
        ) : kind === "pulldown" ? (
          <>
            <Line x1={160} y1={18} x2={160} y2={58} stroke="#474d3f" strokeWidth={3} strokeDasharray="4 4" />
            <Circle cx={160} cy={86} r={11} fill="#d9ddd2" />
            <Line x1={160} y1={98} x2={160} y2={140} stroke="#d9ddd2" strokeWidth={11} strokeLinecap="round" />
            <Rect x={132} y={140} width={56} height={8} rx={4} fill="#2c3125" />
            <AnimatedCircle cx={146} cy={112} fill="#c5ec4a" animatedProps={pulseProps} />
            <AnimatedCircle cx={174} cy={112} fill="#c5ec4a" animatedProps={pulseProps} />
          </>
        ) : kind === "row" ? (
          <>
            <Circle cx={198} cy={78} r={11} fill="#d9ddd2" />
            <Line x1={190} y1={88} x2={136} y2={118} stroke="#d9ddd2" strokeWidth={11} strokeLinecap="round" />
            <Line x1={136} y1={118} x2={122} y2={166} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <Line x1={146} y1={118} x2={150} y2={166} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <AnimatedCircle cx={164} cy={100} fill="#c5ec4a" animatedProps={pulseProps} />
          </>
        ) : kind === "core" ? (
          <>
            <Line x1={104} y1={146} x2={218} y2={146} stroke="#2c3125" strokeWidth={6} strokeLinecap="round" />
            <Line x1={176} y1={140} x2={220} y2={122} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <Line x1={220} y1={122} x2={232} y2={142} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <AnimatedCircle cx={160} cy={136} fill="#c5ec4a" animatedProps={pulseProps} />
          </>
        ) : (
          <>
            <Circle cx={160} cy={58} r={11} fill="#d9ddd2" />
            <Line x1={160} y1={72} x2={160} y2={122} stroke="#d9ddd2" strokeWidth={10} strokeLinecap="round" />
            <Line x1={160} y1={122} x2={146} y2={166} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <Line x1={160} y1={122} x2={174} y2={166} stroke="#9aa08f" strokeWidth={8} strokeLinecap="round" />
            <AnimatedCircle
              cx={kind === "calf" ? 156 : 160}
              cy={kind === "calf" ? 144 : kind === "squat" ? 120 : kind === "hinge" ? 116 : 92}
              fill="#c5ec4a"
              animatedProps={pulseProps}
            />
          </>
        )}
      </Svg>

      {/* Smooth 60fps GPU-animated barbell / dumbbell / load overlay */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, barLiftStyle]}>
        <Svg viewBox="0 0 320 200" width="100%" height="100%">
          {kind === "bench" || kind === "ohp" || kind === "squat" ? (
            <>
              <Line
                x1={kind === "squat" ? 116 : 112}
                y1={kind === "bench" ? 96 : kind === "squat" ? 80 : 94}
                x2={kind === "squat" ? 204 : 208}
                y2={kind === "bench" ? 96 : kind === "squat" ? 80 : 94}
                stroke="#f0f2ea"
                strokeWidth={4.5}
                strokeLinecap="round"
              />
              <Rect x={106} y={kind === "bench" ? 80 : kind === "squat" ? 66 : 78} width={9} height={30} rx={3} fill="#c5ec4a" />
              <Rect x={205} y={kind === "bench" ? 80 : kind === "squat" ? 66 : 78} width={9} height={30} rx={3} fill="#c5ec4a" />
            </>
          ) : kind === "pulldown" ? (
            <Line x1={112} y1={52} x2={208} y2={52} stroke="#c5ec4a" strokeWidth={5.5} strokeLinecap="round" />
          ) : kind === "fly" || kind === "lateral" ? (
            <>
              <Circle cx={116} cy={112} r={9} fill="#c5ec4a" />
              <Circle cx={204} cy={112} r={9} fill="#c5ec4a" />
            </>
          ) : kind === "core" ? (
            <>
              <Line x1={176} y1={140} x2={118} y2={132} stroke="#d9ddd2" strokeWidth={10} strokeLinecap="round" />
              <Circle cx={106} cy={126} r={10} fill="#c5ec4a" />
            </>
          ) : kind === "row" ? (
            <Circle cx={170} cy={136} r={10} fill="#c5ec4a" />
          ) : kind === "curl" || kind === "triceps" ? (
            <>
              <Line x1={160} y1={108} x2={196} y2={108} stroke="#c5ec4a" strokeWidth={7} strokeLinecap="round" />
              <Circle cx={198} cy={108} r={8.5} fill="#f0f2ea" />
            </>
          ) : (
            <Circle cx={160} cy={116} r={10} fill="#c5ec4a" />
          )}
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#11130e",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
});
