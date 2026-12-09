import { useEffect, useMemo, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui/AppButton";
import { BadgePill } from "@/components/ui/BadgePill";
import { CategoryChip } from "@/components/ui/CategoryChip";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import type { ClubAnnouncement } from "@/data/clubs";
import { getClubMemberCount, getClubMembers } from "@/data/clubs";
import { useClubs } from "@/hooks/useClubs";
import { useProfile } from "@/hooks/useProfile";
import { useEvents } from "@/hooks/useEvents";
import { useEventRsvp } from "@/hooks/useEventRsvp";
import { pickClubImage } from "@/hooks/pickClubImage";
import { tokens } from "@/theme/tokens";
import { requireSignIn, useAuth } from "@/hooks/useAuth";

type HubTab = "events" | "announcements" | "members";

function ClubEventCard({ event, onOpen }: { event: import("@/data/events").CampusEvent; onOpen: () => void }) {
  const rsvp = useEventRsvp(event.id, event.spotsRemaining);
  const goingCount = event.capacity === null || rsvp.spotsRemaining === null
    ? null
    : Math.max(0, event.capacity - rsvp.spotsRemaining);

  return (
    <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Open event ${event.title}`} accessibilityState={{ disabled: false }} onPress={onOpen} style={styles.eventCard}>
      {event.coverImage ? <Image source={event.coverImage} contentFit="cover" style={styles.eventImage} accessibilityLabel={`${event.title} thumbnail`} /> : <View style={[styles.eventImage, styles.imagePlaceholder]} accessible accessibilityRole="image" accessibilityLabel={`${event.title} has no cover image`} />}
      <View style={styles.eventInfo}>
        <Text numberOfLines={1} style={styles.eventDate}>{event.dateLabel.toUpperCase()} · {event.timeLabel.split("–")[0]}</Text>
        <Text numberOfLines={1} style={styles.eventTitle}>{event.title}</Text>
        <Text numberOfLines={1} style={styles.eventMeta}>{goingCount === null ? "Open attendance" : `${goingCount} going · ${rsvp.spotsRemaining} spots left`}</Text>
      </View>
    </TouchableOpacity>
  );
}

export default function ClubHubScreen() {
  const insets = useSafeAreaInsets();
  const { clubId } = useLocalSearchParams<{ clubId?: string }>();
  const { clubs, toggleJoin, updateClubImage, addAnnouncement } = useClubs();
  const { events } = useEvents();
  const { profile } = useProfile();
  const { isAuthenticated } = useAuth();
  const [tabSelection, setTabSelection] = useState<{ clubId?: string; tab: HubTab }>({ clubId, tab: "events" });
  const tab = tabSelection.clubId === clubId ? tabSelection.tab : "events";
  const setTab = (nextTab: HubTab) => setTabSelection({ clubId, tab: nextTab });
  const [draftState, setDraftState] = useState<{ clubId?: string; value: string }>({ clubId, value: "" });
  const announcementDraft = draftState.clubId === clubId ? draftState.value : "";
  const setAnnouncementDraft = (value: string) => setDraftState({ clubId, value });
  const [now, setNow] = useState(() => Date.now());
  const club = clubs.find((candidate) => candidate.id === clubId);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const clubEvents = useMemo(() => events.filter((event) => event.hostClubId === club?.id && new Date(event.startsAt).getTime() >= now), [events, club?.id, now]);
  const currentClubIsOrganizer = isAuthenticated && (club?.isOrganizer ?? false);
  const currentClubIsJoined = isAuthenticated && ((club?.isJoined ?? false) || currentClubIsOrganizer);
  useEffect(() => {
    if (__DEV__ && Platform.OS !== "web") {
      console.log("[Club Hub join state]", { clubId: club?.id, isJoined: currentClubIsJoined, isOrganizer: currentClubIsOrganizer });
    }
  }, [club?.id, currentClubIsJoined, currentClubIsOrganizer]);
  const clubMemberList = useMemo(() => club ? getClubMembers(club) : [], [club]);

  if (!club) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
        <View style={styles.missingClub}>
          <SurfaceCard style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Club not found</Text>
            <Text style={styles.emptyText}>This club may have been removed or is not available yet.</Text>
            <AppButton label="Browse clubs" accessibilityLabel="Return to Discover to browse clubs" onPress={() => router.replace("/discover")} />
          </SurfaceCard>
        </View>
      </SafeAreaView>
    );
  }

  const announcements: ClubAnnouncement[] = club.announcements ?? [];
  const openCreateEvent = () => {
    if (!requireSignIn() || !club.isOrganizer) return;
    router.push({ pathname: "/create-event", params: { clubId: club.id } });
  };
  const changeClubPicture = async () => {
    if (!requireSignIn() || club.isOrganizer !== true) return;
    const uri = await pickClubImage();
    if (uri) updateClubImage(club.id, { uri });
  };
  const postAnnouncement = () => {
    if (!requireSignIn() || club.isOrganizer !== true) return;
    const message = announcementDraft.trim();
    if (!message) return;
    addAnnouncement(club.id, message);
    setAnnouncementDraft("");
  };

  return (
    <SafeAreaView edges={currentClubIsOrganizer ? [] : ["top"]} style={styles.safeArea}>
      <View style={styles.banner}>
        {club.banner ? <Image source={club.banner} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityLabel={`${club.name} banner`} /> : <View style={[StyleSheet.absoluteFill, styles.imagePlaceholder]} accessible accessibilityRole="image" accessibilityLabel={`${club.name} has no banner image`} />}
        <TouchableOpacity activeOpacity={0.75} accessible accessibilityRole="button" accessibilityLabel="Go back" accessibilityState={{ disabled: false }} onPress={() => router.back()} style={[styles.headerButton, styles.backButton]}>
          <Image source={require("../../assets/events/back.svg")} contentFit="contain" style={styles.headerIcon} accessible={false} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.75} accessible accessibilityRole="button" accessibilityLabel="View club events" accessibilityState={{ selected: tab === "events", disabled: false }} onPress={() => setTab("events")} style={[styles.headerButton, styles.eventsButton]}>
          <Image source={require("../../assets/schedule/calendar.svg")} contentFit="contain" style={styles.headerIcon} accessible={false} />
        </TouchableOpacity>
        <View style={styles.clubAvatarPosition}>
          {currentClubIsOrganizer ? (
            <TouchableOpacity activeOpacity={0.75}
              accessible
              accessibilityRole="button"
              accessibilityLabel={`Edit ${club.name} profile picture`}
              accessibilityState={{ disabled: false }}
              onPress={changeClubPicture}
              style={styles.photoEditButton}
            >
              <ClubPhotoAvatar image={club.image} name={club.name} size={tokens.sizes.clubHubAvatar} accessibilityLabel="" accessible={false} />
              <View style={styles.editPhotoBadge}>
                <Text style={styles.editPhotoText}>Edit</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <ClubPhotoAvatar image={club.image} name={club.name} size={tokens.sizes.clubHubAvatar} accessibilityLabel={`${club.name} profile picture`} />
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.identityRow}>
          <CategoryChip label={club.category.toUpperCase()} />
          {currentClubIsOrganizer ? <BadgePill label="ORGANIZER" tone="neutral" /> : null}
        </View>
        <Text accessibilityRole="header" style={styles.title}>{club.name}</Text>
        <Text style={styles.memberLine}>{getClubMemberCount(club)} members  ·  {club.location}</Text>
        <Text style={styles.bio}>{club.description}</Text>

        <View accessibilityRole="tablist" style={styles.tabs}>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="tab" accessibilityLabel="Events" accessibilityState={{ selected: tab === "events", disabled: false }} onPress={() => setTab("events")} style={[styles.tab, tab === "events" && styles.selectedTab]}>
            <Text numberOfLines={1} style={[styles.tabText, tab === "events" && styles.selectedTabText]}>Events</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="tab" accessibilityLabel="Announcements" accessibilityState={{ selected: tab === "announcements", disabled: false }} onPress={() => setTab("announcements")} style={[styles.tab, tab === "announcements" && styles.selectedTab]}>
            <Text numberOfLines={1} style={[styles.tabText, tab === "announcements" && styles.selectedTabText]}>Announcements</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="tab" accessibilityLabel={`Members, ${getClubMemberCount(club)} people`} accessibilityState={{ selected: tab === "members", disabled: false }} onPress={() => setTab("members")} style={[styles.tab, tab === "members" && styles.selectedTab]}>
            <Text numberOfLines={1} style={[styles.tabText, tab === "members" && styles.selectedTabText]}>Members ({getClubMemberCount(club)})</Text>
          </TouchableOpacity>
        </View>

        {tab === "events" ? (
          <>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Coming up</Text>
              {currentClubIsOrganizer ? (
                <AppButton
                  label="New Event"
                  accessibilityLabel={`Create an event for ${club.name}`}
                  icon={<Image source={require("../../assets/clubs/plus.svg")} contentFit="contain" style={styles.plusIcon} tintColor={tokens.colors.onPrimary} />}
                  onPress={openCreateEvent}
                  testID="club-create-event"
                  style={styles.newEventButton}
                />
              ) : null}
            </View>
            {clubEvents.length > 0 ? clubEvents.map((event) => (
              <ClubEventCard key={event.id} event={event} onOpen={() => router.push({ pathname: "/event-detail", params: { id: event.id } })} />
            )) : (
              <SurfaceCard style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No upcoming events yet</Text>
                <Text style={styles.emptyText}>{currentClubIsOrganizer ? "Create the first event for your members." : "Check back soon for the next meetup."}</Text>
              </SurfaceCard>
            )}
          </>
        ) : tab === "announcements" ? (
          <View style={styles.announcementList}>
            {currentClubIsOrganizer ? (
              <SurfaceCard style={styles.announcementComposer}>
                <TextInput
                  accessibilityLabel="Announcement message"
                  accessibilityHint="Write an update for this club"
                  multiline
                  placeholder="Share an update with club members"
                  placeholderTextColor={tokens.colors.textSecondary}
                  textAlignVertical="top"
                  value={announcementDraft}
                  onChangeText={setAnnouncementDraft}
                  style={styles.announcementInput}
                />
                <AppButton
                  label="Post announcement"
                  accessibilityLabel="Post club announcement"
                  accessibilityState={{ disabled: !announcementDraft.trim() }}
                  disabled={!announcementDraft.trim()}
                  onPress={postAnnouncement}
                />
              </SurfaceCard>
            ) : null}
            {announcements.length ? announcements.map((announcement, index) => (
              <SurfaceCard key={announcement.id ?? `${club.id}-announcement-${index}`} style={styles.announcementCard}>
                <Text style={styles.announcementTime}>{announcement.timestamp}</Text>
                <Text style={styles.announcementText}>{announcement.text}</Text>
              </SurfaceCard>
            )) : (
              <SurfaceCard style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No announcements yet</Text>
                <Text style={styles.emptyText}>Club updates will show up here.</Text>
              </SurfaceCard>
            )}
          </View>
        ) : (
          <View style={styles.memberList}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Members ({getClubMemberCount(club)})</Text>
            {clubMemberList.length ? clubMemberList.map((member) => {
              const roleLabel = member.role[0].toUpperCase() + member.role.slice(1);
              const initials = member.displayName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
              return (
                <SurfaceCard key={member.membershipId} style={styles.memberCard}>
                  <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`View ${member.displayName}'s profile`} accessibilityState={{ disabled: false }} onPress={() => router.push({ pathname: "/member-profile", params: { clubId: club.id, memberId: member.userId } })} style={styles.memberRow}>
                    {member.avatar ? (
                      <Image source={member.avatar} contentFit="cover" style={styles.memberAvatar} accessibilityLabel={`${member.displayName} avatar`} />
                    ) : (
                      <View style={styles.memberAvatarFallback}>
                        <Text style={styles.memberInitials}>{initials}</Text>
                      </View>
                    )}
                    <Text numberOfLines={1} style={styles.memberName}>{member.displayName}</Text>
                    <BadgePill label={roleLabel} tone={member.role === "organizer" ? "success" : "neutral"} />
                  </TouchableOpacity>
                </SurfaceCard>
              );
            }) : (
              <SurfaceCard style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No members yet</Text>
                <Text style={styles.emptyText}>Club members will appear here when they join.</Text>
              </SurfaceCard>
            )}
          </View>
        )}
      </ScrollView>

      <View style={[styles.joinActionBar, { paddingBottom: Math.max(insets.bottom, tokens.spacing[12]) }]}>
        <TouchableOpacity
          testID="club-join-toggle"
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={currentClubIsOrganizer ? `You organize ${club.name}` : currentClubIsJoined ? `Leave ${club.name}` : isAuthenticated ? `Join ${club.name}` : `Sign in to join ${club.name}`}
          accessibilityState={{ selected: currentClubIsJoined, disabled: currentClubIsOrganizer }}
          disabled={currentClubIsOrganizer}
          onPress={() => { if (requireSignIn()) toggleJoin(club.id, profile); }}
          onLayout={({ nativeEvent: { layout } }) => {
            if (__DEV__ && Platform.OS !== "web") console.log("[Club Hub join layout]", { clubId: club.id, isJoined: currentClubIsJoined, isOrganizer: currentClubIsOrganizer, ...layout });
          }}
          style={[styles.joinButton, { backgroundColor: currentClubIsJoined ? "#ddf3e8" : "#4f46e5" }]}
        >
          <Text numberOfLines={1} style={[styles.joinButtonLabel, { color: currentClubIsJoined ? "#14532d" : "#ffffff" }]}>{currentClubIsJoined ? "Joined" : "Join"}</Text>
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  banner: { backgroundColor: tokens.colors.secondary, height: 200, position: "relative" },
  imagePlaceholder: { backgroundColor: tokens.colors.secondary },
  missingClub: { flex: 1, justifyContent: "center", padding: tokens.spacing[20] },
  headerButton: { alignItems: "center", backgroundColor: tokens.colors.surface, borderRadius: 22, height: 44, justifyContent: "center", position: "absolute", top: 58, width: 44, zIndex: 2 },
  backButton: { left: 20 },
  eventsButton: { right: 20 },
  headerIcon: { height: 24, width: 24 },
  clubAvatarPosition: { height: tokens.sizes.clubHubAvatar, left: 20, position: "absolute", top: 160, width: tokens.sizes.clubHubAvatar, zIndex: 3 },
  photoEditButton: { height: tokens.sizes.clubHubAvatar, position: "relative", width: tokens.sizes.clubHubAvatar },
  editPhotoBadge: { alignItems: "center", backgroundColor: tokens.colors.primary, borderColor: tokens.colors.background, borderRadius: tokens.radius.pill, borderWidth: 2, bottom: 0, justifyContent: "center", minHeight: 24, paddingHorizontal: tokens.spacing[8], position: "absolute", right: 0 },
  editPhotoText: { color: tokens.colors.onPrimary, fontSize: tokens.typography.size[9].fontSize, fontWeight: "700" },
  scrollContent: { paddingBottom: 20, paddingHorizontal: 20, paddingTop: 48 },
  identityRow: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "flex-end", minHeight: 34 },
  title: { color: tokens.colors.textPrimary, fontSize: 32, fontWeight: "700", lineHeight: 43, marginTop: 12 },
  memberLine: { color: tokens.colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 8 },
  bio: { color: tokens.colors.textSecondary, fontSize: 14, lineHeight: 19, marginTop: 12 },
  joinActionBar: { backgroundColor: tokens.colors.surface, borderTopColor: tokens.colors.border, borderTopWidth: 1, flexShrink: 0, paddingHorizontal: tokens.spacing[20], paddingTop: tokens.spacing[8], paddingBottom: tokens.spacing[8] },
  joinButton: { alignItems: "center", borderRadius: 12, flexShrink: 0, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  joinButtonLabel: { fontSize: tokens.typography.size[14].fontSize, fontWeight: "700", textAlign: "center" },
  tabs: { alignItems: "center", backgroundColor: "#f0efeb", borderRadius: 22, flexDirection: "row", marginTop: 22, padding: 4 },
  tab: { alignItems: "center", borderRadius: 18, flex: 1, height: 36, justifyContent: "center", minHeight: 44 },
  selectedTab: { backgroundColor: tokens.colors.surface },
  tabText: { color: tokens.colors.textSecondary, fontSize: 12, fontWeight: "500" },
  selectedTabText: { color: tokens.colors.primary, fontSize: 13, fontWeight: "700" },
  sectionHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: 22, minHeight: 44 },
  sectionTitle: { color: tokens.colors.textPrimary, fontSize: 21, fontWeight: "700" },
  newEventButton: { minHeight: 40, paddingHorizontal: 14 },
  plusIcon: { height: 16, width: 16 },
  eventCard: { alignItems: "center", backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: 20, borderWidth: 1, flexDirection: "row", marginTop: 12, minHeight: 98, padding: 9 },
  eventImage: { borderRadius: 14, height: 78, width: 78 },
  eventInfo: { flex: 1, marginLeft: 13 },
  eventDate: { color: tokens.colors.primary, fontSize: 10, fontWeight: "600" },
  eventTitle: { color: tokens.colors.textPrimary, fontSize: 16, fontWeight: "700", marginTop: 6 },
  eventMeta: { color: tokens.colors.textSecondary, fontSize: 11, marginTop: 5 },
  emptyCard: { marginTop: 12 },
  emptyTitle: { color: tokens.colors.textPrimary, fontSize: 16, fontWeight: "600" },
  emptyText: { color: tokens.colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 5 },
  announcementList: { gap: 12, marginTop: 18 },
  announcementComposer: { gap: tokens.spacing[12], padding: tokens.spacing[12] },
  announcementInput: { borderColor: tokens.colors.border, borderRadius: tokens.radius.lg, borderWidth: 1, color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, minHeight: 96, padding: tokens.spacing[12] },
  memberList: { gap: tokens.spacing[12], marginTop: tokens.spacing[16] },
  memberCard: { padding: tokens.spacing[12] },
  memberRow: { alignItems: "center", flexDirection: "row", gap: tokens.spacing[12], minHeight: tokens.sizes.touchTarget },
  memberAvatar: { backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.pill, height: tokens.sizes.touchTarget, width: tokens.sizes.touchTarget },
  memberAvatarFallback: { alignItems: "center", backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.pill, height: tokens.sizes.touchTarget, justifyContent: "center", width: tokens.sizes.touchTarget },
  memberInitials: { color: tokens.colors.primary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "700" },
  memberName: { color: tokens.colors.textPrimary, flex: 1, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600" },
  announcementCard: { padding: 16 },
  announcementTime: { color: tokens.colors.primary, fontSize: 12, fontWeight: "600" },
  announcementText: { color: tokens.colors.textPrimary, fontSize: 14, lineHeight: 21, marginTop: 8 },
});
