/**
 * Drawings with react-native-svg: the app mark, the muscle diagram (same
 * regions as the web app) and the charts.
 */
import { useMemo, useState } from "react";
import { View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";
import { formatDay, weekday, type ISODate } from "@/shared/dates";
import type { Muscle } from "@/shared/library-types";
import { GROUP_LABELS, WEEKLY_SETS_GUIDE, type VolumeGroup } from "@/shared/muscles";
import type { HeatCell } from "@/shared/streak";
import { Txt } from "./kit";
import { FONT } from "./theme";
import { useTheme } from "./theme-context";

/* ---------------------------------------------------------------- */
/* App mark                                                          */
/* ---------------------------------------------------------------- */

const SQUIRCLE =
  "M100.00 50.00 L99.97 65.36 L99.89 70.26 L99.75 73.81 L99.56 76.68 L99.31 79.12 L99.01 81.26 L98.64 83.17 L98.22 84.89 L97.74 86.46 L97.20 87.89 L96.60 89.21 L95.94 90.43 L95.20 91.54 L94.40 92.58 L93.53 93.53 L92.58 94.40 L91.54 95.20 L90.43 95.94 L89.21 96.60 L87.89 97.20 L86.46 97.74 L84.89 98.22 L83.17 98.64 L81.26 99.01 L79.12 99.31 L76.68 99.56 L73.81 99.75 L70.26 99.89 L65.36 99.97 L50.00 100.00 L34.64 99.97 L29.74 99.89 L26.19 99.75 L23.32 99.56 L20.88 99.31 L18.74 99.01 L16.83 98.64 L15.11 98.22 L13.54 97.74 L12.11 97.20 L10.79 96.60 L9.57 95.94 L8.46 95.20 L7.42 94.40 L6.47 93.53 L5.60 92.58 L4.80 91.54 L4.06 90.43 L3.40 89.21 L2.80 87.89 L2.26 86.46 L1.78 84.89 L1.36 83.17 L0.99 81.26 L0.69 79.12 L0.44 76.68 L0.25 73.81 L0.11 70.26 L0.03 65.36 L0.00 50.00 L0.03 34.64 L0.11 29.74 L0.25 26.19 L0.44 23.32 L0.69 20.88 L0.99 18.74 L1.36 16.83 L1.78 15.11 L2.26 13.54 L2.80 12.11 L3.40 10.79 L4.06 9.57 L4.80 8.46 L5.60 7.42 L6.47 6.47 L7.42 5.60 L8.46 4.80 L9.57 4.06 L10.79 3.40 L12.11 2.80 L13.54 2.26 L15.11 1.78 L16.83 1.36 L18.74 0.99 L20.88 0.69 L23.32 0.44 L26.19 0.25 L29.74 0.11 L34.64 0.03 L50.00 0.00 L65.36 0.03 L70.26 0.11 L73.81 0.25 L76.68 0.44 L79.12 0.69 L81.26 0.99 L83.17 1.36 L84.89 1.78 L86.46 2.26 L87.89 2.80 L89.21 3.40 L90.43 4.06 L91.54 4.80 L92.58 5.60 L93.53 6.47 L94.40 7.42 L95.20 8.46 L95.94 9.57 L96.60 10.79 L97.20 12.11 L97.74 13.54 L98.22 15.11 L98.64 16.83 L99.01 18.74 L99.31 20.88 L99.56 23.32 L99.75 26.19 L99.89 29.74 L99.97 34.64Z";

export function AppMark({ size = 72 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Rimon Fit">
      <Path d={SQUIRCLE} fill={c.primary} />
      <G transform="translate(14 14) scale(.72)">
        <G transform="rotate(-38 50 50)" fill={c.primaryForeground}>
          <Rect x={29} y={43.5} width={42} height={13} rx={4.5} />
          <Rect x={17} y={21} width={14.5} height={58} rx={6} />
          <Rect x={68.5} y={21} width={14.5} height={58} rx={6} />
          <Rect x={4} y={32.5} width={10} height={35} rx={4.5} />
          <Rect x={86} y={32.5} width={10} height={35} rx={4.5} />
        </G>
      </G>
    </Svg>
  );
}

/* ---------------------------------------------------------------- */
/* Muscle map                                                        */
/* ---------------------------------------------------------------- */

type Region = { m: Muscle; d?: string; rect?: [number, number, number, number, number]; ellipse?: [number, number, number, number] };

const FRONT: Region[] = [
  { m: "front_delts", ellipse: [17.5, 22, 4.2, 4] },
  { m: "front_delts", ellipse: [38.5, 22, 4.2, 4] },
  { m: "side_delts", ellipse: [15, 23.5, 2.4, 4] },
  { m: "side_delts", ellipse: [41, 23.5, 2.4, 4] },
  { m: "chest", rect: [20, 21, 7.6, 9, 3.5] },
  { m: "chest", rect: [28.4, 21, 7.6, 9, 3.5] },
  { m: "biceps", rect: [12.5, 27, 5, 11, 2.5] },
  { m: "biceps", rect: [38.5, 27, 5, 11, 2.5] },
  { m: "forearms", rect: [11, 39.5, 4.6, 12, 2.3] },
  { m: "forearms", rect: [40.4, 39.5, 4.6, 12, 2.3] },
  { m: "abs", rect: [23.5, 31.5, 9, 16, 3] },
  { m: "obliques", rect: [19.6, 32, 3.4, 13, 1.7] },
  { m: "obliques", rect: [33, 32, 3.4, 13, 1.7] },
  { m: "quads", rect: [19.5, 52, 7.6, 20, 3.6] },
  { m: "quads", rect: [28.9, 52, 7.6, 20, 3.6] },
  { m: "adductors", rect: [26, 52, 4, 11, 2] },
  { m: "calves", rect: [20.5, 76, 5.6, 15, 2.8] },
  { m: "calves", rect: [29.9, 76, 5.6, 15, 2.8] },
];

const BACK: Region[] = [
  { m: "traps", d: "M85 17.5 L99 17.5 L96 27 L88 27 Z" },
  { m: "rear_delts", ellipse: [81.5, 22, 4.2, 4] },
  { m: "rear_delts", ellipse: [102.5, 22, 4.2, 4] },
  { m: "side_delts", ellipse: [79, 23.5, 2.4, 4] },
  { m: "side_delts", ellipse: [105, 23.5, 2.4, 4] },
  { m: "back", rect: [87, 26.5, 10, 8, 2.5] },
  { m: "lats", d: "M84 27 L87 27 L88 42 L85 40 Z" },
  { m: "lats", d: "M100 27 L97 27 L96 42 L99 40 Z" },
  { m: "lower_back", rect: [88, 37, 8, 9, 2.5] },
  { m: "triceps", rect: [76.5, 27, 5, 11, 2.5] },
  { m: "triceps", rect: [102.5, 27, 5, 11, 2.5] },
  { m: "forearms", rect: [75, 39.5, 4.6, 12, 2.3] },
  { m: "forearms", rect: [104.4, 39.5, 4.6, 12, 2.3] },
  { m: "glutes", rect: [83.5, 46.5, 8.2, 8.5, 4] },
  { m: "glutes", rect: [92.3, 46.5, 8.2, 8.5, 4] },
  { m: "abductors", rect: [82, 47, 2.6, 7, 1.3] },
  { m: "abductors", rect: [99.4, 47, 2.6, 7, 1.3] },
  { m: "hamstrings", rect: [83.5, 56, 7.6, 16, 3.6] },
  { m: "hamstrings", rect: [92.9, 56, 7.6, 16, 3.6] },
  { m: "calves", rect: [84.2, 75, 6.2, 14, 3] },
  { m: "calves", rect: [93.6, 75, 6.2, 14, 3] },
];

function Body({ cx, fill }: { cx: number; fill: string }) {
  return (
    <G fill={fill}>
      <Circle cx={cx} cy={9} r={6} />
      <Rect x={cx - 2.5} y={13.5} width={5} height={5} rx={2} />
      <Rect x={cx - 13} y={17} width={26} height={32} rx={8} />
      <Rect x={cx - 17} y={18} width={6.5} height={34} rx={3.2} />
      <Rect x={cx + 10.5} y={18} width={6.5} height={34} rx={3.2} />
      <Rect x={cx - 10} y={46} width={20} height={10} rx={4} />
      <Rect x={cx - 10} y={50} width={9.4} height={44} rx={4} />
      <Rect x={cx + 0.6} y={50} width={9.4} height={44} rx={4} />
    </G>
  );
}

function Shape({ r, fill, opacity }: { r: Region; fill: string; opacity: number }) {
  if (r.rect) {
    const [x, y, w, h, rx] = r.rect;
    return <Rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} opacity={opacity} />;
  }
  if (r.ellipse) {
    const [cx, cy, rx, ry] = r.ellipse;
    return <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} opacity={opacity} />;
  }
  return <Path d={r.d} fill={fill} opacity={opacity} />;
}

