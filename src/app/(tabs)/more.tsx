/** More: library, templates, body, settings and sign out. */
import { router, type Href } from "expo-router";
import { BookOpen, ChevronRight, LayoutList, Ruler, Settings, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { SignOutButton } from "@/features/sign-out";
import { Card, Divider, Press, Stagger, Txt } from "@/ui/kit";
import { Screen, ThemeToggle } from "@/ui/screen";
import { useTheme } from "@/ui/theme-context";

const LINKS: { href: Href; label: string; hint: string; icon: LucideIcon }[] = [
  { href: "/library", label: "Exercise library", hint: "180+ exercises, your own ones, notes and pain flags", icon: BookOpen },
  { href: "/templates", label: "Workout templates", hint: "Edit the A and B days: order, sets, supersets", icon: LayoutList },
  { href: "/body", label: "Body measurements and photos", hint: "Waist, chest, arms, thighs; private progress photos", icon: Ruler },
  { href: "/settings", label: "Settings", hint: "Profile, calorie maths, plates, warm-ups, theme", icon: Settings },
];

export default function MoreTab() {
  const { c } = useTheme();
  return (
    <Screen title="More" right={<ThemeToggle />}>
      <Stagger index={0}>
        <Card padded={false}>
          {LINKS.map((l, i) => (
            <View key={l.label}>
              {i ? <Divider inset={78} /> : null}
              <Press
                onPress={() => router.push(l.href)}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={l.label}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 15, minHeight: 76 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
                  <l.icon size={21} color={c.foreground} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt variant="strong">{l.label}</Txt>
                  <Txt variant="small" tone="muted" numberOfLines={2}>
                    {l.hint}
                  </Txt>
                </View>
                <ChevronRight size={18} color={c.mutedForeground} />
              </Press>
            </View>
          ))}
        </Card>
      </Stagger>
      <Stagger index={1} style={{ marginTop: 18 }}>
        <SignOutButton />
      </Stagger>
    </Screen>
  );
}
