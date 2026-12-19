/** More: plan, library, templates, split, body, settings, account and sign out. */
import { router, type Href } from "expo-router";
import { BookOpen, ChevronRight, Crown, LayoutList, Rows3, Ruler, Settings, ShieldCheck, UserRound, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { usePlan, useApp } from "@/data/store";
import { more as moreDict } from "@/i18n/dict/more";
import { fmtDay } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { todayIn } from "@/shared/dates";
import { SignOutButton } from "@/features/sign-out";
import { ProBadge } from "@/features/pro";
import { Card, Divider, Press, Stagger, Txt } from "@/ui/kit";
import { LangToggle, Screen, ThemeToggle } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

type Key = Parameters<ReturnType<typeof useT<(typeof moreDict)["en"]>>>[0];
const LINKS: { href: Href; label: Key; hint: Key; icon: LucideIcon; pro?: boolean }[] = [
  { href: "/library", label: "exercises", hint: "exercisesHint", icon: BookOpen },
  { href: "/split", label: "split", hint: "splitHint", icon: Rows3 },
  { href: "/templates", label: "templates", hint: "templatesHint", icon: LayoutList },
  { href: "/body", label: "body", hint: "bodyHint", icon: Ruler, pro: true },
  { href: "/settings", label: "settings", hint: "settingsHint", icon: Settings },
  { href: "/account", label: "account", hint: "accountHint", icon: UserRound },
];

export default function MoreTab() {
  const { c } = useTheme();
  const t = useT(moreDict);
  const tn = useT(native);
  const { lang } = useLang();
  const plan = usePlan();
  const account = useApp((s) => s.account);
  const day = (iso: string) => fmtDay(todayIn("Asia/Dhaka", new Date(iso)), lang, true);
  const planText =
    plan.tier === "owner"
      ? t("planOwner")
      : plan.tier === "pro" && account?.proUntil
        ? t("planPro", { date: day(account.proUntil) })
        : plan.tier === "trial" && account?.trialEndsAt
          ? t("planTrial", { date: day(account.trialEndsAt) })
          : t("planFree");

  return (
    <Screen title={t("title")} right={<><LangToggle /><ThemeToggle /></>}>
      <Stagger index={0}>
        <Press
          onPress={() => (plan.owner ? undefined : router.push("/upgrade"))}
          scaleTo={plan.owner ? 1 : 0.98}
          accessibilityRole={plan.owner ? "text" : "button"}
          accessibilityLabel={`${t("plan")}: ${planText}`}
          testID="more-plan"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            borderRadius: 24,
            padding: 16,
            minHeight: 76,
            backgroundColor: plan.tier === "free" ? c.foreground : c.primaryTint,
          }}
        >
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
            {plan.owner ? <ShieldCheck size={22} color={c.primaryForeground} strokeWidth={2.3} /> : <Crown size={22} color={c.primaryForeground} strokeWidth={2.3} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="label" style={{ color: plan.tier === "free" ? c.background : c.mutedForeground, opacity: plan.tier === "free" ? 0.7 : 1 }}>
              {t("plan")}
            </Txt>
            <Txt variant="strong" style={{ color: plan.tier === "free" ? c.background : c.foreground }} testID="more-plan-text">
              {plan.tier === "free" ? tn("more.upgrade") : planText}
            </Txt>
            {plan.tier === "free" ? (
              <Txt variant="small" style={{ color: c.background, opacity: 0.75 }} numberOfLines={2}>
                {tn("more.upgradeHint")}
              </Txt>
            ) : null}
          </View>
          {!plan.owner ? <ChevronRight size={18} color={plan.tier === "free" ? c.background : c.mutedForeground} /> : null}
        </Press>
      </Stagger>
      <Stagger index={1} style={{ marginTop: 14 }}>
        <Card padded={false}>
          {LINKS.map((l, i) => (
            <View key={l.label}>
              {i ? <Divider inset={78} /> : null}
              <Press
                onPress={() => router.push(l.href)}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={t(l.label)}
                testID={`more-${l.label}`}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 15, minHeight: 76 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                  <l.icon size={21} color={c.foreground} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Txt variant="strong" style={{ flexShrink: 1 }}>
                      {t(l.label)}
                    </Txt>
                    {l.pro && !plan.pro ? <ProBadge /> : null}
                  </View>
                  <Txt variant="small" tone="muted" numberOfLines={2}>
                    {t(l.hint)}
                  </Txt>
                </View>
                <ChevronRight size={18} color={c.mutedForeground} />
              </Press>
            </View>
          ))}
        </Card>
      </Stagger>
      <Stagger index={2} style={{ marginTop: 18 }}>
        <SignOutButton />
      </Stagger>
    </Screen>
  );
}
