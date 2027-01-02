/**
 * Drawings with react-native-svg: the app mark, the muscle diagram (same
 * regions as the web app) and the charts.
 */
import { useMemo, useState } from "react";
import { View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";
import { BRAND, LOGO_PARTS, LOGO_TRANSFORM, SQUIRCLE_PATH } from "@/config/brand";
import { charts } from "@/i18n/dict/progress";
import { fmtDay, groupLabel, muscleLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { weekday, type ISODate } from "@/shared/dates";
import type { Muscle } from "@/shared/library-types";
import { VOLUME_GROUPS, WEEKLY_SETS_GUIDE, type VolumeGroup } from "@/shared/muscles";
import type { HeatCell } from "@/shared/streak";
import { Txt } from "./kit";
import { FONT } from "./theme";
import { useTheme } from "./theme-context";

/* ---------------------------------------------------------------- */
/* App mark                                                          */
/* ---------------------------------------------------------------- */

/** The RepUp mark on the lime squircle tile (the same drawing as the app icon and the web favicon). */
export function AppMark({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={BRAND.name}>
      <Defs>
        <LinearGradient id="tile-light" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.22} />
          <Stop offset="0.55" stopColor="#ffffff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={SQUIRCLE_PATH} fill={BRAND.colors.lime} />
      <Path d={SQUIRCLE_PATH} fill="url(#tile-light)" />
      <G transform="translate(7 7) scale(0.86)">
        <G transform={LOGO_TRANSFORM}>
          {[...LOGO_PARTS.primary.map((p) => ({ p, fill: BRAND.colors.ink })), ...LOGO_PARTS.secondary.map((p) => ({ p, fill: BRAND.colors.olive }))].map(({ p, fill }, i) =>
            p.kind === "rect" ? <Rect key={i} x={p.x} y={p.y} width={p.width} height={p.height} rx={p.rx} fill={fill} /> : <Path key={i} d={p.d} fill={fill} />,
          )}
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
export function MuscleMap({
  primary,
  secondary = [],
  width = 96,
  label,
  highlight = false,
}: {
  primary: Muscle;
  secondary?: Muscle[];
  width?: number;
  label?: string;
  highlight?: boolean;
}) {
  const { c } = useTheme();
  const { lang } = useLang();
  const sec = new Set(secondary);
  const regions = (list: Region[]) =>
    list.map((r, i) => {
      const on = r.m === primary || (primary === "full_body" && r.m !== "cardio");
      const half = !on && sec.has(r.m);
      return (
        <Shape
          key={i}
          r={r}
          fill={on ? (highlight ? c.primary : c.chart1) : half ? c.chart1 : c.muted}
          opacity={on ? 1 : half ? 0.55 : 0.9}
        />
      );
    });
  return (
    <Svg width={width} height={(width * 100) / 120} viewBox="0 0 120 100" accessibilityLabel={label ?? muscleLabel(primary, lang)}>
      <Body cx={28} fill={c.input} />
      <Body cx={92} fill={c.input} />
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
  const t = useT(charts);
  const { lang } = useLang();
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
          {t("noData")}
        </Txt>
      </View>
    );
  }
  const active = hover !== null ? points[hover] : (points.at(-1) ?? null);
  const fmt = (v: number) => v.toFixed(decimals);
  return (
    <View accessible accessibilityLabel={t("summary", { label, n: points.length, from: fmtDay(points[0]!.date, lang, true), to: fmtDay(points.at(-1)!.date, lang, true) })}>
      <View style={{ marginBottom: 8, minHeight: 46 }}>
        {active ? (
          <>
            <Txt variant="h2" tabular>
              {fmt(active.value)} {unit}
            </Txt>
            <Txt variant="caption" tone="muted" numberOfLines={1}>
              {valueLabel} · {fmtDay(active.date, lang, true)}
              {active.raw !== undefined && rawLabel ? ` · ${rawLabel} ${fmt(active.raw)} ${unit}` : ""}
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
              {fmtDay(points[0]!.date, "en")}
            </SvgText>
            <SvgText x={width - geo.right} y={height - 6} fontSize={10.5} fontFamily={FONT.semibold} fill={c.mutedForeground} textAnchor="end">
              {fmtDay(points.at(-1)!.date, "en")}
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
  const t = useT(charts);
  const { lang } = useLang();
  const groups = VOLUME_GROUPS.filter((g) => g !== "forearms" || sets[g] > 0);
  const max = Math.max(24, ...groups.map((g) => sets[g]));
  const pct = (v: number) => `${(v / max) * 100}%` as const;
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 14, marginBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: c.chart1 }} />
          <Txt variant="caption" tone="muted">
            {t("vol.hard")}
          </Txt>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: c.muted }} />
          <Txt variant="caption" tone="muted">
            {t("vol.guide", { min: WEEKLY_SETS_GUIDE.min, max: WEEKLY_SETS_GUIDE.max })}
          </Txt>
        </View>
      </View>
      <View style={{ gap: 7 }}>
        {groups.map((g) => {
          const v = sets[g];
          const status = v === 0 ? t("vol.none") : v < WEEKLY_SETS_GUIDE.min ? t("vol.low") : v > WEEKLY_SETS_GUIDE.max ? t("vol.high") : t("vol.ok");
          return (
            <View key={g} accessible accessibilityLabel={`${groupLabel(g, lang)}: ${v} ${status}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Txt variant="smallStrong" numberOfLines={1} style={{ width: 84 }}>
                {groupLabel(g, lang)}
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
          {t("vol.note")}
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
  const t = useT(charts);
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
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel={t("heat.label", { n: cells.filter((x) => x.level > 0).length })}>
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
          {t("heat.less")}
        </Txt>
        {levels.map((l, i) => (
          <View key={i} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: l }} />
        ))}
        <Txt variant="caption" tone="muted">
          {t("heat.more")}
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
