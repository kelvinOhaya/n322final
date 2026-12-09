import { useState } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import type { ClubImageSource } from "@/data/clubs";
import { tokens } from "@/theme/tokens";

type ClubPhotoAvatarProps = {
  image?: ClubImageSource | null;
  name: string;
  size: number;
  accessibilityLabel: string;
  accessible?: boolean;
  style?: StyleProp<ViewStyle>;
};

function initialsFor(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "CL";
}

export function ClubPhotoAvatar({ image, name, size, accessibilityLabel, accessible = true, style }: ClubPhotoAvatarProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const sourceKey = typeof image === "number" ? `asset:${image}` : image?.uri ?? "";
  const showImage = sourceKey.length > 0 && sourceKey !== failedSource;

  return (
    <View
      accessible={accessible}
      accessibilityRole={accessible ? "image" : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[styles.frame, { height: size, width: size, borderRadius: size / 2 }, style]}
    >
      {showImage ? (
        <Image
          source={image ?? undefined}
          contentFit="cover"
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
          accessibilityLabel=""
          onError={() => setFailedSource(sourceKey)}
        />
      ) : (
        <Text numberOfLines={1} style={[styles.initials, { fontSize: Math.max(12, Math.round(size * 0.3)) }]}>{initialsFor(name)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: "center", backgroundColor: tokens.colors.secondary, justifyContent: "center", overflow: "hidden" },
  initials: { color: tokens.colors.primary, fontWeight: "700", textAlign: "center" },
});
