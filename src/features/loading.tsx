/** Shown until the first download finishes (after sign-in on a new phone). */
import { RefreshCw, WifiOff } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { refresh, useApp } from "@/data/store";
import { AppMark } from "@/ui/graphics";
import { Button, Txt } from "@/ui/kit";
import { Centered } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

export function LoadingScreen() {
  const { c } = useTheme();
  const loading = useApp((s) => s.loading);
  const error = useApp((s) => s.loadError);
  return (
    <Centered>
      <Animated.View entering={FadeIn.duration(300)} style={{ alignItems: "center", gap: 14, maxWidth: 320 }}>
        <AppMark size={64} />
        {error && !loading ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
              <WifiOff size={18} color={c.mutedForeground} />
              <Txt variant="h3">{error === "offline" ? "No connection" : "Could not load your data"}</Txt>
            </View>
            <Txt tone="muted" style={{ textAlign: "center" }}>
              {error === "offline" ? "Connect once so the app can download your training log. After that it works offline." : "The server did not answer properly. Try again in a moment."}
            </Txt>
            <Button label="Try again" icon={RefreshCw} onPress={() => void refresh()} />
          </>
        ) : (
          <>
            <ActivityIndicator color={c.ink} style={{ marginTop: 8 }} />
            <Txt tone="muted">Getting your training log</Txt>
          </>
        )}
      </Animated.View>
    </Centered>
  );
}
