/**
 * App updates (GET /api/v1/app/version): a "New version available" sheet the
 * user can close, and a blocking screen when this build is below the minimum
 * the server still supports. Download opens the link in the browser; with no
 * link set, the button is hidden.
 */
import { ArrowDownToLine, RefreshCw } from "lucide-react-native";
import { useState } from "react";
import { Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_VERSION, BRAND } from "@/config/brand";
import { checkUpdate, dismissUpdate, useApp } from "@/data/store";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { notesFor, type VersionInfo } from "@/logic/update";
import { Sheet } from "@/ui/controls";
import { AppMark } from "@/ui/graphics";
import { Appear, Button, Txt } from "@/ui/kit";
import { RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

function openDownload(url: string | null) {
  if (url) void Linking.openURL(url).catch(() => {});
}

function Notes({ info }: { info: VersionInfo }) {
  const { c } = useTheme();
  const t = useT(native);
  const { lang } = useLang();
  const notes = notesFor(info, lang);
  if (!notes) return null;
  return (
    <View style={{ backgroundColor: c.soft, borderRadius: RADIUS.xl, padding: 16, marginTop: 16 }} testID="update-notes">
      <Txt variant="label" tone="muted">
        {t("update.whatsNew")}
      </Txt>
      <Txt variant="small" style={{ marginTop: 8 }}>
        {notes}
      </Txt>
    </View>
  );
}

/** The optional "New version available" sheet (mounted once at the root). */
export function UpdateSheetHost() {
  const { c } = useTheme();
  const t = useT(native);
  const update = useApp((s) => s.update);
  const open = useApp((s) => s.updateSheet && s.update.kind === "optional");
  const info = update.kind === "optional" ? update.info : null;
  return (
    <Sheet open={open} onClose={dismissUpdate} title={t("update.title")} description={info?.versionName ? t("update.version", { name: info.versionName }) : undefined} testID="update-sheet">
      {info ? (
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <AppMark size={56} />
            <View style={{ flex: 1 }}>
              <Txt variant="small" tone="muted">
                {t("update.body", { brand: BRAND.name })}
              </Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
                <View style={{ borderRadius: RADIUS.pill, backgroundColor: c.muted, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Txt variant="caption" tabular>
                    {APP_VERSION.name}
                  </Txt>
                </View>
                <Txt variant="caption" tone="muted">
                  →
                </Txt>
                <View style={{ borderRadius: RADIUS.pill, backgroundColor: c.primary, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Txt variant="caption" tone="onPrimary" tabular>
                    {info.versionName || String(info.versionCode)}
                  </Txt>
                </View>
              </View>
            </View>
          </View>
          <Notes info={info} />
          <View style={{ gap: 6, marginTop: 18 }}>
            {info.apkUrl ? <Button label={t("update.download")} icon={ArrowDownToLine} size="lg" onPress={() => openDownload(info.apkUrl)} testID="update-download" /> : null}
            <Button label={t("update.later")} size="lg" variant="ghost" onPress={dismissUpdate} testID="update-later" />
          </View>
          {info.apkUrl ? (
            <Txt variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 6 }}>
              {t("update.install")}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

/** Below the minimum supported version: nothing but the download. */
export function UpdateRequiredScreen({ info }: { info: VersionInfo }) {
  const { c } = useTheme();
  const t = useT(native);
  const insets = useSafeAreaInsets();
  const [checking, setChecking] = useState(false);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }}
      testID="update-required"
    >
      <Appear from="zoom" duration={420} style={{ alignItems: "center" }}>
        <AppMark size={76} />
      </Appear>
      <Appear delay={80} duration={420}>
        <Txt variant="display" style={{ textAlign: "center", marginTop: 22 }} accessibilityRole="header">
          {t("update.requiredTitle", { brand: BRAND.name })}
        </Txt>
        <Txt tone="muted" style={{ textAlign: "center", marginTop: 10 }}>
          {t("update.requiredBody")}
        </Txt>
        {info.versionName ? (
          <Txt variant="smallStrong" tone="ink" style={{ textAlign: "center", marginTop: 12 }}>
            {t("update.version", { name: info.versionName })}
          </Txt>
        ) : null}
        <Notes info={info} />
        <View style={{ marginTop: 24, gap: 8 }}>
          {info.apkUrl ? (
            <Button label={t("update.download")} icon={ArrowDownToLine} size="lg" onPress={() => openDownload(info.apkUrl)} testID="update-download" />
          ) : (
            <>
              <Txt variant="small" tone="muted" style={{ textAlign: "center" }}>
                {t("update.noLink")}
              </Txt>
              <Button
                label={t("update.check")}
                icon={RefreshCw}
                size="lg"
                variant="secondary"
                busy={checking}
                onPress={async () => {
                  setChecking(true);
                  await checkUpdate(true);
                  setChecking(false);
                }}
              />
            </>
          )}
        </View>
      </Appear>
    </ScrollView>
  );
}
