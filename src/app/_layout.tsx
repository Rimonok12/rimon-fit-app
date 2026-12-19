import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavTheme } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { boot, useApp } from "@/data/store";
import { ThemeProvider, useTheme } from "@/ui/theme-context";

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { c, dark } = useTheme();
  const booted = useApp((s) => s.booted);
  const signedIn = useApp((s) => s.signedIn);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.background).catch(() => {});
  }, [c.background]);

  useEffect(() => {
    if (booted) void SplashScreen.hideAsync().catch(() => {});
  }, [booted]);

  if (!booted) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <NavTheme value={{ ...base, colors: { ...base.colors, background: c.background, card: c.card, text: c.foreground, border: c.border, primary: c.ink } }}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background }, animation: "slide_from_right" }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          <Stack.Screen name="session/[id]" />
          <Stack.Screen name="library/index" />
          <Stack.Screen name="library/[id]" />
          <Stack.Screen name="library/edit" />
          <Stack.Screen name="templates/index" />
          <Stack.Screen name="templates/[day]/[variant]" />
          <Stack.Screen name="body" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
        </Stack.Protected>
      </Stack>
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
