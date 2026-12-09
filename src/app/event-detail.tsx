import { useEffect } from "react";
import { Platform, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BadgePill } from "@/components/ui/BadgePill";
import { AppButton } from "@/components/ui/AppButton";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { CategoryChip } from "@/components/ui/CategoryChip";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useEvents } from "@/hooks/useEvents";
import { useClubs } from "@/hooks/useClubs";
import { useEventRsvp } from "@/hooks/useEventRsvp";
import { tokens } from "@/theme/tokens";
import { requireSignIn, useAuth } from "@/hooks/useAuth";

function MetadataRow({ icon, title, detail }: { icon: number; title: string; detail: string }) {
  return (
    <View style={styles.metadataRow}>
      <View style={styles.iconTile}>
        <Image source={icon} contentFit="contain" style={styles.metadataIcon} />
      </View>
      <View style={styles.metadataText}>
        <Text numberOfLines={1} style={styles.metadataTitle}>{title}</Text>
        <Text numberOfLines={2} style={styles.metadataDetail}>{detail}</Text>
      </View>
    </View>
  );
}

export default function EventDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { events } = useEvents();
  const { clubs } = useClubs();
  const { isAuthenticated } = useAuth();
  const eventId = Array.isArray(id) ? id[0] : id ?? "";
  const event = events.find((candidate) => candidate.id === eventId);
  const hostClub = clubs.find((club) => club.id === event?.hostClubId);
  const rsvp = useEventRsvp(eventId, event?.spotsRemaining ?? null);
  const isGoing = isAuthenticated && rsvp.going;
  useEffect(() => {
    if (__DEV__ && Platform.OS !== "web") {
      console.log("[Event RSVP state]", { eventId, isGoing: rsvp.going });
    }
  }, [eventId, rsvp.going]);
  if (!event) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
        <SurfaceCard style={styles.missingEvent}>
          <Text style={styles.missingTitle}>Event not found</Text>
          <Text style={styles.missingText}>This event may have been removed or is not available yet.</Text>
          <AppButton label="Browse events" accessibilityLabel="Return to Discover to browse events" onPress={() => router.replace("/discover")} />
        </SurfaceCard>
      </SafeAreaView>
    );
  }
  const onShare = async () => {
    await Share.share({ message: `${event.title} — ${event.dateLabel}, ${event.timeLabel} at ${event.location}` });
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          {event.coverImage ? <Image source={event.coverImage} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityLabel={`${event.title} event cover`} /> : <View style={[StyleSheet.absoluteFill, styles.coverPlaceholder]} accessible accessibilityRole="image" accessibilityLabel={`${event.title} has no cover image`} />}
          <View style={styles.scrim} />
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Back to Discover" accessibilityState={{ disabled: false }} onPress={() => router.replace("/discover")} style={[styles.heroControl, styles.backControl]}>
            <Image source={require("../../assets/events/back.svg")} contentFit="contain" style={styles.heroIcon} />
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Share ${event.title}`} accessibilityState={{ disabled: false }} onPress={onShare} style={[styles.heroControl, styles.shareControl]}>
            <Image source={require("../../assets/events/share.svg")} contentFit="contain" style={styles.heroIcon} />
          </TouchableOpacity>
        </View>

        <SurfaceCard style={styles.overview}>
          <View style={styles.badges}>
            <CategoryChip label={event.category} />
          {isGoing ? <BadgePill label="You’re going" /> : null}
          {rsvp.isFull && !isGoing ? <BadgePill label="Full" tone="warning" /> : null}
          </View>
          <Text accessibilityRole="header" style={styles.title}>{event.title}</Text>

          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`View ${event.hostClub}`}
            accessibilityState={{ disabled: false, expanded: false }}
            onPress={() => router.push({ pathname: "/club-hub", params: { clubId: event.hostClubId } })}
            style={styles.hostRow}
          >
            <ClubPhotoAvatar image={hostClub?.image} name={event.hostClub} size={40} accessibilityLabel={`${event.hostClub} emblem`} />
            <View style={styles.hostText}>
              <Text numberOfLines={1} style={styles.hostName}>{event.hostClub}</Text>
              <Text numberOfLines={1} style={styles.hostCaption}>Hosted by your community</Text>
            </View>
            <Image source={require("../../assets/events/arrow.svg")} contentFit="contain" style={styles.arrowIcon} />
          </TouchableOpacity>

          <View style={styles.metadata}>
            <MetadataRow icon={require("../../assets/events/calendar.svg")} title={event.dateLabel} detail={event.timeLabel} />
            <MetadataRow icon={require("../../assets/events/pin.svg")} title={event.location} detail={event.address} />
            <MetadataRow
              icon={require("../../assets/events/clubs.svg")}
              title={rsvp.isFull ? "Event is full" : event.capacity === null ? "Open attendance" : `${rsvp.spotsRemaining}/${event.capacity} spots left`}
              detail={rsvp.isFull ? "This event has reached capacity." : event.admission}
            />
          </View>

          <Text style={styles.description}>{event.description}</Text>
        </SurfaceCard>
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: Math.max(insets.bottom, tokens.spacing[8]) }]}>
        <TouchableOpacity
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={isGoing ? "RSVP'd" : isAuthenticated ? "RSVP" : "Sign in to RSVP"}
          accessibilityState={{ selected: isGoing, disabled: rsvp.isFull && !isGoing }}
          disabled={rsvp.isFull && !isGoing}
          onPress={() => { if (requireSignIn()) rsvp.toggleGoing(); }}
          testID="event-rsvp-toggle"
          onLayout={({ nativeEvent: { layout } }) => {
            if (__DEV__ && Platform.OS !== "web") console.log("[Event RSVP layout]", { eventId: event.id, isGoing: rsvp.going, ...layout });
          }}
          style={[styles.rsvpButton, { backgroundColor: isGoing ? "#ddf3e8" : "#4f46e5" }]}
        >
          <Text numberOfLines={1} style={[styles.rsvpButtonLabel, { color: isGoing ? "#14532d" : "#ffffff" }]}>{isGoing ? "RSVP'd" : "RSVP"}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  missingEvent: { margin: tokens.spacing[20], marginTop: "auto", marginBottom: "auto", padding: tokens.spacing[20] },
  missingTitle: { color: tokens.colors.textPrimary, fontSize: 20, fontWeight: "700" },
  missingText: { color: tokens.colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: tokens.spacing[16], marginTop: tokens.spacing[8] },
  coverPlaceholder: { backgroundColor: tokens.colors.secondary },
  scrollContent: { paddingBottom: 16 },
  hero: { height: 278, overflow: "hidden", position: "relative" },
  scrim: { backgroundColor: "rgba(20,20,22,0.18)", height: 52, left: 0, position: "absolute", right: 0, top: 0 },
  heroControl: { alignItems: "center", backgroundColor: tokens.colors.surface, borderRadius: 22, height: 44, justifyContent: "center", position: "absolute", top: 58, width: 44 },
  backControl: { left: 20 },
  shareControl: { right: 20 },
  heroIcon: { height: 24, width: 24 },
  overview: { backgroundColor: tokens.colors.background, borderRadius: 28, marginTop: -24, paddingHorizontal: 20, paddingTop: 23, zIndex: 1 },
  badges: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "space-between", minHeight: 30 },
  title: { color: tokens.colors.textPrimary, fontSize: 34, fontWeight: "700", lineHeight: 46, marginTop: 12 },
  hostRow: { alignItems: "center", flexDirection: "row", minHeight: 52, marginTop: 12 },
  hostText: { flex: 1, marginLeft: 12 },
  hostName: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600" },
  hostCaption: { color: tokens.colors.textSecondary, fontSize: 11, marginTop: 3 },
  arrowIcon: { height: 19, marginLeft: 10, width: 19 },
  metadata: { gap: 16, marginTop: 22 },
  metadataRow: { alignItems: "center", flexDirection: "row", minHeight: 44 },
  iconTile: { alignItems: "center", backgroundColor: "#f0efeb", borderRadius: tokens.radius.lg, height: 38, justifyContent: "center", width: 38 },
  metadataIcon: { height: 20, width: 20 },
  metadataText: { flex: 1, marginLeft: 14 },
  metadataTitle: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600" },
  metadataDetail: { color: tokens.colors.textSecondary, fontSize: 11, lineHeight: 15, marginTop: 2 },
  description: { color: tokens.colors.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 22 },
  actionBar: { alignItems: "center", backgroundColor: tokens.colors.surface, borderTopColor: tokens.colors.border, borderTopWidth: 1, flexDirection: "row", flexShrink: 0, minHeight: tokens.spacing[48], paddingHorizontal: 20, paddingTop: 8 },
  rsvpButton: { alignItems: "center", borderRadius: 12, flex: 1, flexShrink: 0, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  rsvpButtonLabel: { fontSize: tokens.typography.size[14].fontSize, fontWeight: "700", textAlign: "center" },
});
