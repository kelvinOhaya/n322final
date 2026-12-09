import type { ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from "react-native";
import { tokens } from "@/theme/tokens";

type AppButtonProps = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityState?: { disabled?: boolean; selected?: boolean };
  disabled?: boolean;
  icon?: ReactNode;
  variant?: "primary" | "secondary" | "success";
  style?: ViewStyle;
  testID?: string;
};

export function AppButton({ label, onPress, accessibilityLabel, accessibilityState, disabled = false, icon, variant = "primary", style, testID }: AppButtonProps) {
  const isPrimary = variant === "primary";
  const isSuccess = variant === "success";
  return (
    <TouchableOpacity activeOpacity={0.75} testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ ...accessibilityState, disabled }} disabled={disabled} onPress={onPress} style={[styles.button, style, isPrimary ? styles.primary : isSuccess ? styles.success : styles.secondary, disabled && styles.disabled]}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text numberOfLines={1} style={[styles.label, isPrimary ? styles.primaryLabel : isSuccess ? styles.successLabel : styles.secondaryLabel]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", borderRadius: tokens.radius.pill, flexDirection: "row", justifyContent: "center", minHeight: 48, paddingHorizontal: tokens.spacing[16] },
  primary: { backgroundColor: tokens.colors.primary ?? "#4f46e5" },
  success: { backgroundColor: tokens.colors.buttonSuccess ?? "#196345" },
  secondary: { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderWidth: 1 },
  disabled: { opacity: 0.55 },
  icon: { marginRight: tokens.spacing[8] },
  label: { fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  primaryLabel: { color: tokens.colors.onPrimary },
  successLabel: { color: tokens.colors.onPrimary ?? "#ffffff" },
  secondaryLabel: { color: tokens.colors.primary },
});
