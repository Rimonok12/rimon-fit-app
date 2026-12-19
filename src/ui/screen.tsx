/**
 * Page frame: edge-to-edge scroll view with safe-area padding, a large title,
 * the sync badge and the sun/moon toggle.
 */
import { router } from "expo-router";
import { ChevronLeft, CloudOff, CloudUpload, KeyRound, Moon, Sun, TriangleAlert } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refresh, useApp } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { Appear, IconButton, Press, Txt } from "./kit";
import { FONT, RADIUS } from "./theme";
import { useTheme } from "./theme-context";

/** Bottom room on tab screens (the tab bar sits below the screen, not over it). */
export const TAB_BAR_SPACE = 36;

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  const t = useT(common);
  return (
    <Appear key={dark ? "moon" : "sun"} from="zoom" duration={280}>
      <IconButton icon={dark ? Moon : Sun} label={dark ? t("theme.toLight") : t("theme.toDark")} onPress={toggle} variant="muted" haptic="tap" testID="theme-toggle" />
    </Appear>
  );
}

/** বাংলা ⇄ English: saved on this phone and on the account (same button as the web app). */
export function LangToggle() {
  const { c } = useTheme();
  const { lang, setLang } = useLang();
  const t = useT(common);
  return (
    <Press
      haptic="tap"
      accessibilityRole="button"
      accessibilityLabel={`${t("lang.short")}: ${t("lang.switchTo")}`}
      testID="lang-toggle"
      onPress={() => setLang(lang === "bn" ? "en" : "bn")}
      style={{ minWidth: 48, height: 48, borderRadius: 24, paddingHorizontal: 12, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}
    >
      <Txt variant="strong" style={{ fontSize: 15 }}>
        {t("lang.short")}
      </Txt>
    </Press>
  );
}

/** Shows only while something waits to sync, or when signal or sign-in is missing. */
export function SyncBadge() {
  const { c } = useTheme();
  const t = useT(common);
  const tn = useT(native);
  const sync = useApp((s) => s.sync);
  const offline = !sync.online || sync.problem === "network";
  if (sync.pending === 0 && sync.failed === 0 && !offline) return null;
  const Icon = sync.problem === "auth" ? KeyRound : sync.failed > 0 ? TriangleAlert : offline ? CloudOff : CloudUpload;
  const text = sync.problem === "auth" ? t("sync.signIn") : sync.failed > 0 ? tn("sync.failedN", { n: sync.failed }) : sync.pending > 0 ? t("sync.waiting", { n: sync.pending }) : t("sync.offline");
  return (
    <Appear from="fade" duration={220}>
      <Press
        accessibilityRole="button"
        accessibilityLabel={tn("sync.tap", { text })}
        testID="sync-badge"
        onPress={() => void refresh()}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, borderRadius: RADIUS.pill, paddingHorizontal: 12, backgroundColor: sync.failed > 0 ? c.warnSoft : c.muted }}
      >
        <Icon size={15} color={sync.failed > 0 ? c.warn : c.foreground} strokeWidth={2.4} />
        <Txt variant="caption" style={{ fontFamily: FONT.bold, color: sync.failed > 0 ? c.warn : c.foreground }}>
          {text}
        </Txt>
      </Press>
    </Appear>
  );
}

export function Screen({
  title,
  subtitle,
  eyebrow,
  back,
  right,
  children,
  tabs = true,
  refreshable = true,
  scrollRef,
  ...rest
}: ScrollViewProps & {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  tabs?: boolean;
  refreshable?: boolean;
  scrollRef?: React.Ref<ScrollViewInstance>;
}) {
  const { c } = useTheme();
  const t = useT(common);
  const insets = useSafeAreaInsets();
  const [pulling, setPulling] = useState(false);
  const onRefresh = () => {
    setPulling(true);
    void refresh().finally(() => setPulling(false));
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: tabs ? TAB_BAR_SPACE : 28 + insets.bottom, paddingHorizontal: 20 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshable ? <RefreshControl refreshing={pulling} onRefresh={onRefresh} colors={[c.ink]} progressBackgroundColor={c.card} progressViewOffset={insets.top} /> : undefined}
      {...rest}
    >
      {title || back ? (
        <View style={{ marginBottom: 18 }}>
          {back ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, marginLeft: -6 }}>
              <IconButton icon={ChevronLeft} label={t("act.back")} variant="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} iconSize={26} />
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>{right}</View>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ flex: 1 }}>
              {eyebrow ? (
                <Txt variant="smallStrong" tone="muted">
                  {eyebrow}
                </Txt>
              ) : null}
              {title ? (
                <Txt variant="display" accessibilityRole="header">
                  {title}
                </Txt>
              ) : null}
              {subtitle ? (
                <Txt variant="small" tone="muted" style={{ marginTop: 4 }}>
                  {subtitle}
                </Txt>
              ) : null}
            </View>
            {!back ? <View style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingTop: 2 }}>{right}</View> : null}
          </View>
        </View>
      ) : null}
      {children}
    </ScrollView>
      {/* keeps scrolled content from running under the status bar icons */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.background, opacity: 0.94 }} />
    </View>
  );
}

/** Full-screen message (loading the first download, errors). */
export function Centered({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: c.background, alignItems: "center", justifyContent: "center", padding: 28, paddingTop: insets.top }}>{children}</View>;
}
