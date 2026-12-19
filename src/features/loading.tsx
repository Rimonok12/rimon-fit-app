/** Shown until the account and the first download are ready (after sign-in on a new phone). */
import { RefreshCw, WifiOff } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { retryLoad, useApp } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { native } from "@/i18n/native";
import { useT } from "@/i18n/use";
import { AppMark } from "@/ui/graphics";
import { Appear, Button, Txt } from "@/ui/kit";
import { Centered } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

export function LoadingScreen() {
  const { c } = useTheme();
  const t = useT(native);
  const tc = useT(common);
  const loading = useApp((s) => s.loading);
  const error = useApp((s) => s.loadError);
  return (
    <Centered>
      <Appear from="fade" duration={300} style={{ alignItems: "center", gap: 14, maxWidth: 320 }}>
        <AppMark size={64} />
        {error && !loading ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
              <WifiOff size={18} color={c.mutedForeground} />
              <Txt variant="h3">{error === "offline" ? t("load.offlineTitle") : t("load.errorTitle")}</Txt>
            </View>
            <Txt tone="muted" style={{ textAlign: "center" }}>
              {error === "offline" ? t("load.offlineBody") : t("load.errorBody")}
            </Txt>
            <Button label={tc("act.retry")} icon={RefreshCw} onPress={() => void retryLoad()} testID="load-retry" />
          </>
        ) : (
          <>
            <ActivityIndicator color={c.ink} style={{ marginTop: 8 }} />
            <Txt tone="muted">{t("load.getting")}</Txt>
          </>
        )}
      </Appear>
    </Centered>
  );
}