/** Front and back body outline; primary muscle in the accent colour, secondary lighter. */
export function MuscleMap({ primary, secondary = [], width = 96, label }: { primary: Muscle; secondary?: Muscle[]; width?: number; label?: string }) {
  const { c } = useTheme();
  const sec = new Set(secondary);
  const regions = (list: Region[]) =>
    list.map((r, i) => {
      const on = r.m === primary || (primary === "full_body" && r.m !== "cardio");
      const half = !on && sec.has(r.m);
      return <Shape key={i} r={r} fill={on || half ? c.chart1 : c.border} opacity={on ? 1 : half ? 0.45 : 0.9} />;
    });
  return (
    <Svg width={width} height={(width * 100) / 120} viewBox="0 0 120 100" accessibilityLabel={label ?? `Works ${primary.replace("_", " ")}`}>
      <Body cx={28} fill={c.muted} />
      <Body cx={92} fill={c.muted} />
      {regions(FRONT)}
      {regions(BACK)}
    </Svg>
  );
}

/* ---------------------------------------------------------------- */
/* Line chart                                                        */
/* ---------------------------------------------------------------- */

export interface LinePoint {
  date: ISODate;
  value: number;
  raw?: number;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min];
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

const DAY = 86_400_000;
const tOf = (d: ISODate) => Date.parse(`${d}T00:00:00Z`);

