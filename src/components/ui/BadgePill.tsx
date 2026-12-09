import { StyleSheet, Text, View } from "react-native";
import { tokens } from "@/theme/tokens";

type BadgePillProps = { label: string; tone?: "success" | "warning" | "neutral" };

export function BadgePill({ label, tone = "success" }: BadgePillProps) {
  const color = tone === "success" ? tokens.colors.success : tone === "warning" ? tokens.colors.warning : tokens.colors.border;
  return <View accessibilityRole="text" style={[styles.pill, { backgroundColor: color }]}><Text numberOfLines={1} style={styles.label}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  pill: { alignItems: "center", borderRadius: tokens.radius.md, justifyContent: "center", minHeight: 30, paddingHorizontal: 12 },
  label: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "600" },
});
