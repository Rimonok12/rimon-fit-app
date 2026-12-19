import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { ChartNoAxesCombined, Dumbbell, History, LayoutGrid, UtensilsCrossed, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/ui/text";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/device/haptics";
import { common } from "@/i18n/dict/common";
import { useT } from "@/i18n/use";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const TABS: Record<string, { label: "nav.today" | "nav.history" | "nav.progress" | "nav.calories" | "nav.more"; icon: LucideIcon }> = {
  index: { label: "nav.today", icon: Dumbbell },
  history: { label: "nav.history", icon: History },
  progress: { label: "nav.progress", icon: ChartNoAxesCombined },
  calories: { label: "nav.calories", icon: UtensilsCrossed },
  more: { label: "nav.more", icon: LayoutGrid },
};

export const TAB_BAR_HEIGHT = 72;

/** Bottom tab bar with a lime pill that slides to the active tab. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { c, dark } = useTheme();
  const t = useT(common);
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const tabW = width / state.routes.length;
  const x = useSharedValue(0);
  useEffect(() => {
    x.set(withSpring(state.index * tabW, { damping: 19, stiffness: 230, mass: 0.8 }));
  }, [state.index, tabW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        flexDirection: "row",
        backgroundColor: c.card,
        borderTopWidth: 1,
        borderTopColor: c.border,
        paddingBottom: insets.bottom,
        height: TAB_BAR_HEIGHT + insets.bottom,
        boxShadow: dark ? undefined : "0px -8px 24px -18px rgba(20,22,15,0.25)",
      }}
    >
      {tabW > 0 ? (
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 9, left: 0, width: tabW, alignItems: "center" }, pill]}>
          <View style={{ width: 64, height: 34, borderRadius: 17, backgroundColor: c.primary }} />
        </Animated.View>
      ) : null}
      {state.routes.map((route, i) => {
        const meta = TABS[route.name];
        if (!meta) return null;
        const active = state.index === i;
        const Icon = meta.icon;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(meta.label)}
            testID={`tab-${route.name}`}
            onPress={() => {
              if (active) return;
              haptics.tick();
              navigateToTab(route.key);
            }}
            style={{ flex: 1, alignItems: "center", paddingTop: 13, gap: 9 }}
          >
            <Icon size={22} color={active ? c.primaryForeground : c.mutedForeground} strokeWidth={active ? 2.5 : 2.1} />
            <Text style={{ fontFamily: active ? FONT.bold : FONT.semibold, fontSize: 12, color: active ? c.foreground : c.mutedForeground }}>{t(meta.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.background }, animation: "fade" }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="calories" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
