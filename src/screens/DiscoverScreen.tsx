import { useEffect, useMemo, useState } from "react";
import { FlatList, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { GuestAvatar } from "@/components/ui/GuestAvatar";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import type { Club } from "@/data/clubs";
import { getClubMemberCount } from "@/data/clubs";
import type { CampusEvent } from "@/data/events";
import { useClubs } from "@/hooks/useClubs";
import { useEventRsvp } from "@/hooks/useEventRsvp";
import { useProfile } from "@/hooks/useProfile";
import { useEvents } from "@/hooks/useEvents";
import { requireSignIn, useAuth } from "@/hooks/useAuth";
import { tokens } from "@/theme/tokens";

const categories = ["All", "Tech", "Arts", "Sports", "Culture"] as const;
type Category = (typeof categories)[number];

function matchesCategory(category: Category, value: string) {
  return category === "All" || value.toLowerCase().includes(category.toLowerCase());
}

function ClubCard({ club, onOpen, onToggleJoin, isAuthenticated }: {
  club: Club;
  onOpen: () => void;
  onToggleJoin: () => void;
  isAuthenticated: boolean;
}) {
  const isOrganizer = isAuthenticated && club.isOrganizer;
  const isJoined = isAuthenticated && (club.isJoined || club.isOrganizer);

  useEffect(() => {
    if (__DEV__ && Platform.OS !== "web") {
      console.log("[Discover club join state]", { clubId: club.id, isJoined, isOrganizer });
    }
  }, [club.id, isOrganizer, isJoined]);

  return (
    <SurfaceCard style={styles.clubCard}>
      <TouchableOpacity activeOpacity={0.75}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Open ${club.name} club hub`}
        accessibilityState={{ disabled: false }}
        onPress={onOpen}
        style={styles.clubDetails}
      >
        <ClubPhotoAvatar image={club.image} name={club.name} size={tokens.sizes.clubEmblem} style={styles.clubEmblem} accessibilityLabel={`${club.name} profile picture`} />
        <Text numberOfLines={2} style={styles.clubName}>{club.name}</Text>
        <Text numberOfLines={1} style={styles.memberCount}>{getClubMemberCount(club)} members</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`discover-join-${club.id}`}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={isOrganizer ? `You organize ${club.name}` : isJoined ? `Leave ${club.name}` : isAuthenticated ? `Join ${club.name}` : `Sign in to join ${club.name}`}
        accessibilityState={{ selected: isJoined, disabled: isOrganizer }}
        disabled={isOrganizer}
        onPress={onToggleJoin}
        onLayout={({ nativeEvent: { layout } }) => {
          if (__DEV__ && Platform.OS !== "web") console.log("[Discover club join layout]", { clubId: club.id, isJoined, isOrganizer, ...layout });
        }}
        style={[styles.joinButton, { backgroundColor: isJoined ? "#ddf3e8" : "#4f46e5" }]}
      >
        <Text numberOfLines={1} style={[styles.joinButtonLabel, { color: isJoined ? "#14532d" : "#ffffff" }]}>{isJoined ? "Joined" : "Join"}</Text>
      </TouchableOpacity>
    </SurfaceCard>
  );
}

function EventFeedCard({ event, onOpen }: { event: CampusEvent; onOpen: () => void }) {
  const rsvp = useEventRsvp(event.id, event.spotsRemaining);
  const goingCount = event.capacity !== null && rsvp.spotsRemaining !== null
    ? Math.max(0, event.capacity - rsvp.spotsRemaining)
    : null;
  const weekday = event.dateLabel.split(",")[0];
  const date = event.dateLabel.split(",")[1]?.trim();

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      accessible
      testID={`discover-event-${event.id}`}
      accessibilityRole="button"
      accessibilityLabel={`View event ${event.title}, hosted by ${event.hostClub}`}
      accessibilityState={{ disabled: false }}
      onPress={onOpen}
      style={styles.eventPressable}
    >
      <SurfaceCard style={styles.eventCard}>
        <View style={styles.eventCoverFrame}>
          {event.coverImage ? <Image source={event.coverImage} contentFit="cover" style={styles.eventCover} accessibilityLabel={`${event.title} cover image`} /> : <View style={styles.eventCoverPlaceholder} accessible accessibilityRole="image" accessibilityLabel={`${event.title} has no cover image`} />}
          <View style={styles.dateBadge}>
            <Text numberOfLines={1} style={styles.dateWeekday}>{weekday}</Text>
            <Text numberOfLines={1} style={styles.dateValue}>{date ?? event.timeLabel}</Text>
          </View>
        </View>
        <View style={styles.eventContent}>
          <Text numberOfLines={1} style={styles.eventTitle}>{event.title}</Text>
          <View style={styles.eventFooter}>
            <View style={styles.locationRow}>
              <Image source={require("../../assets/discover/pin.svg")} contentFit="contain" style={styles.pinIcon} accessibilityLabel="" />
              <Text numberOfLines={1} style={styles.locationText}>{event.location}</Text>
            </View>
            <Text numberOfLines={1} style={styles.attendeeCount}>{goingCount === null ? "Open attendance" : `${goingCount} going`}</Text>
          </View>
        </View>
      </SurfaceCard>
    </TouchableOpacity>
  );
}

export default function Discover() {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category>("All");
  const { clubs, toggleJoin } = useClubs();
  const { events } = useEvents();
  const { profile } = useProfile();
  const { isAuthenticated } = useAuth();
  const normalizedQuery = query.trim().toLowerCase();

  const visibleClubs = useMemo(() => clubs.filter((club) => {
    const matchesText = `${club.name} ${club.category} ${club.description}`.toLowerCase().includes(normalizedQuery);
    return matchesText && matchesCategory(selectedCategory, club.category);
  }), [clubs, normalizedQuery, selectedCategory]);

  const visibleEvents = useMemo(() => events.filter((event) => {
    const searchableText = `${event.title} ${event.hostClub} ${event.category} ${event.location} ${event.description}`.toLowerCase();
    const hostClub = clubs.find((club) => club.id === event.hostClubId);
    const matchesText = searchableText.includes(normalizedQuery);
    const matchesSelectedCategory = matchesCategory(selectedCategory, event.category) ||
      (hostClub ? matchesCategory(selectedCategory, hostClub.category) : false);
    return matchesText && matchesSelectedCategory;
  }), [clubs, events, normalizedQuery, selectedCategory]);

  const listHeader = (
    <View>
      <View style={styles.headerRow}>
        <View style={styles.greetingBlock}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>Find your people.</Text>
          <Text numberOfLines={1} style={styles.greeting}>{isAuthenticated ? (profile.displayName.trim() ? `Welcome, ${profile.displayName.trim().split(/\s+/)[0]}` : "Welcome back") : "Guest · Sign in"}</Text>
        </View>
        <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={isAuthenticated ? "Open your profile" : "Guest account. Sign in or create an account"} accessibilityState={{ disabled: false }} onPress={() => router.push("/profile")} style={styles.profileTarget}>
          {profile.avatar ? <Image source={profile.avatar} contentFit="cover" style={styles.profileAvatar} accessibilityLabel="Profile photo" /> : <GuestAvatar size={tokens.sizes.profileAvatar} accessibilityLabel={isAuthenticated ? "Profile photo placeholder" : "Guest account icon"} />}
        </TouchableOpacity>
      </View>

      <View style={styles.searchBox}>
        <Image source={require("../../assets/discover/search.svg")} contentFit="contain" style={styles.searchIcon} accessibilityLabel="" />
        <TextInput
          testID="discover-search"
          accessibilityRole="search"
          accessibilityLabel="Search clubs and events"
          accessibilityState={{ disabled: false }}
          placeholder="Search clubs, events, or a vibe"
          placeholderTextColor={tokens.colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
          returnKeyType="search"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
        {categories.map((category) => (
          <TouchableOpacity activeOpacity={0.75}
            key={category}
            accessible
            testID={`discover-category-${category.toLowerCase()}`}
            accessibilityRole="button"
            accessibilityLabel={`${category} category`}
            accessibilityState={{ selected: selectedCategory === category, disabled: false }}
            hitSlop={7}
            onPress={() => setSelectedCategory(category)}
            style={[
              styles.categoryChip,
              selectedCategory === category ? styles.activeCategoryChip : category === "Tech" ? styles.categoryTech : category === "Arts" ? styles.categoryArts : category === "Sports" ? styles.categorySports : category === "Culture" ? styles.categoryCulture : null,
            ]}
          >
            <Text style={[styles.categoryLabel, category === "Arts" ? styles.categoryLabelArts : category === "Sports" ? styles.categoryLabelSports : category === "Culture" ? styles.categoryLabelCulture : styles.categoryLabelAll, selectedCategory === category && styles.activeCategoryLabel]}>{category}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.sectionHeadingRow}>
        <Text accessibilityRole="header" style={styles.clubSectionTitle}>Clubs</Text>
        <View style={styles.sectionActions}>
          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="See all clubs and clear filters"
            accessibilityState={{ disabled: false }}
            onPress={() => { setQuery(""); setSelectedCategory("All"); }}
            style={styles.seeAllTarget}
          >
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Create a club"
            accessibilityState={{ disabled: false }}
            onPress={() => { if (requireSignIn()) router.push("/create-club"); }}
            style={styles.createClubTarget}
          >
            <Text style={styles.createClubLabel}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clubsRow}>
        {visibleClubs.length ? visibleClubs.map((club) => (
          <ClubCard
            key={club.id}
            club={club}
            isAuthenticated={isAuthenticated}
            onOpen={() => router.push({ pathname: "/club-hub", params: { clubId: club.id } })}
            onToggleJoin={() => { if (requireSignIn()) toggleJoin(club.id, profile); }}
          />
        )) : <Text style={styles.noClubs}>{clubs.length ? "No clubs match those filters." : "No clubs are available yet."}</Text>}
      </ScrollView>

      <Text accessibilityRole="header" style={styles.eventsHeading}>Make time for something good</Text>
    </View>
  );

  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <FlatList
        data={visibleEvents}
        keyExtractor={(event) => event.id}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.emptyEvents}>{events.length ? "No events match those filters." : "No events yet. Check back soon."}</Text>}
        renderItem={({ item }) => (
          <EventFeedCard
            event={item}
            onOpen={() => router.push({ pathname: "/event-detail", params: { id: item.id } })}
          />
        )}
      />

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: tokens.colors.background, flex: 1 },
  listContent: { paddingBottom: tokens.spacing[16], paddingHorizontal: tokens.spacing[20] },
  headerRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingTop: tokens.spacing[12] },
  greetingBlock: { flex: 1, marginRight: tokens.spacing[16] },
  title: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[29].fontSize, fontWeight: "600", lineHeight: tokens.typography.size[29].lineHeight },
  greeting: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[13].fontSize, lineHeight: tokens.typography.size[13].lineHeight, marginTop: 0 },
  profileTarget: { alignItems: "center", height: tokens.sizes.touchTarget, justifyContent: "center", width: tokens.sizes.touchTarget },
  profileAvatar: { borderRadius: tokens.radius.navigation, height: tokens.sizes.profileAvatar, width: tokens.sizes.profileAvatar },
  searchBox: { alignItems: "center", backgroundColor: tokens.colors.searchBackground, borderRadius: tokens.radius.xl, flexDirection: "row", height: tokens.sizes.searchBar, marginTop: tokens.spacing[16], paddingHorizontal: tokens.spacing[16] },
  searchIcon: { height: tokens.spacing[20], marginRight: tokens.spacing[12], width: tokens.spacing[20] },
  searchInput: { color: tokens.colors.textPrimary, flex: 1, fontSize: tokens.typography.size[13].fontSize, minHeight: tokens.sizes.searchBar, paddingVertical: 0 },
  categoryRow: { alignItems: "center", columnGap: tokens.spacing[8], paddingTop: tokens.spacing[16] },
  categoryChip: { alignItems: "center", borderRadius: tokens.radius.md, minHeight: Math.max(44, tokens.sizes.categoryChip), justifyContent: "center", paddingHorizontal: tokens.spacing[16] },
  activeCategoryChip: { backgroundColor: tokens.colors.primary },
  categoryTech: { backgroundColor: tokens.colors.secondary },
  categoryArts: { backgroundColor: tokens.colors.artsChip },
  categorySports: { backgroundColor: tokens.colors.sportsChip },
  categoryCulture: { backgroundColor: tokens.colors.cultureChip },
  categoryLabel: { color: tokens.colors.primary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "600" },
  activeCategoryLabel: { color: tokens.colors.onPrimary },
  categoryLabelAll: { color: tokens.colors.primary },
  categoryLabelTech: { color: tokens.colors.primary },
  categoryLabelArts: { color: tokens.colors.artsChipText },
  categoryLabelSports: { color: tokens.colors.sportsChipText },
  categoryLabelCulture: { color: tokens.colors.cultureChipText },
  sectionHeadingRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: tokens.spacing[20] },
  clubSectionTitle: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[21].fontSize, fontWeight: "600", lineHeight: tokens.typography.size[21].lineHeight },
  sectionActions: { alignItems: "center", flexDirection: "row" },
  seeAllTarget: { alignItems: "center", justifyContent: "center", minHeight: tokens.sizes.touchTarget, paddingHorizontal: tokens.spacing[8] },
  seeAll: { color: tokens.colors.primary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "600" },
  createClubTarget: { alignItems: "center", backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.pill, height: tokens.sizes.touchTarget, justifyContent: "center", marginLeft: tokens.spacing[4], width: tokens.sizes.touchTarget },
  createClubLabel: { color: tokens.colors.primary, fontSize: tokens.typography.size[21].fontSize, fontWeight: "500", lineHeight: tokens.typography.size[21].lineHeight },
  clubsRow: { columnGap: tokens.spacing[8], paddingBottom: tokens.spacing[4], paddingHorizontal: tokens.spacing[20], paddingTop: tokens.spacing[8] },
  clubCard: { alignItems: "center", borderRadius: tokens.radius.card, flexShrink: 0, minHeight: tokens.sizes.clubCardHeight, justifyContent: "space-between", padding: tokens.spacing[8], width: tokens.sizes.clubCardWidth },
  clubDetails: { alignItems: "center", flexGrow: 1, flexShrink: 0, justifyContent: "flex-start", minHeight: 0, width: "100%" },
  clubEmblem: { borderRadius: tokens.radius.navigation, height: tokens.sizes.clubEmblem, marginBottom: tokens.spacing[4], width: tokens.sizes.clubEmblem },
  clubName: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[12].fontSize, fontWeight: "600", lineHeight: tokens.spacing[16], minHeight: tokens.spacing[32], textAlign: "center", width: "100%" },
  memberCount: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[10].fontSize, lineHeight: tokens.typography.size[10].lineHeight, marginTop: tokens.spacing[4], textAlign: "center", width: "100%" },
  joinButton: { alignItems: "center", alignSelf: "stretch", borderRadius: 12, flexShrink: 0, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  joinButtonLabel: { fontSize: tokens.typography.size[12].fontSize, fontWeight: "700", textAlign: "center" },
  noClubs: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[13].fontSize, paddingVertical: tokens.spacing[16] },
  eventsHeading: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[21].fontSize, fontWeight: "600", lineHeight: tokens.typography.size[21].lineHeight, marginBottom: tokens.spacing[8], marginTop: tokens.spacing[24] },
  eventPressable: { marginBottom: tokens.spacing[12] },
  eventCard: { borderRadius: tokens.radius.eventCard, overflow: "hidden", padding: 0 },
  eventCoverFrame: { height: tokens.sizes.eventCoverHeight, position: "relative", width: "100%" },
  eventCover: { height: "100%", width: "100%" },
  eventCoverPlaceholder: { backgroundColor: tokens.colors.secondary, height: "100%", width: "100%" },
  dateBadge: { backgroundColor: tokens.colors.surface, borderRadius: tokens.radius.md, left: tokens.spacing[12], minWidth: tokens.spacing[48], paddingHorizontal: tokens.spacing[8], paddingVertical: tokens.spacing[4], position: "absolute", top: tokens.spacing[12] },
  dateWeekday: { color: tokens.colors.primary, fontSize: tokens.typography.size[9].fontSize, fontWeight: "700", textAlign: "center", textTransform: "uppercase" },
  dateValue: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[10].fontSize, fontWeight: "700", textAlign: "center" },
  eventContent: { padding: tokens.spacing[12] },
  eventTitle: { color: tokens.colors.textPrimary, fontFamily: tokens.typography.fontFamily.outfit, fontSize: tokens.typography.size[18].fontSize, fontWeight: "600", lineHeight: tokens.typography.size[24].lineHeight, marginTop: tokens.spacing[4] },
  eventFooter: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: tokens.spacing[8] },
  locationRow: { alignItems: "center", flex: 1, flexDirection: "row", marginRight: tokens.spacing[8] },
  pinIcon: { height: tokens.spacing[16], marginRight: tokens.spacing[4], width: tokens.spacing[16] },
  locationText: { color: tokens.colors.textSecondary, flex: 1, fontSize: tokens.typography.size[11].fontSize },
  attendeesRow: { alignItems: "center", flexDirection: "row", flexShrink: 0 },
  attendeeStack: { flexDirection: "row", paddingLeft: tokens.spacing[4] },
  attendeeAvatar: { borderColor: tokens.colors.surface, borderRadius: tokens.radius.pill, borderWidth: 2, height: tokens.sizes.attendeeAvatar, width: tokens.sizes.attendeeAvatar },
  overlappingAvatar: { marginLeft: -tokens.spacing[8] },
  attendeeCount: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[10].fontSize, fontWeight: "600", marginLeft: tokens.spacing[4] },
  emptyEvents: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[14].fontSize, paddingBottom: tokens.spacing[24], paddingTop: tokens.spacing[8], textAlign: "center" },
  pressed: { opacity: 0.88 },
});
