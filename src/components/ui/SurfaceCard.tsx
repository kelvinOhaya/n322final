import type { PropsWithChildren } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { tokens } from "@/theme/tokens";

type SurfaceCardProps = PropsWithChildren<{ style?: ViewStyle }>;

export function SurfaceCard({ children, style }: SurfaceCardProps) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: tokens.radius.xl, borderWidth: 1, padding: tokens.spacing[16] },
});
