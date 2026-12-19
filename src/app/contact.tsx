/** Contact form (POST /api/v1/contact, linked to the signed-in account). Same fields and words as the web contact page. */
import { Check, Send } from "lucide-react-native";
import { useState } from "react";
import { TextInput, View } from "react-native";
import { haptics } from "@/device/haptics";
import { api } from "@/data/api";
import { useApp } from "@/data/store";
import { contact as contactDict } from "@/i18n/dict/contact";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { Field } from "@/ui/controls";
import { Appear, Button, Card, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

export default function ContactScreen() {
  const { c, dark } = useTheme();
  const t = useT(contactDict);
  const tn = useT(native);
  const { lang } = useLang();
  const account = useApp((s) => s.account);
  const [name, setName] = useState(account?.name ?? "");
  const [reply, setReply] = useState(account?.phone ? `0${account.phone.slice(3)}` : "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const valid = name.trim().length >= 1 && reply.trim().length >= 5 && message.trim().length >= 5;
  const input = { borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: c.input, backgroundColor: dark ? c.soft : c.card, paddingHorizontal: 14, fontFamily: FONT.semibold, fontSize: 16, color: c.foreground } as const;

  const send = async () => {
    setBusy(true);
    setErr("");
    // `website` is the honeypot the web form has too: always empty here
    const r = await api("/contact", { body: { name: name.trim(), contact: reply.trim(), message: message.trim(), lang, website: "" } });
    setBusy(false);
    if (r.ok) {
      haptics.success();
      setSent(true);
      setMessage("");
      return;
    }
    haptics.error();
    setErr(r.status === 0 ? t("offline") : r.status === 429 ? t("limited") : t("error"));
  };

  return (
    <Screen title={t("title")} subtitle={tn("contact.subtitle")} back tabs={false} refreshable={false}>
      {sent ? (
        <Appear from="zoom" duration={380}>
          <Card style={{ alignItems: "center", padding: 24 }}>
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
              <Check size={28} color={c.primaryForeground} strokeWidth={3} />
            </View>
            <Txt variant="h2" style={{ marginTop: 14 }} testID="contact-sent">
              {tn("contact.sentTitle")}
            </Txt>
            <Txt tone="muted" style={{ textAlign: "center", marginTop: 6 }}>
              {t("sent")}
            </Txt>
            <Button label={t("send")} variant="secondary" style={{ marginTop: 16 }} onPress={() => setSent(false)} />
          </Card>
        </Appear>
      ) : (
        <Stagger index={0}>
          <Card>
            <Txt variant="small" tone="muted">
              {t("intro")}
            </Txt>
            <View style={{ gap: 16, marginTop: 16 }}>
              <Field label={t("name")}>
                <TextInput value={name} onChangeText={setName} maxLength={80} autoComplete="name" accessibilityLabel={t("name")} selectionColor={c.ink} style={[input, { height: 50 }]} testID="contact-name" />
              </Field>
              <Field label={t("contact")}>
                <TextInput value={reply} onChangeText={setReply} maxLength={120} autoComplete="tel" accessibilityLabel={t("contact")} selectionColor={c.ink} style={[input, { height: 50 }]} testID="contact-reply" />
              </Field>
              <Field label={t("message")} hint={t("messageHint")}>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  maxLength={2000}
                  multiline
                  textAlignVertical="top"
                  accessibilityLabel={t("message")}
                  selectionColor={c.ink}
                  style={[input, { minHeight: 140, paddingTop: 12, paddingBottom: 12, fontFamily: FONT.medium, lineHeight: 22 }]}
                  testID="contact-message"
                />
              </Field>
              {err ? (
                <Txt variant="smallStrong" tone="danger" accessibilityRole="alert">
                  {err}
                </Txt>
              ) : null}
              <Button label={busy ? t("sending") : t("send")} icon={busy ? undefined : Send} busy={busy} size="lg" disabled={!valid || busy} onPress={() => void send()} testID="contact-send" />
            </View>
          </Card>
        </Stagger>
      )}
    </Screen>
  );
}
