import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton } from "@/components/ui/AppButton";
import { CategoryChip } from "@/components/ui/CategoryChip";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { GuestAvatar } from "@/components/ui/GuestAvatar";
import { FormField } from "@/components/forms/FormField";
import type { ClubImageSource } from "@/data/clubs";
import type { UserProfile } from "@/hooks/useProfile";
import { getClubMemberCount } from "@/data/clubs";
import { useClubs } from "@/hooks/useClubs";
import { useProfile } from "@/hooks/useProfile";
import { tokens } from "@/theme/tokens";
import { requireSignIn, useAuth } from "@/hooks/useAuth";

const interests = ["Tech", "Arts", "Sports", "Culture"];

export default function ProfileScreen() {
  const { profile, saveProfile } = useProfile();
  const { isAuthenticated, signOut } = useAuth();
  const { clubs } = useClubs();
  const joinedClubs = isAuthenticated ? clubs.filter((club) => club.isJoined || club.isOrganizer) : [];
  const [draftState, setDraftState] = useState<UserProfile>(profile);
  const [dirty, setDirty] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const draft = dirty && draftState.id === profile.id ? draftState : profile;

  const update = (field: "displayName" | "username" | "email" | "bio", value: string) => {
    if (!requireSignIn()) return;
    setDraftState((current) => ({ ...(dirty && current.id === profile.id ? current : profile), [field]: value }));
    setDirty(true);
    setSaveMessage("");
  };

  const toggleInterest = (interest: string) => {
    if (!requireSignIn()) return;
    setDraftState((current) => {
      const base = dirty && current.id === profile.id ? current : profile;
      return {
        ...base,
        interests: base.interests.includes(interest)
          ? base.interests.filter((item) => item !== interest)
          : [...base.interests, interest],
      };
    });
    setDirty(true);
    setSaveMessage("");
  };

  const changePhoto = async () => {
    if (!requireSignIn()) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        setDraftState((current) => ({ ...(dirty && current.id === profile.id ? current : profile), avatar: { uri: result.assets[0].uri } as ClubImageSource }));
        setDirty(true);
        setSaveMessage("");
      }
    } catch {
      Alert.alert("Could not open photos", "Please try selecting a profile photo again.");
    }
  };

  const save = async () => {
    if (!requireSignIn()) return;
    if (!draft.displayName.trim()) {
      setSaveMessage("Add your name before saving.");
      return;
    }
    try {
      await saveProfile({ ...draft, displayName: draft.displayName.trim(), username: draft.username.trim(), email: draft.email.trim(), bio: draft.bio.trim() });
      setDirty(false);
      setSaveMessage("Changes saved.");
    } catch {
      setSaveMessage("Could not save changes. Please try again.");
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {!isAuthenticated ? (
          <View style={styles.guestState}>
            <GuestAvatar size={tokens.spacing[64]} accessibilityLabel="Guest account icon" />
            <Text accessibilityRole="header" style={styles.guestName}>Guest</Text>
            <Text style={styles.guestPrompt}>Sign in or create an account to join clubs, RSVP, and build your profile.</Text>
            <TouchableOpacity
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
              accessibilityState={{ disabled: false }}
              onPress={() => router.push("/sign-in")}
              style={styles.guestPrimaryButton}
            >
              <Text numberOfLines={1} style={styles.guestPrimaryLabel}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Create account"
              accessibilityState={{ disabled: false }}
              onPress={() => router.push({ pathname: "/sign-in", params: { mode: "create" } })}
              style={styles.guestSecondaryButton}
            >
              <Text numberOfLines={1} style={styles.guestSecondaryLabel}>Create Account</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.title}>Your profile</Text>
            <SurfaceCard style={styles.authCard}>
              <Text style={styles.authCopy}>Signed in as {profile.email || profile.username}</Text>
              <AppButton label="Sign out" accessibilityLabel="Sign out of your account" onPress={() => void signOut()} variant="secondary" style={styles.authButton} />
            </SurfaceCard>

            <View style={styles.identity}>
              {draft.avatar ? <Image source={draft.avatar} contentFit="cover" style={styles.avatar} accessibilityLabel={`${draft.displayName || "Your"} profile photo`} /> : <GuestAvatar size={tokens.spacing[64]} accessibilityLabel="Profile photo placeholder" />}
              <View style={styles.identityCopy}>
                <Text numberOfLines={1} style={styles.name}>{draft.displayName || "Your name"}</Text>
                <Text numberOfLines={1} style={styles.subtitle}>Make yourself at home.</Text>
                <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Change profile photo" accessibilityState={{ disabled: false }} onPress={changePhoto} style={styles.changePhotoButton}>
                  <Text style={styles.changePhotoText}>Change photo</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.fields}>
              <FormField label="Full name" value={draft.displayName} onChangeText={(value) => update("displayName", value)} placeholder="Your name" accessibilityLabel="Full name" />
              <FormField label="Username" value={draft.username} onChangeText={(value) => update("username", value)} placeholder="@username" accessibilityLabel="Username" />
              <FormField label="Email address" value={draft.email} onChangeText={(value) => update("email", value)} placeholder="you@university.edu" accessibilityLabel="Email address" />
              <FormField label="Bio" value={draft.bio} onChangeText={(value) => update("bio", value)} placeholder="Tell people a little about yourself" accessibilityLabel="Profile bio" multiline />
            </View>

            <Text style={styles.interestsTitle}>Your interests</Text>
            <View style={styles.interestsRow}>
              {interests.map((interest) => (
                <CategoryChip key={interest} label={interest} selected={draft.interests.includes(interest)} onPress={() => toggleInterest(interest)} />
              ))}
            </View>

            <Text style={styles.interestsTitle}>Your clubs</Text>
            <View style={styles.joinedClubs}>
              {joinedClubs.length ? joinedClubs.map((club) => (
                <SurfaceCard key={club.id} style={styles.joinedClubCard}>
                  <TouchableOpacity activeOpacity={0.75} accessible accessibilityRole="button" accessibilityLabel={`Open ${club.name} club`} accessibilityState={{ disabled: false }} onPress={() => router.push({ pathname: "/club-hub", params: { clubId: club.id } })} style={styles.joinedClubRow}>
                    <ClubPhotoAvatar image={club.image} name={club.name} size={tokens.sizes.profileClubAvatar} accessibilityLabel={`${club.name} profile picture`} />
                    <View style={styles.joinedClubCopy}>
                      <Text numberOfLines={1} style={styles.joinedClubName}>{club.name}</Text>
                      <Text numberOfLines={1} style={styles.joinedClubMeta}>{getClubMemberCount(club)} members</Text>
                    </View>
                  </TouchableOpacity>
                </SurfaceCard>
              )) : (
                <SurfaceCard style={styles.joinedClubCard}>
                  <Text style={styles.joinedClubMeta}>No clubs joined yet</Text>
                </SurfaceCard>
              )}
            </View>

            {saveMessage ? <Text accessibilityRole={saveMessage.startsWith("Could not") || saveMessage.startsWith("Add") ? "alert" : undefined} style={saveMessage.startsWith("Could not") || saveMessage.startsWith("Add") ? styles.saveError : styles.saveSuccess}>{saveMessage}</Text> : null}
            <AppButton label={dirty ? "Save changes" : "Saved"} accessibilityLabel={dirty ? "Save profile changes" : "Profile changes saved"} accessibilityState={{ disabled: !dirty }} disabled={!dirty} onPress={save} style={styles.saveButton} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: tokens.colors.background, flex: 1 },
  content: { paddingBottom: tokens.spacing[24], paddingHorizontal: tokens.spacing[20], paddingTop: tokens.spacing[16] },
  authCard: { marginTop: tokens.spacing[16], padding: tokens.spacing[12] },
  authCopy: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[13].fontSize, lineHeight: tokens.typography.size[16].lineHeight },
  authButton: { marginTop: tokens.spacing[8] },
  guestState: { alignItems: "center", flexGrow: 1, justifyContent: "center", paddingVertical: tokens.spacing[24] },
  guestName: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[24].fontSize, fontWeight: "700", marginTop: tokens.spacing[12] },
  guestPrompt: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[14].fontSize, lineHeight: tokens.spacing[20], marginTop: tokens.spacing[8], maxWidth: 320, textAlign: "center" },
  guestPrimaryButton: { alignItems: "center", backgroundColor: tokens.colors.primary, borderRadius: tokens.radius.pill, justifyContent: "center", marginTop: tokens.spacing[20], minHeight: 48, paddingHorizontal: tokens.spacing[20], width: "100%" },
  guestPrimaryLabel: { color: tokens.colors.onPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "700" },
  guestSecondaryButton: { alignItems: "center", backgroundColor: tokens.colors.secondary, borderColor: tokens.colors.border, borderRadius: tokens.radius.pill, borderWidth: 1, justifyContent: "center", marginTop: tokens.spacing[12], minHeight: 48, paddingHorizontal: tokens.spacing[20], width: "100%" },
  guestSecondaryLabel: { color: tokens.colors.primary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "700" },
  title: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[24].fontSize, fontWeight: "600", lineHeight: tokens.typography.size[24].lineHeight },
  identity: { alignItems: "center", flexDirection: "row", marginTop: tokens.spacing[16] },
  avatar: { backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.pill, height: tokens.spacing[64], width: tokens.spacing[64] },
  identityCopy: { flex: 1, marginLeft: tokens.spacing[12] },
  name: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[18].fontSize, fontWeight: "600" },
  subtitle: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[13].fontSize, marginTop: tokens.spacing[4] },
  changePhotoButton: { alignSelf: "flex-start", justifyContent: "center", minHeight: tokens.sizes.touchTarget, paddingVertical: tokens.spacing[4] },
  changePhotoText: { color: tokens.colors.primary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  fields: { marginTop: tokens.spacing[8] },
  interestsTitle: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600", marginBottom: tokens.spacing[8], marginTop: tokens.spacing[20] },
  interestsRow: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[8] },
  joinedClubs: { gap: tokens.spacing[8] },
  joinedClubCard: { padding: tokens.spacing[12] },
  joinedClubRow: { alignItems: "center", flexDirection: "row", gap: tokens.spacing[12], minHeight: tokens.sizes.touchTarget },
  joinedClubCopy: { flex: 1 },
  joinedClubName: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  joinedClubMeta: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[12].fontSize, marginTop: tokens.spacing[4] },
  saveButton: { marginTop: tokens.spacing[16] },
  saveSuccess: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[13].fontSize, marginTop: tokens.spacing[12] },
  saveError: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[13].fontSize, marginTop: tokens.spacing[12] },
});
