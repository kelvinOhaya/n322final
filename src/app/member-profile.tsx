import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { BadgePill } from "@/components/ui/BadgePill";
import { useClubs } from "@/hooks/useClubs";
import { getClubMembers } from "@/data/clubs";
import { tokens } from "@/theme/tokens";

export default function MemberProfileScreen() {
  const params = useLocalSearchParams<{ clubId?: string; memberId?: string }>();
  const clubId = Array.isArray(params.clubId) ? params.clubId[0] : params.clubId;
  const memberId = Array.isArray(params.memberId) ? params.memberId[0] : params.memberId;
  const { clubs } = useClubs();
  const membership = clubs.reduce<{ club: (typeof clubs)[number]; member: ReturnType<typeof getClubMembers>[number] } | null>((found, club) => {
    if (found) return found;
    const member = getClubMembers(club).find((candidate) => candidate.userId === memberId && (!clubId || club.id === clubId));
    return member ? { club, member } : null;
  }, null);
  const member = membership?.member;
  const joinedClubs = memberId ? clubs.filter((club) => getClubMembers(club).some((candidate) => candidate.userId === memberId)) : [];

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Go back" accessibilityState={{ disabled: false }} onPress={() => router.back()} style={styles.backButton}>
          <Image source={require("../../assets/events/back.svg")} contentFit="contain" style={styles.backIcon} accessible={false} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.headerTitle}>Member profile</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {member ? (
          <>
            <SurfaceCard style={styles.profileCard}>
              <ClubPhotoAvatar image={member.avatar} name={member.displayName} size={88} accessibilityLabel={`${member.displayName} profile picture`} />
              <Text numberOfLines={2} style={styles.name}>{member.displayName || "Club member"}</Text>
              <BadgePill label={member.role[0].toUpperCase() + member.role.slice(1)} tone={member.role === "organizer" ? "success" : "neutral"} />
              <Text style={styles.bio}>{member.bio?.trim() || "No bio added yet."}</Text>
            </SurfaceCard>

            <Text accessibilityRole="header" style={styles.sectionTitle}>Clubs</Text>
            {joinedClubs.length ? joinedClubs.map((club) => {
              const clubMember = getClubMembers(club).find((candidate) => candidate.userId === memberId);
              return (
                <SurfaceCard key={club.id} style={styles.clubCard}>
                  <View style={styles.clubRow}>
                    <ClubPhotoAvatar image={club.image} name={club.name} size={48} accessibilityLabel={`${club.name} profile picture`} />
                    <View style={styles.clubCopy}>
                      <Text numberOfLines={1} style={styles.clubName}>{club.name}</Text>
                      <Text numberOfLines={1} style={styles.clubMeta}>{club.id === clubId ? "Current club" : clubMember?.role ?? "Member"}</Text>
                    </View>
                  </View>
                </SurfaceCard>
              );
            }) : (
              <SurfaceCard style={styles.clubCard}><Text style={styles.body}>No shared club information is available.</Text></SurfaceCard>
            )}
          </>
        ) : (
          <SurfaceCard style={styles.profileCard}>
            <Text style={styles.name}>Member unavailable</Text>
            <Text style={styles.body}>This member may have left the club or is no longer available.</Text>
          </SurfaceCard>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: tokens.spacing[20], minHeight: 56 },
  backButton: { alignItems: "center", backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: tokens.radius.pill, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  backIcon: { height: 22, width: 22 },
  headerTitle: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[16].fontSize, fontWeight: "700" },
  headerSpacer: { height: 44, width: 44 },
  content: { padding: tokens.spacing[20], paddingBottom: tokens.spacing[32] },
  profileCard: { alignItems: "center", padding: tokens.spacing[20] },
  name: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[21].fontSize, fontWeight: "700", marginTop: tokens.spacing[12], textAlign: "center" },
  bio: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[14].fontSize, lineHeight: 20, marginTop: tokens.spacing[12], textAlign: "center" },
  body: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[14].fontSize, lineHeight: 20 },
  sectionTitle: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[18].fontSize, fontWeight: "700", marginBottom: tokens.spacing[12], marginTop: tokens.spacing[24] },
  clubCard: { marginBottom: tokens.spacing[8], padding: tokens.spacing[12] },
  clubRow: { alignItems: "center", flexDirection: "row", minHeight: 48 },
  clubCopy: { flex: 1, marginLeft: tokens.spacing[12] },
  clubName: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  clubMeta: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[12].fontSize, marginTop: tokens.spacing[4] },
});
