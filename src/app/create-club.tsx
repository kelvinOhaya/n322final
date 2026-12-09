import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui/AppButton";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { CategoryChip } from "@/components/ui/CategoryChip";
import { FormField } from "@/components/forms/FormField";
import type { ClubImageSource } from "@/data/clubs";
import { useClubs } from "@/hooks/useClubs";
import { useProfile } from "@/hooks/useProfile";
import { pickClubImage } from "@/hooks/pickClubImage";
import { tokens } from "@/theme/tokens";
import { requireSignIn, useAuth } from "@/hooks/useAuth";

const categories = ["Tech", "Sports", "Arts", "Community"];

export default function CreateClubScreen() {
  const insets = useSafeAreaInsets();
  const { addClub } = useClubs();
  const { profile } = useProfile();
  const { isAuthenticated } = useAuth();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [coverSource, setCoverSource] = useState<ClubImageSource | null>(null);
  const [clubImage, setClubImage] = useState<ClubImageSource | null>(null);
  const [coverName, setCoverName] = useState("No cover selected");
  const [showErrors, setShowErrors] = useState(false);

  const errors = useMemo(() => ({
    name: name.trim() ? "" : "Enter a club name.",
    category: category ? "" : "Choose a category.",
    description: description.trim() ? "" : "Add a short club description.",
  }), [name, category, description]);
  const isValid = !errors.name && !errors.category && !errors.description;

  const submit = () => {
    if (!requireSignIn()) return;
    setShowErrors(true);
    if (!isValid) return;
    const club = addClub({
      name: name.trim(),
      category,
      image: clubImage,
      banner: coverSource,
      location: "Campus North",
      description: description.trim(),
    }, profile);
    if (club) router.replace({ pathname: "/club-hub", params: { clubId: club.id } });
  };

  const chooseCover = async () => {
    if (!requireSignIn()) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        setCoverSource({ uri: result.assets[0].uri });
        setCoverName(result.assets[0].fileName ?? "Photo library image");
      }
    } catch {
      Alert.alert("Could not open photos", "Please try selecting a cover image again.");
    }
  };

  const chooseClubPicture = async () => {
    if (!requireSignIn()) return;
    const uri = await pickClubImage();
    if (uri) setClubImage({ uri });
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Cancel create club" accessibilityState={{ disabled: false }} onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backMark}>‹</Text>
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.headerTitle}>Create a Club</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}>
          <Text style={styles.intro}>Start a community for the things you love.</Text>
          {!isAuthenticated ? <AppButton label="Sign in to create a club" accessibilityLabel="Sign in to create a club" onPress={() => requireSignIn()} variant="secondary" style={styles.signInPrompt} /> : null}
          <FormField label="Club name" value={name} onChangeText={setName} placeholder="e.g. Campus Makers" accessibilityLabel="Club name" error={showErrors ? errors.name : undefined} />

          <Text style={styles.sectionLabel}>Category</Text>
          <View style={styles.chipRow}>
            {categories.map((item) => <CategoryChip key={item} label={item} selected={category === item} onPress={() => setCategory(item)} />)}
          </View>
          {showErrors && errors.category ? <Text accessibilityRole="alert" style={styles.error}>{errors.category}</Text> : null}

          <Text style={styles.sectionLabel}>Club profile picture</Text>
          <View style={styles.clubPictureRow}>
            <ClubPhotoAvatar image={clubImage} name={name || "Club"} size={tokens.sizes.clubHubAvatar} accessibilityLabel={`${name || "Club"} profile picture preview`} />
            <View style={styles.clubPictureCopy}>
              <Text style={styles.clubPictureTitle}>{clubImage ? "Picture selected" : "Add a club photo"}</Text>
              <Text numberOfLines={2} style={styles.clubPictureHint}>A square photo works best for your club profile.</Text>
              <AppButton
                label={clubImage ? "Change Photo" : "Upload Photo"}
                accessibilityLabel={clubImage ? "Change club profile picture" : "Upload club profile picture"}
                accessibilityState={{ disabled: false }}
                variant="secondary"
                onPress={chooseClubPicture}
                style={styles.photoButton}
              />
            </View>
          </View>

          <FormField label="About this club" value={description} onChangeText={setDescription} placeholder="What will members do together?" accessibilityLabel="Club description" multiline error={showErrors ? errors.description : undefined} />

          <Text style={styles.sectionLabel}>Cover image</Text>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Choose a cover image from your photo library" accessibilityState={{ disabled: false }} onPress={chooseCover} style={styles.coverPicker}>
            {coverSource ? <Image source={coverSource} contentFit="cover" style={styles.coverImage} accessibilityLabel={`Cover preview: ${coverName}`} /> : <View style={[styles.coverImage, styles.coverPlaceholder]} accessible accessibilityRole="image" accessibilityLabel="No cover image selected" />}
            <View style={styles.coverPickerFooter}>
              <Text numberOfLines={1} style={styles.coverLabel}>{coverName}</Text>
              <Text style={styles.coverAction}>Choose photo</Text>
            </View>
          </TouchableOpacity>

          <AppButton label="Create Club" accessibilityLabel="Create club" onPress={submit} style={styles.submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  flex: { flex: 1 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  backButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  backMark: { color: tokens.colors.textPrimary, fontSize: 36, lineHeight: 40 },
  headerTitle: { color: tokens.colors.textPrimary, fontSize: 18, fontWeight: "700" },
  headerSpacer: { width: 44 },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  intro: { color: tokens.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  sectionLabel: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600", marginBottom: 8, marginTop: 20 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  clubPictureRow: { alignItems: "center", flexDirection: "row", gap: tokens.spacing[16] },
  clubPictureCopy: { flex: 1 },
  clubPictureTitle: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  clubPictureHint: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[12].fontSize, lineHeight: tokens.typography.size[16].lineHeight, marginTop: tokens.spacing[4] },
  photoButton: { alignSelf: "flex-start", marginTop: tokens.spacing[8], minHeight: tokens.sizes.touchTarget },
  error: { color: "#9c3340", fontSize: 12, marginTop: 5 },
  coverPicker: { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: tokens.radius.lg, borderWidth: 1, minHeight: 116, overflow: "hidden", padding: 5 },
  coverImage: { borderRadius: tokens.radius.md, height: 104, width: "100%" },
  coverPlaceholder: { alignItems: "center", backgroundColor: tokens.colors.secondary, justifyContent: "center" },
  coverPickerFooter: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 44, paddingHorizontal: 8 },
  coverLabel: { color: tokens.colors.textPrimary, fontSize: 12, fontWeight: "600", paddingHorizontal: 4, paddingVertical: 8 },
  coverAction: { color: tokens.colors.primary, fontSize: 13, fontWeight: "700", padding: 8 },
  submit: { marginTop: 24 },
  signInPrompt: { marginTop: tokens.spacing[12] },
});
