import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";

export async function pickClubImage(): Promise<string | null> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photo access needed", "Allow photo library access to choose a club picture.");
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    if (result.canceled || !result.assets[0]) return null;

    const image = result.assets[0];
    if (image.base64) return `data:${image.mimeType ?? "image/jpeg"};base64,${image.base64}`;
    return image.uri || null;
  } catch {
    Alert.alert("Could not open photos", "Please try selecting a club picture again.");
    return null;
  }
}
