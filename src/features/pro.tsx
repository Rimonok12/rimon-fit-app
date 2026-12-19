/**
 * Plans in the UI (same pieces as the web app): a tasteful lock in place of a
 * Pro-only part, the Pro badge, the upgrade sheet (opened from a lock or by
 * any 402 answer), the expiry banner and the trial countdown. The owner never
 * sees any of them.
 */
import { router } from "expo-router";
import { CalendarClock, Check, Lock, Timer, X } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { closeUpgrade, openUpgrade, useApp, usePlan } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { native } from "@/i18n/native";
import { useT } from "@/i18n/use";
import type { ProFeature } from "@/shared/entitlements";
import { Sheet } from "@/ui/controls";
import { Button, Card, Press, Txt } from "@/ui/kit";
import { FONT, RADIUS } from "@/ui/theme";
import { Text } from "@/ui/text";
import { useTheme } from "@/ui/theme-context";


export function ProBadge({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const t = useT(common);
  return (
    <View style={[{ height: 22, borderRadius: RADIUS.pill, backgroundColor: c.primary, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", alignSelf: "center" }, style]}>
      <Text style={{ fontFamily: FONT.extrabold, fontSize: 11, letterSpacing: 0.6, color: c.primaryForeground }}>{(label ?? t("pro.badge")).toUpperCase()}</Text>
    </View>
  );
}

/** A tasteful lock in place of a Pro-only part. The data behind it is kept. */
export function ProLock({ title, body, compact = false, feature, style }: { title?: string; body?: string; compact?: boolean; feature?: ProFeature; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const t = useT(common);
  const plan = usePlan();
  if (plan.owner) return null;
  return (
    <Card style={[compact ? { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 } : { padding: 20 }, style]}>
      <View testID="pro-lock" style={{ width: compact ? 40 : 46, height: compact ? 40 : 46, borderRadius: 14, backgroundColor: c.foreground, alignItems: "center", justifyContent: "center" }}>
        <Lock size={18} color={c.background} strokeWidth={2.4} />
      </View>
      <View style={compact ? { flex: 1, minWidth: 0 } : { marginTop: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Txt variant="strong" style={{ flexShrink: 1 }}>
            {title ?? t("pro.locked")}
          </Txt>
          <ProBadge />
        </View>
        <Txt variant="small" tone="muted" style={{ marginTop: 3 }}>
          {body ?? t("pro.lockedHint")}
        </Txt>
      </View>
      <Button
        label={compact ? t("act.upgrade") : t("pro.unlock")}
        size={compact ? "sm" : "md"}
        onPress={() => openUpgrade(feature)}
        style={compact ? undefined : { marginTop: 16, alignSelf: "flex-start" }}
        testID="pro-unlock"
      />
    </Card>
  );
}

/** Shows the children with Pro, the lock without. */
export function ProGate({ feature, children, title, body, compact }: { feature: ProFeature; children: ReactNode; title?: string; body?: string; compact?: boolean }) {
  const plan = usePlan();
  return plan.entitlements[feature] ? <>{children}</> : <ProLock title={title} body={body} compact={compact} feature={feature} />;
}

const PERKS = ["pro.perks.1", "pro.perks.2", "pro.perks.3", "pro.perks.4", "pro.perks.5"] as const;

/** The upgrade sheet: what Pro adds and the starting price, with a way to the plans. Mounted once at the root. */
export function UpgradeSheetHost() {
  const { c } = useTheme();
  const t = useT(common);
  const open = useApp((s) => s.upgrade.open);
  const month = useApp((s) => s.payConfig?.prices.month ?? 149);
  return (
    <Sheet open={open} onClose={closeUpgrade} title={t("pro.sheetTitle")} description={t("pro.sheetBody")} testID="upgrade-sheet">
      <View style={{ gap: 12, marginTop: 2 }}>
        {PERKS.map((k) => (
          <View key={k} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
              <Check size={14} color={c.primaryForeground} strokeWidth={3} />
            </View>
            <Txt style={{ flex: 1 }}>{t(k)}</Txt>
          </View>
        ))}
      </View>
      <Txt variant="smallStrong" tone="muted" style={{ marginTop: 20 }}>
        {t("pro.from", { price: month })}
      </Txt>
      <View style={{ gap: 6, marginTop: 12 }}>
        <Button
          label={t("pro.see")}
          size="lg"
          testID="upgrade-see-plans"
          onPress={() => {
            closeUpgrade();
            router.push("/upgrade");
          }}
        />
        <Button label={t("pro.notNow")} size="lg" variant="ghost" onPress={closeUpgrade} testID="upgrade-not-now" />
      </View>
    </Sheet>
  );
}

/** In-app notice from 3 days before Pro (or the trial) ends, and for a week after. No SMS. */
export function ExpiryBanner() {
  const { c } = useTheme();
  const t = useT(common);
  const plan = usePlan();
  const [hidden, setHidden] = useState(false);
  const e = plan.expiry;
  if (plan.owner || e.kind === "none" || hidden) return null;
  const text =
    e.kind === "ending"
      ? e.source === "trial"
        ? e.daysLeft === 0
          ? t("pro.trialEndsToday")
          : t("pro.trialEndsIn", { n: e.daysLeft })
        : e.daysLeft === 0
          ? t("pro.endsToday")
          : t("pro.endsIn", { n: e.daysLeft })
      : e.source === "trial"
        ? t("pro.trialEnded")
        : t("pro.ended");
  return (
    <View
      accessibilityRole="alert"
      testID="expiry-banner"
      style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: RADIUS.xl, backgroundColor: c.warnSoft, paddingLeft: 14, paddingRight: 4, paddingVertical: 4, minHeight: 52, marginBottom: 14 }}
    >
      <CalendarClock size={17} color={c.warn} strokeWidth={2.4} />
      <Txt variant="smallStrong" style={{ flex: 1, color: c.warn }}>
        {text}
      </Txt>
      <Press
        haptic="tap"
        accessibilityRole="button"
        accessibilityLabel={t("pro.renew")}
        testID="expiry-renew"
        onPress={() => router.push("/upgrade")}
        style={{ height: 36, borderRadius: RADIUS.pill, paddingHorizontal: 14, backgroundColor: c.foreground, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.background }}>{t("pro.renew")}</Text>
      </Press>
      <Press accessibilityRole="button" accessibilityLabel={t("act.close")} onPress={() => setHidden(true)} hitSlop={4} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <X size={17} color={c.warn} strokeWidth={2.4} />
      </Press>
    </View>
  );
}

/** "Pro trial: 5 days left" while the trial runs (hidden once the expiry banner takes over). */
export function TrialPill() {
  const { c } = useTheme();
  const t = useT(native);
  const plan = usePlan();
  if (plan.tier !== "trial" || plan.trialDaysLeft === null || plan.expiry.kind !== "none") return null;
  const n = plan.trialDaysLeft;
  const text = n <= 0 ? t("trial.lastDay") : n === 1 ? t("trial.leftOne") : t("trial.left", { n });
  return (
    <Press
      haptic="tick"
      accessibilityRole="button"
      accessibilityLabel={text}
      testID="trial-pill"
      onPress={() => router.push("/upgrade")}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.primaryTint }}
    >
      <Timer size={15} color={c.ink} strokeWidth={2.4} />
      <Text style={{ fontFamily: FONT.semibold, fontSize: 13.5, lineHeight: 18, color: c.foreground }}>{text}</Text>
    </Press>
  );
}
