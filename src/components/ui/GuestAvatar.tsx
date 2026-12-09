import { MaterialDesignIcons } from "@react-native-vector-icons/material-design-icons/static";
import { StyleSheet, View } from "react-native";
import { tokens } from "@/theme/tokens";

export function GuestAvatar({ size, accessibilityLabel = "Guest account" }: { size: number; accessibilityLabel?: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[styles.frame, { width: size, height: size, borderRadius: size / 2 }]}>
      <MaterialDesignIcons name="account-circle" size={size * 0.82} color={tokens.colors.textSecondary} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: "center", backgroundColor: tokens.colors.secondary, justifyContent: "center", overflow: "hidden" },
});
