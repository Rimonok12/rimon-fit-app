/**
 * RepUp Pro: monthly or yearly plan, where to pay (bKash number with a copy
 * button, or the Bangla QR), clear steps, the TrxID form, and the payments
 * with their state (checking, approved, not approved with the reason). While a
 * payment is checking the screen polls; /me is read again so Pro opens at once.
 */
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { Check, CircleCheck, Clock, Copy, Crown, ExternalLink, Hourglass, Loader, QrCode, RotateCcw, ShieldCheck, Smartphone, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, TextInput, View } from "react-native";
import { BRAND } from "@/config/brand";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { loadPayConfig, refreshMe, useApp, usePlan, type PayConfig } from "@/data/store";
import { upgrade as upgradeDict } from "@/i18n/dict/upgrade";
import { fmtDay, taka } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { todayIn } from "@/shared/dates";
import { normalizeTrx, TRX_RE, type PayMethod, type PlanId } from "@/shared/payments";
import { cleanPhoneInput, normalizePhone } from "@/shared/phone";
import type { Account } from "@/logic/account";
import { Field } from "@/ui/controls";
import { Appear, Button, Card, Press, Segmented, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { Text } from "@/ui/text";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export interface Payment {
  id: string;
  plan: PlanId;
  amount: number;
  days: number;
  method: PayMethod;
  trxId: string;
  sender: string | null;
  status: "pending" | "approved" | "rejected" | "refunded";
  auto: boolean;
  rejectReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  proUntilAfter: string | null;
}

type ErrKey = "err.trx" | "err.sender" | "err.trx_used" | "err.too_many_pending" | "err.closed" | "err.owner" | "err.generic" | "err.offline";
const POLL_MS = 6000;
const MAX_POLLS = 40;

export default function UpgradeScreen() {
  const t = useT(upgradeDict);
  const cached = useApp((s) => s.payConfig);
  const [config, setConfig] = useState<PayConfig | null>(cached);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void loadPayConfig().then((c) => {
      if (c) setConfig(c);
      setLoaded(true);
    });
  }, []);
  return (
    <Screen title={t("title")} subtitle={t("subtitle")} back tabs={false} refreshable={false}>
      {config ? <Upgrade config={config} /> : loaded ? <Closed /> : <ActivityIndicator style={{ marginTop: 40 }} />}
    </Screen>
  );
}

function Closed() {
  const t = useT(upgradeDict);
  return (
    <Card style={{ padding: 24, alignItems: "center" }}>
      <Txt variant="h3">{t("closedTitle")}</Txt>
      <Txt variant="small" tone="muted" style={{ textAlign: "center", marginTop: 6 }}>
        {t("closedBody")}
      </Txt>
    </Card>
  );
}