/** One series over time with a soft area, grid lines and tap-to-read values. */
export function LineChart({
  points,
  unit,
  label,
  height = 190,
  valueLabel,
  rawLabel,
  decimals = 1,
  zeroBased = false,
}: {
  points: LinePoint[];
  unit: string;
  label: string;
  height?: number;
  valueLabel: string;
  rawLabel?: string;
  decimals?: number;
  zeroBased?: boolean;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (points.length === 0 || width === 0) return null;
    const vals = points.flatMap((p) => (p.raw !== undefined ? [p.value, p.raw] : [p.value]));
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    const pad = Math.max((hi - lo) * 0.12, hi * 0.005, 0.5);
    lo -= pad;
    hi += pad;
    if (zeroBased) lo = 0;
    else if (Math.min(...vals) >= 0) lo = Math.max(lo, 0);
    const ticks = niceTicks(lo, hi, 4);
    const left = 38;
    const right = 10;
    const top = 12;
    const bottom = 24;
    const t0 = tOf(points[0]!.date);
    const t1 = Math.max(tOf(points.at(-1)!.date), t0 + DAY);
    const x = (d: ISODate) => left + (points.length === 1 ? 0.5 : (tOf(d) - t0) / (t1 - t0)) * (width - left - right);
    const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
    const area = `${path} L${x(points.at(-1)!.date).toFixed(1)} ${height - bottom} L${x(points[0]!.date).toFixed(1)} ${height - bottom} Z`;
    return { x, y, ticks, path, area, left, right, top, bottom };
  }, [points, width, height, zeroBased]);

  const pick = (e: GestureResponderEvent) => {
    if (!geo) return;
    const px = e.nativeEvent.locationX;
    let best = 0;
    let dist = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(geo.x(p.date) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setHover(best);
  };

  if (points.length === 0) {
    return (
      <View style={{ height: 150, borderRadius: 18, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
        <Txt variant="small" tone="muted">
          No data yet
        </Txt>
      </View>
    );
  }
  const active = hover !== null ? points[hover] : (points.at(-1) ?? null);
  const fmt = (v: number) => v.toFixed(decimals);
  return (
    <View accessible accessibilityLabel={`${label}: ${points.length} points, latest ${fmt(points.at(-1)!.value)} ${unit}`}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 6, minHeight: 26 }}>
        {active ? (
          <>
            <Txt variant="h2" tabular>
              {fmt(active.value)} {unit}
            </Txt>
            <Txt variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
              {valueLabel} · {formatDay(active.date, true)}
              {active.raw !== undefined && rawLabel ? ` · ${rawLabel} ${fmt(active.raw)}` : ""}
            </Txt>
          </>
        ) : null}
      </View>
      <View
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        onResponderRelease={() => setTimeout(() => setHover(null), 1600)}
        style={{ height }}
      >
        {geo ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.chart1} stopOpacity={0.22} />
                <Stop offset="1" stopColor={c.chart1} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {geo.ticks.map((v) => (
              <G key={v}>
                <Line x1={geo.left} x2={width - geo.right} y1={geo.y(v)} y2={geo.y(v)} stroke={c.border} strokeWidth={1} />
                <SvgText x={geo.left - 6} y={geo.y(v) + 4} fontSize={10.5} fontFamily={FONT.semibold} fill={c.mutedForeground} textAnchor="end">
                  {Number.isInteger(v) ? v : v.toFixed(1)}
                </SvgText>
              </G>
            ))}
            {points.length > 1 ? <Path d={geo.area} fill="url(#area)" /> : null}
            {points.map((p, i) =>
              p.raw !== undefined ? <Circle key={`r${i}`} cx={geo.x(p.date)} cy={geo.y(p.raw)} r={2.6} fill={c.chart2} opacity={0.75} /> : null,
            )}
            <Path d={geo.path} stroke={c.chart1} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {points.length <= 24 ? points.map((p, i) => <Circle key={`p${i}`} cx={geo.x(p.date)} cy={geo.y(p.value)} r={3} fill={c.card} stroke={c.chart1} strokeWidth={2} />) : null}
            {active ? (
              <G>
                <Line x1={geo.x(active.date)} x2={geo.x(active.date)} y1={geo.top} y2={height - geo.bottom} stroke={c.foreground} strokeOpacity={0.25} strokeWidth={1} />
                <Circle cx={geo.x(active.date)} cy={geo.y(active.value)} r={5.5} fill={c.chart1} stroke={c.card} strokeWidth={2.5} />
              </G>
            ) : null}
            <SvgText x={geo.left} y={height - 6} fontSize={10.5} fontFamily={FONT.semibold} fill={c.mutedForeground}>
              {formatDay(points[0]!.date)}
            </SvgText>
            <SvgText x={width - geo.right} y={height - 6} fontSize={10.5} fontFamily={FONT.semibold} fill={c.mutedForeground} textAnchor="end">
              {formatDay(points.at(-1)!.date)}
            </SvgText>
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- */
/* Weekly hard sets per muscle                                       */
/* ---------------------------------------------------------------- */

export function VolumeBars({ sets, previous }: { sets: Record<VolumeGroup, number>; previous?: Record<VolumeGroup, number> }) {
  const { c } = useTheme();
  const groups = (Object.keys(GROUP_LABELS) as VolumeGroup[]).filter((g) => g !== "forearms" || sets[g] > 0);
  const max = Math.max(24, ...groups.map((g) => sets[g]));
  const pct = (v: number) => `${(v / max) * 100}%` as const;
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 14, marginBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: c.chart1 }} />
          <Txt variant="caption" tone="muted">
            Hard sets
          </Txt>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: c.muted }} />
          <Txt variant="caption" tone="muted">
            {WEEKLY_SETS_GUIDE.min}-{WEEKLY_SETS_GUIDE.max} guide
          </Txt>
        </View>
      </View>
      <View style={{ gap: 7 }}>
        {groups.map((g) => {
          const v = sets[g];
          const status = v === 0 ? "none" : v < WEEKLY_SETS_GUIDE.min ? "below the guide" : v > WEEKLY_SETS_GUIDE.max ? "above the guide" : "inside the guide";
          return (
            <View key={g} accessible accessibilityLabel={`${GROUP_LABELS[g]}: ${v} sets, ${status}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Txt variant="smallStrong" numberOfLines={1} style={{ width: 84 }}>
                {GROUP_LABELS[g]}
              </Txt>
              <View style={{ flex: 1, height: 24, justifyContent: "center" }}>
                <View style={{ position: "absolute", top: 0, bottom: 0, left: pct(WEEKLY_SETS_GUIDE.min), width: pct(WEEKLY_SETS_GUIDE.max - WEEKLY_SETS_GUIDE.min), backgroundColor: c.muted, borderRadius: 5 }} />
                {v > 0 ? <View style={{ height: 14, width: pct(v), minWidth: 4, backgroundColor: c.chart1, borderTopRightRadius: 5, borderBottomRightRadius: 5 }} /> : null}
                {previous ? <View style={{ position: "absolute", top: 0, bottom: 0, width: 2, borderRadius: 1, left: pct(previous[g]), backgroundColor: c.foreground, opacity: 0.45 }} /> : null}
              </View>
              <Txt variant="smallStrong" tabular style={{ width: 34, textAlign: "right" }}>
                {v % 1 ? v.toFixed(1) : v}
              </Txt>
            </View>
          );
        })}
      </View>
      {previous ? (
        <Txt variant="caption" tone="muted" style={{ marginTop: 10 }}>
          The thin mark is the week before. Training weeks run Saturday to Friday.
        </Txt>
      ) : null}
    </View>
  );
}

/* ---------------------------------------------------------------- */
/* Consistency heatmap                                               */
/* ---------------------------------------------------------------- */

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i]! - v) * t)).join(",")})`;
}

export function Heatmap({ cells, today }: { cells: HeatCell[]; today: ISODate }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const levels = [c.muted, mix(c.muted, c.chart1, 0.35), mix(c.muted, c.chart1, 0.6), mix(c.muted, c.chart1, 0.8), c.chart1];
  const weeks: HeatCell[][] = [];
  for (const cell of cells) {
    const row = (weekday(cell.date) + 1) % 7; // Saturday = 0 ... Friday = 6
    if (row === 0 || weeks.length === 0) weeks.push([]);
    weeks.at(-1)![row] = cell;
  }
  const gap = 3;
  const size = width > 0 ? Math.min(16, Math.floor((width - gap * (weeks.length - 1)) / weeks.length)) : 0;
  return (
    <View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Training calendar, ${cells.filter((x) => x.level > 0).length} training days`}>
        {size > 0 ? (
          <Svg width={width} height={size * 7 + gap * 6}>
            {weeks.map((w, i) =>
              Array.from({ length: 7 }, (_, r) => {
                const cell = w[r];
                if (!cell) return null;
                const restEmpty = cell.rest && cell.level === 0;
                return (
                  <Rect
                    key={`${i}-${r}`}
                    x={i * (size + gap) + (cell.date === today ? 1 : 0)}
                    y={r * (size + gap) + (cell.date === today ? 1 : 0)}
                    width={size - (cell.date === today ? 2 : 0)}
                    height={size - (cell.date === today ? 2 : 0)}
                    rx={3}
                    fill={restEmpty ? "transparent" : levels[cell.level]}
                    stroke={cell.date === today ? c.foreground : restEmpty ? c.border : "none"}
                    strokeWidth={cell.date === today ? 2 : 1}
                  />
                );
              }),
            )}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10, flexWrap: "wrap" }}>
        <Txt variant="caption" tone="muted">
          Less
        </Txt>
        {levels.map((l, i) => (
          <View key={i} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: l }} />
        ))}
        <Txt variant="caption" tone="muted">
          More · outlined = Friday rest
        </Txt>
      </View>
    </View>
  );
}

/** Progress ring for calories eaten against the target. */
export function Ring({ value, max, size = 140, label }: { value: number; max: number; size?: number; label: string }) {
  const { c } = useTheme();
  const pct = Math.min(1, max > 0 ? value / max : 0);
  const r = 52;
  const circ = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel={label}>
      <Circle cx={60} cy={60} r={r} fill="none" stroke={c.muted} strokeWidth={12} />
      {pct > 0 ? (
        <Circle cx={60} cy={60} r={r} fill="none" stroke={c.chart1} strokeWidth={12} strokeLinecap="round" strokeDasharray={`${circ * pct} ${circ}`} transform="rotate(-90 60 60)" />
      ) : null}
    </Svg>
  );
}
