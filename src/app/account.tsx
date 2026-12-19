/**
 * Account: mobile number, name, plan, contact, sign out, and deleting the
 * account with an SMS code (the owner account cannot be deleted). Same steps
 * and words as the web account page.
 */
import { router } from "expo-router";
import { ChevronRight, Crown, MessageSquareText, ShieldCheck, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Linking, TextInput, View } from "react-native";
import { APP_VERSION, BRAND } from "@/config/brand";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { accountDeleted, refreshMe, useApp, usePlan } from "@/data/store";
import { restTimer } from "@/device/rest-timer";
import { account as accountDict } from "@/i18n/dict/account";
import { fmtDay } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { todayIn } from "@/shared/dates";
import { formatPhone } from "@/shared/phone";
import { SignOutButton } from "@/features/sign-out";
import { Field } from "@/ui/controls";
import { Button, Card, Divider, Press, SectionTitle, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

type Step = "idle" | "confirm" | "code";
const MAX_DEVICES = 3;

export default function AccountScreen() {
  const { c, dark } = useTheme();
  const t = useT(accountDict);
  const tn = useT(native);
  const { lang } = useLang();
  const account = useApp((s) => s.account);
  const plan = usePlan();
  const [name, setName] = useState(account?.name ?? "");
  const [nameSaved, setNameSaved] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const owner = plan.owner;
  const day = (iso: string) => fmtDay(todayIn("Asia/Dhaka", new Date(iso)), lang, true);
  const planText =
    plan.tier === "owner"
      ? t("planOwner")
      : plan.tier === "pro" && account?.proUntil
        ? t("planPro", { date: day(account.proUntil) })
        : plan.tier === "trial" && account?.trialEndsAt
          ? t("planTrial", { date: day(account.trialEndsAt) })
          : t("planFree");

  const errorText = (error: string, triesLeft?: number) => {
    const known = ["wrong_code", "code_burned", "expired", "locked", "cooldown", "rate_limited"];
    return known.includes(error) ? t(`err.${error}` as "err.expired", { n: triesLeft ?? 0 }) : t("err.generic");
  };

  const saveName = async () => {
    const r = await api("/me", { method: "PATCH", body: { name: name.trim() } });
    if (r.ok) {
      haptics.success();
      setNameSaved(true);
      void refreshMe();
    }
  };

  const sendCode = async () => {
    setBusy(true);
    setErr("");
    const r = await api("/account/delete/request", { method: "POST", body: {} });
    setBusy(false);
    if (r.ok) setStep("code");
    else setErr(r.error === "cooldown" ? `${errorText("cooldown")} ${tn("account.deleteWaitBody")}` : errorText(r.error));
  };

  const confirm = async () => {
    setBusy(true);
    setErr("");
    const r = await api<{ ok: boolean; deleted: boolean }>("/account/delete/confirm", { body: { code } });
    if (r.ok) {
      haptics.success();
      restTimer.stop();
      await accountDeleted();
      return;
    }
    setBusy(false);
    haptics.error();
    setErr(errorText(r.error, (r.body as { triesLeft?: number } | undefined)?.triesLeft));
    setCode("");
  };

  const phone = account?.phone ? formatPhone(account.phone) : "-";
  let i = 0;
  return (
    <Screen title={t("title")} back tabs={false}>
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          <Card>
            <SectionTitle>{t("phone")}</SectionTitle>
            <Txt variant="h3" tabular style={{ marginTop: 4 }} testID="account-phone">
              {phone}
            </Txt>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginTop: 16 }}>
              <View style={{ flex: 1 }}>
                <Field label={t("name")}>
                  <TextInput
                    value={name}
                    maxLength={40}
                    onChangeText={(v) => {
                      setName(v);
                      setNameSaved(false);
                    }}
                    autoComplete="given-name"
                    accessibilityLabel={t("name")}
                    selectionColor={c.ink}
                    style={{ height: 50, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: c.input, backgroundColor: dark ? c.soft : c.card, paddingHorizontal: 14, fontFamily: FONT.semibold, fontSize: 16, color: c.foreground }}
                  />
                </Field>
              </View>
              <Button label={nameSaved ? t("saved") : t("saveName")} variant="secondary" disabled={!name.trim() || name.trim() === account?.name} onPress={() => void saveName()} />
            </View>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
              {owner ? <ShieldCheck size={21} color={c.primaryForeground} /> : <Crown size={21} color={c.primaryForeground} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="caption" tone="muted">
                {t("plan")}
              </Txt>
              <Txt variant="strong" testID="account-plan">
                {planText}
              </Txt>
            </View>
            {!owner ? <Button label={t("seePlans")} size="sm" variant="secondary" onPress={() => router.push("/upgrade")} /> : null}
          </Card>
        </Stagger>

        {!owner ? (
          <Stagger index={i++}>
            <Txt variant="small" tone="muted" style={{ paddingHorizontal: 4 }}>
              {t("devices", { n: MAX_DEVICES })}
            </Txt>
          </Stagger>
        ) : null}

        <Stagger index={i++}>
          <Card padded={false} style={{ paddingHorizontal: 16 }}>
            <Press onPress={() => router.push("/contact")} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={tn("account.contact")} testID="account-contact" style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingVertical: 10 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                <MessageSquareText size={20} color={c.foreground} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="strong">{tn("account.contact")}</Txt>
                <Txt variant="small" tone="muted" numberOfLines={2}>
                  {tn("account.contactHint")}
                </Txt>
              </View>
              <ChevronRight size={18} color={c.mutedForeground} />
            </Press>
          </Card>
        </Stagger>

        <Stagger index={i++}>
          <SignOutButton />
        </Stagger>

        <Stagger index={i++}>
          <Card style={{ borderColor: dark ? "rgba(255,123,114,0.3)" : "rgba(196,52,47,0.25)" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Trash2 size={17} color={c.danger} />
              <Txt variant="h3" tone="danger">
                {t("deleteTitle")}
              </Txt>
            </View>
            {owner ? (
              <Txt variant="small" tone="muted" style={{ marginTop: 6 }} testID="owner-no-delete">
                {t("ownerNoDelete")}
              </Txt>
            ) : (
              <>
                <Txt variant="small" tone="muted" style={{ marginTop: 6 }}>
                  {t("deleteBody")}
                </Txt>
                {step === "idle" ? (
                  <Button label={t("deleteStart")} variant="danger" style={{ marginTop: 14, alignSelf: "flex-start" }} onPress={() => setStep("confirm")} testID="delete-start" />
                ) : step === "confirm" ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                    <Button label={t("deleteSend")} variant="danger" busy={busy} disabled={busy} onPress={() => void sendCode()} testID="delete-send" />
                    <Button label={t("deleteCancel")} variant="ghost" onPress={() => setStep("idle")} />
                  </View>
                ) : (
                  <View style={{ marginTop: 14, gap: 12 }}>
                    <Txt variant="smallStrong">{t("deleteSent", { phone })}</Txt>
                    <Field label={t("deleteCode")} hint={tn("account.codeHint")}>
                      <TextInput
                        value={code}
                        onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                        keyboardType="number-pad"
                        autoComplete="sms-otp"
                        textContentType="oneTimeCode"
                        importantForAutofill="yes"
                        maxLength={6}
                        accessibilityLabel={t("deleteCode")}
                        selectionColor={c.ink}
                        testID="delete-code"
                        style={{ height: 56, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: c.input, backgroundColor: dark ? c.soft : c.card, paddingHorizontal: 16, fontFamily: FONT.bold, fontSize: 22, letterSpacing: 8, color: c.foreground, fontVariant: ["tabular-nums"] }}
                      />
                    </Field>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Button label={busy ? t("deleting") : t("deleteConfirm")} variant="danger" busy={busy} disabled={busy || code.length !== 6} onPress={() => void confirm()} testID="delete-confirm" />
                      <Button
                        label={t("deleteCancel")}
                        variant="ghost"
                        onPress={() => {
                          setStep("idle");
                          setCode("");
                        }}
                      />
                    </View>
                  </View>
                )}
                {err ? (
                  <Txt variant="smallStrong" tone="danger" style={{ marginTop: 10 }} accessibilityRole="alert" testID="delete-error">
                    {err}
                  </Txt>
                ) : null}
              </>
            )}
            <View style={{ marginTop: 16 }}>
              <Divider />
            </View>
            <Press onPress={() => void Linking.openURL(`${BRAND.url}/delete-account`).catch(() => {})} accessibilityRole="link" style={{ minHeight: 48, justifyContent: "center", marginTop: 4 }}>
              <Txt variant="smallStrong" tone="muted" style={{ textDecorationLine: "underline" }}>
                {t("howItWorks")}
              </Txt>
            </Press>
          </Card>
        </Stagger>

        <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
          {tn("account.version", { brand: BRAND.name, name: APP_VERSION.name })}
        </Txt>
      </View>
    </Screen>
  );
}