function Upgrade({ config }: { config: PayConfig }) {
  const { c, dark } = useTheme();
  const t = useT(upgradeDict);
  const tn = useT(native);
  const { lang } = useLang();
  const account = useApp((s) => s.account);
  const plan = usePlan();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [planId, setPlanId] = useState<PlanId>("month");
  const [method, setMethod] = useState<PayMethod>(config.methods[0] ?? "bkash");
  const [trx, setTrx] = useState("");
  const [sender, setSender] = useState(() => (account?.phone ? `0${account.phone.slice(3)}` : ""));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ErrKey | null>(null);
  const [ok, setOk] = useState<"approved" | "pending" | null>(null);
  const [copied, setCopied] = useState(false);
  const polls = useRef(0);
  const [gaveUp, setGaveUp] = useState(false);

  const day = (iso: string) => fmtDay(todayIn("Asia/Dhaka", new Date(iso)), lang, true);
  const price = config.prices[planId];

  const reload = useCallback(async () => {
    const r = await api<{ payments: Payment[]; account: Account }>("/payments", { timeoutMs: 12000 });
    if (!r.ok) return;
    setPayments((prev) => {
      const wasApproved = new Set(prev.filter((p) => p.status === "approved").map((p) => p.id));
      if (prev.length && r.data.payments.some((p) => p.status === "approved" && !wasApproved.has(p.id))) {
        setOk("approved");
        haptics.success();
      }
      return r.data.payments;
    });
    // the plan (and with it the snapshot) follows the server's account
    void refreshMe();
  }, []);

  useEffect(() => {
    // first read right after mount (and again when the screen opens later)
    const id = setTimeout(() => void reload(), 0);
    return () => clearTimeout(id);
  }, [reload]);

  const pending = payments.some((p) => p.status === "pending");
  useEffect(() => {
    if (!pending || polls.current >= MAX_POLLS) return;
    const id = setTimeout(() => {
      polls.current += 1;
      if (polls.current >= MAX_POLLS) setGaveUp(true);
      void reload();
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [pending, payments, reload]);

  const submit = async () => {
    const code = normalizeTrx(trx);
    if (!TRX_RE.test(code)) return setErr("err.trx");
    if (!normalizePhone(sender)) return setErr("err.sender");
    setBusy(true);
    setErr(null);
    setOk(null);
    const r = await api<{ result: "approved" | "pending"; payment: Payment; account: Account }>("/payments", { body: { plan: planId, method, trxId: code, sender } });
    setBusy(false);
    if (!r.ok) {
      if (r.status === 0) return setErr("err.offline");
      const key = `err.${r.error}` as ErrKey;
      setErr(["err.trx_used", "err.too_many_pending", "err.closed", "err.owner"].includes(key) ? key : "err.generic");
      haptics.error();
      return;
    }
    haptics.success();
    setTrx("");
    polls.current = 0;
    setGaveUp(false);
    setOk(r.data.result === "approved" ? "approved" : "pending");
    await reload();
  };

  const copy = async () => {
    if (!config.bkashNumber) return;
    await Clipboard.setStringAsync(config.bkashNumber).catch(() => {});
    haptics.tap();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const status =
    plan.tier === "owner"
      ? { icon: ShieldCheck, bg: c.primaryTint, text: t("status.owner") }
      : plan.tier === "pro" && account?.proUntil
        ? { icon: Crown, bg: c.primaryTint, text: t("status.pro", { date: day(account.proUntil) }) }
        : plan.tier === "trial" && account?.trialEndsAt
          ? { icon: Clock, bg: c.primaryTint, text: t("status.trial", { date: day(account.trialEndsAt) }) }
          : { icon: Clock, bg: c.muted, text: t("status.free") };
  const latest = payments[0] ?? null;
  const fieldStyle = { height: 56, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: c.input, backgroundColor: c.card, paddingHorizontal: 16, fontSize: 18, color: c.foreground } as const;

  let i = 0;
  return (
    <View style={{ gap: 14 }}>
      <Stagger index={i++}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: RADIUS.xl, paddingHorizontal: 16, paddingVertical: 13, backgroundColor: status.bg }} testID="plan-status">
          <status.icon size={17} color={c.foreground} strokeWidth={2.4} />
          <Txt variant="smallStrong" style={{ flex: 1 }}>
            {status.text}
          </Txt>
        </View>
      </Stagger>

      {ok === "approved" || (latest && latest.status === "approved" && plan.tier === "pro" && ok !== "pending") ? (
        <Stagger index={i++}>
          <Appear from="zoom" duration={380}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: RADIUS.xxl, padding: 16, backgroundColor: c.primary }} testID="pay-approved">
              <CircleCheck size={26} color={c.primaryForeground} strokeWidth={2.4} />
              <View style={{ flex: 1 }}>
                <Txt variant="h3" tone="onPrimary">
                  {tn("pay.approvedTitle")}
                </Txt>
                <Txt variant="small" tone="onPrimary">
                  {latest?.proUntilAfter ? t("proUntil", { date: day(latest.proUntilAfter) }) : tn("pay.approvedBody")}
                </Txt>
              </View>
            </View>
          </Appear>
        </Stagger>
      ) : pending && latest ? (
        <Stagger index={i++}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: RADIUS.xxl, padding: 16, backgroundColor: c.warnSoft }} testID="pay-pending">
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
              <Hourglass size={19} color={c.warn} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="h3" style={{ color: c.warn }}>
                {tn("pay.pendingTitle")}
              </Txt>
              <Txt variant="small" style={{ color: c.warn }}>
                {tn("pay.pendingBody", { trx: payments.find((p) => p.status === "pending")!.trxId })}
              </Txt>
            </View>
          </View>
        </Stagger>
      ) : latest && latest.status === "rejected" && ok === null ? (
        <Stagger index={i++}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: RADIUS.xxl, padding: 16, backgroundColor: c.dangerSoft }} testID="pay-rejected">
            <X size={22} color={c.danger} strokeWidth={2.6} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Txt variant="h3" tone="danger">
                {tn("pay.rejectedTitle")}
              </Txt>
              {latest.rejectReason ? (
                <Txt variant="small" tone="danger">
                  {t("reason", { reason: latest.rejectReason })}
                </Txt>
              ) : null}
            </View>
          </View>
        </Stagger>
      ) : null}

      {plan.owner ? null : !config.ready ? (
        <Stagger index={i++}>
          <Closed />
        </Stagger>
      ) : (
        <>
          <Stagger index={i++}>
            <Txt variant="label" tone="muted" style={{ marginBottom: 10 }}>
              {tn("pay.yourPlan")}
            </Txt>
            <View style={{ flexDirection: "row", gap: 12 }} accessibilityRole="radiogroup" accessibilityLabel={t("plan.label")}>
              {config.plans.map((p) => {
                const on = planId === p.id;
                return (
                  <Press
                    key={p.id}
                    haptic="tick"
                    scaleTo={0.97}
                    onPress={() => setPlanId(p.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${p.id === "month" ? t("plan.month") : t("plan.year")}, ${taka(p.price)}`}
                    testID={`plan-${p.id}`}
                    style={{
                      flex: 1,
                      borderRadius: 26,
                      padding: 16,
                      minHeight: 132,
                      borderWidth: 1,
                      borderColor: on ? c.foreground : dark ? c.border : "rgba(226,226,218,0.9)",
                      backgroundColor: on ? c.foreground : c.card,
                    }}
                  >
                    <Text style={{ fontFamily: FONT.semibold, fontSize: 14, color: on ? c.background : c.mutedForeground, opacity: on ? 0.8 : 1 }}>{p.id === "month" ? t("plan.month") : t("plan.year")}</Text>
                    <Text style={{ fontFamily: FONT.extrabold, fontSize: 32, letterSpacing: -0.8, marginTop: 8, color: on ? c.background : c.foreground, fontVariant: ["tabular-nums"] }}>{taka(p.price)}</Text>
                    <Text style={{ fontFamily: FONT.medium, fontSize: 12.5, lineHeight: 17, marginTop: 4, color: on ? c.background : c.mutedForeground, opacity: on ? 0.8 : 1 }}>
                      {p.id === "month" ? t("plan.monthNote") : t("plan.yearNote", { x: p.perMonth })}
                    </Text>
                    {p.id === "year" && config.yearlySavingPct > 0 ? (
                      <View style={{ position: "absolute", top: 12, right: 12, borderRadius: RADIUS.pill, backgroundColor: c.primary, paddingHorizontal: 8, paddingVertical: 3 }}>
                        <Text style={{ fontFamily: FONT.extrabold, fontSize: 11, color: c.primaryForeground }}>{t("plan.best", { pct: config.yearlySavingPct })}</Text>
                      </View>
                    ) : null}
                  </Press>
                );
              })}
            </View>
          </Stagger>

          <Stagger index={i++}>
            <Card style={{ padding: 20 }} >
              <View testID="pay-panel" style={{ gap: 16 }}>
                <Txt variant="h2">{t("send", { price: taka(price) })}</Txt>
                {config.methods.length > 1 ? (
                  <Segmented<PayMethod>
                    size="sm"
                    label={t("method.label")}
                    value={method}
                    onChange={setMethod}
                    options={[
                      { value: "bkash", label: t("method.bkash") },
                      { value: "qr", label: t("method.qr") },
                    ]}
                  />
                ) : null}

                {method === "qr" && config.qrImage ? (
                  <View style={{ alignItems: "center", gap: 8 }}>
                    <View style={{ backgroundColor: "#ffffff", borderRadius: 20, padding: 10 }}>
                      <Image source={{ uri: config.qrImage }} contentFit="contain" style={{ width: 220, height: 220 }} accessibilityLabel={t("qrAlt")} />
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <QrCode size={14} color={c.mutedForeground} />
                      <Txt variant="caption" tone="muted">
                        {t("qrHint")}
                      </Txt>
                    </View>
                  </View>
                ) : config.bkashNumber ? (
                  <View style={{ borderRadius: 22, backgroundColor: c.foreground, paddingHorizontal: 18, paddingVertical: 16 }}>
                    <Text style={{ fontFamily: FONT.semibold, fontSize: 12.5, color: c.background, opacity: 0.78 }}>{t("bkashKind")}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
                      <Text style={{ flexShrink: 1, fontFamily: FONT.extrabold, fontSize: 25, letterSpacing: 0.8, color: c.background, fontVariant: ["tabular-nums"] }} testID="bkash-number" selectable numberOfLines={1} adjustsFontSizeToFit>
                        {config.bkashNumber}
                      </Text>
                      <Press
                        haptic="tap"
                        onPress={() => void copy()}
                        accessibilityRole="button"
                        accessibilityLabel={t("copyNumber")}
                        testID="copy-bkash"
                        style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 44, borderRadius: RADIUS.pill, paddingHorizontal: 14, backgroundColor: dark ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.14)" }}
                      >
                        {copied ? <Check size={15} color={c.background} strokeWidth={3} /> : <Copy size={15} color={c.background} strokeWidth={2.4} />}
                        <Text style={{ fontFamily: FONT.bold, fontSize: 13, color: c.background }}>{copied ? t("copied") : tn("pay.copyAgain")}</Text>
                      </Press>
                    </View>
                  </View>
                ) : null}

                <View style={{ gap: 12 }} accessibilityLabel={tn("pay.howTo")}>
                  {[method === "qr" ? t("s.qr", { price: taka(price) }) : t("s.bkash", { price: taka(price) }), t("s.trx"), t("s.submit"), t("s.wait")].map((s, n) => (
                    <View key={n} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.muted, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                        <Text style={{ fontFamily: FONT.bold, fontSize: 12.5, color: c.foreground }}>{n + 1}</Text>
                      </View>
                      <Txt variant="small" style={{ flex: 1 }}>
                        {s}
                      </Txt>
                    </View>
                  ))}
                </View>

                <Field label={t("trxLabel")}>
                  <TextInput
                    value={trx}
                    onChangeText={(v) => {
                      setTrx(v.toUpperCase().replace(/[^A-Z0-9 ]/g, ""));
                      setErr(null);
                    }}
                    maxLength={14}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={t("trxPlaceholder")}
                    placeholderTextColor={c.mutedForeground}
                    selectionColor={c.ink}
                    accessibilityLabel={t("trxLabel")}
                    testID="trx-input"
                    style={[fieldStyle, { fontFamily: FONT.bold, letterSpacing: 1.6 }]}
                  />
                </Field>
                <Field label={t("senderLabel")}>
                  <TextInput
                    value={sender}
                    onChangeText={(v) => {
                      setSender(cleanPhoneInput(v));
                      setErr(null);
                    }}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    maxLength={14}
                    placeholder={t("senderPlaceholder")}
                    placeholderTextColor={c.mutedForeground}
                    selectionColor={c.ink}
                    accessibilityLabel={t("senderLabel")}
                    testID="sender-input"
                    style={[fieldStyle, { fontFamily: FONT.semibold, fontVariant: ["tabular-nums"] }]}
                  />
                </Field>
                {err ? (
                  <Txt variant="smallStrong" tone="danger" accessibilityRole="alert" testID="pay-error">
                    {t(err)}
                  </Txt>
                ) : null}
                {ok === "pending" ? (
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }} testID="pay-ok">
                    <Check size={16} color={c.ink} strokeWidth={3} style={{ marginTop: 2 }} />
                    <Txt variant="smallStrong" tone="ink" style={{ flex: 1 }}>
                      {t("ok.pending")}
                    </Txt>
                  </View>
                ) : null}
                <Button
                  label={busy ? t("submitting") : t("submit")}
                  icon={busy ? undefined : Smartphone}
                  busy={busy}
                  size="lg"
                  disabled={busy || !trx.trim() || !sender.trim()}
                  onPress={() => void submit()}
                  testID="submit-payment"
                />
              </View>
            </Card>
          </Stagger>
        </>
      )}

      {payments.length > 0 ? (
        <Stagger index={i++}>
          <Card>
            <Txt variant="h3">{t("history")}</Txt>
            <View style={{ marginTop: 6 }} testID="payment-history">
              {payments.map((p, k) => {
                const tone =
                  p.status === "approved"
                    ? { bg: c.primary, fg: c.primaryForeground, Icon: Check }
                    : p.status === "pending"
                      ? { bg: c.warnSoft, fg: c.warn, Icon: Loader }
                      : p.status === "refunded"
                        ? { bg: c.muted, fg: c.mutedForeground, Icon: RotateCcw }
                        : { bg: c.dangerSoft, fg: c.danger, Icon: X };
                return (
                  <View key={p.id} style={{ paddingVertical: 12, borderTopWidth: k ? 1 : 0, borderTopColor: c.border, gap: 4 }} testID={`payment-${p.status}`}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontFamily: FONT.bold, fontSize: 15, letterSpacing: 1.2, color: c.foreground }} selectable>
                          {p.trxId}
                        </Text>
                        <Txt variant="caption" tone="muted">
                          {p.plan === "month" ? t("plan.month") : t("plan.year")} · {taka(p.amount)} · {day(p.createdAt)}
                        </Txt>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: tone.bg }}>
                        <tone.Icon size={13} color={tone.fg} strokeWidth={2.8} />
                        <Text style={{ fontFamily: FONT.bold, fontSize: 12, color: tone.fg }}>{t(`st.${p.status}`)}</Text>
                      </View>
                    </View>
                    {p.status === "rejected" && p.rejectReason ? (
                      <Txt variant="caption" tone="danger" style={{ fontFamily: FONT.semibold }} testID="reject-reason">
                        {t("reason", { reason: p.rejectReason })}
                      </Txt>
                    ) : null}
                    {p.status === "approved" && p.proUntilAfter ? (
                      <Txt variant="caption" tone="muted">
                        {t("proUntil", { date: day(p.proUntilAfter) })}
                      </Txt>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {pending && gaveUp ? (
              <Txt variant="caption" tone="muted" style={{ marginTop: 6 }}>
                {t("gaveUp")}
              </Txt>
            ) : null}
          </Card>
        </Stagger>
      ) : null}

      {!plan.owner ? (
        <Stagger index={i++}>
          <Press
            onPress={() => void Linking.openURL(`${BRAND.url}/refund`).catch(() => {})}
            accessibilityRole="link"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, minHeight: 48, flexWrap: "wrap" }}
          >
            <Txt variant="small" tone="muted">
              {t("refundNote", { days: config.refundDays })}
            </Txt>
            <Txt variant="smallStrong" tone="ink">
              {t("refundLink")}
            </Txt>
            <ExternalLink size={13} color={c.ink} />
          </Press>
        </Stagger>
      ) : null}
    </View>
  );
}
