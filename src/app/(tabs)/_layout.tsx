import { Tabs } from "expo-router/js-tabs";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tokens } from "@/theme/tokens";

const icons = {
  discover: require("../../../assets/schedule/discover.svg"),
  "my-schedule": require("../../../assets/schedule/calendar.svg"),
  "club-hub": require("../../../assets/schedule/clubs.svg"),
  profile: require("../../../assets/schedule/profile.svg"),
} as const;

export default function MainTabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        animation: "none",
        tabBarPosition: "bottom",
        tabBarVariant: "uikit",
        tabBarActiveTintColor: tokens.colors.primary,
        tabBarInactiveTintColor: tokens.colors.textSecondary,
        tabBarHideOnKeyboard: false,
        tabBarAccessibilityLabel: route.name,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.tabItem,
        tabBarStyle: [styles.tabBar, { height: tokens.sizes.navigationBar + insets.bottom }],
        tabBarIcon: ({ focused }) => (
          <View style={[styles.iconFrame, focused && styles.activeIconFrame]}>
            <Image source={icons[route.name as keyof typeof icons]} contentFit="contain" style={styles.icon} tintColor={focused ? tokens.colors.primary : tokens.colors.textSecondary} accessibilityLabel="" />
          </View>
        ),
      })}
    >
      <Tabs.Screen name="discover" options={{ title: "Discover", tabBarAccessibilityLabel: "Discover tab" }} />
      <Tabs.Screen name="my-schedule" options={{ title: "Schedule", tabBarAccessibilityLabel: "My Schedule tab" }} />
      <Tabs.Screen name="club-hub" options={{ title: "Clubs", tabBarAccessibilityLabel: "Clubs tab" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarAccessibilityLabel: "Profile tab" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: tokens.colors.surface,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.navigation,
    borderWidth: 1,
    elevation: 0,
    marginBottom: tokens.spacing[8],
    marginHorizontal: tokens.spacing[12],
    paddingTop: tokens.spacing[4],
  },
  tabItem: { minHeight: tokens.spacing[48] },
  label: { fontSize: tokens.typography.size[10].fontSize, lineHeight: tokens.typography.size[10].lineHeight, marginTop: tokens.spacing[4] },
  iconFrame: { alignItems: "center", borderRadius: tokens.radius.navigation, height: tokens.spacing[32], justifyContent: "center", width: tokens.spacing[56] },
  activeIconFrame: { backgroundColor: tokens.colors.secondary },
  icon: { height: tokens.spacing[20], width: tokens.spacing[20] },
});
