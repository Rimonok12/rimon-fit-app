import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavTheme } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { boot, useApp } from "@/data/store";
import { needsOnboarding } from "@/logic/account";
import { UpgradeSheetHost } from "@/features/pro";
import { UpdateRequiredScreen, UpdateSheetHost } from "@/features/update";
import { ThemeProvider, useTheme } from "@/ui/theme-context";

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { c, dark } = useTheme();
  const booted = useApp((s) => s.booted);
  const signedIn = useApp((s) => s.signedIn);
  const account = useApp((s) => s.account);
  const summary = useApp((s) => s.onboardingSummary);
  const update = useApp((s) => s.update);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.background).catch(() => {});
  }, [c.background]);

  useEffect(() => {
    if (booted) void SplashScreen.hideAsync().catch(() => {});
  }, [booted]);

  if (!booted) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  // a new member answers the onboarding first (the owner never sees it); the summary stays until "Start training"
  const onboarding = signedIn && (needsOnboarding(account) || summary !== null);
  const inApp = signedIn && !onboarding;
  return (
    <NavTheme value={{ ...base, colors: { ...base.colors, background: c.background, card: c.card, text: c.foreground, border: c.border, primary: c.ink } }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {update.kind === "required" ? (
        <UpdateRequiredScreen info={update.info} />
      ) : (
        <>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background }, animation: "slide_from_right" }}>
            <Stack.Protected guard={inApp}>
              <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
              <Stack.Screen name="session/[id]" />
              <Stack.Screen name="library/index" />
              <Stack.Screen name="library/[id]" />
              <Stack.Screen name="library/edit" />
              <Stack.Screen name="templates/index" />
              <Stack.Screen name="templates/[day]/[variant]" />
              <Stack.Screen name="body" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="split" />
              <Stack.Screen name="upgrade" />
              <Stack.Screen name="account" />
              <Stack.Screen name="contact" />
            </Stack.Protected>
            <Stack.Protected guard={onboarding}>
              <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
            </Stack.Protected>
          </Stack>
          {inApp ? <UpgradeSheetHost /> : null}
          <UpdateSheetHost />
        </>
      )}
    </NavTheme>
  );
}

export default function RootLayout() {
  useEffect(() => {
    void boot();
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Shell />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
