import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { tokens } from "@/theme/tokens";

type CategoryChipProps = { label: string; selected?: boolean; onPress?: () => void };

export function CategoryChip({ label, selected = false, onPress }: CategoryChipProps) {
  if (!onPress) {
    return <View accessible accessibilityRole="text" accessibilityLabel={label} style={styles.chip}><Text numberOfLines={1} style={styles.label}>{label}</Text></View>;
  }
  return (
    <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, styles.touchTarget]}>
      <Text numberOfLines={1} style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: { alignItems: "center", alignSelf: "flex-start", backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.md, justifyContent: "center", minHeight: 30, paddingHorizontal: 10 },
  label: { color: tokens.colors.primary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "600", letterSpacing: 0.2 },
  touchTarget: { minHeight: 44 },
});
