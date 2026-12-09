import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui/AppButton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import type { CampusEvent } from "@/data/events";
import { useEvents } from "@/hooks/useEvents";
import { useSchedule } from "@/hooks/useSchedule";
import { tokens } from "@/theme/tokens";

type ScheduleTab = "upcoming" | "past";

function getUpcomingGroups(events: CampusEvent[], currentTime: number) {
  const now = new Date(currentTime);
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  startOfWeek.setDate(startOfWeek.getDate() - ((startOfWeek.getDay() + 6) % 7));
  const nextWeek = new Date(startOfWeek);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const weekAfterNext = new Date(nextWeek);
  weekAfterNext.setDate(weekAfterNext.getDate() + 7);
  const thisWeek = events.filter((event) => new Date(event.startsAt) < nextWeek);
  const nextWeekEvents = events.filter((event) => new Date(event.startsAt) >= nextWeek && new Date(event.startsAt) < weekAfterNext);
  const later = events.filter((event) => new Date(event.startsAt) >= weekAfterNext);

  return [
    { label: "THIS WEEK", events: thisWeek },
    { label: "NEXT WEEK", events: nextWeekEvents },
    { label: "COMING UP", events: later },
  ].filter((group) => group.events.length > 0);
}

function EventScheduleCard({ event, onOpen }: {
  event: CampusEvent;
  onOpen: () => void;
}) {
  return (
    <SurfaceCard style={styles.eventCard}>
      <View style={styles.cardRow}>
        <TouchableOpacity
          activeOpacity={0.75}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Open event details for ${event.title}`}
          accessibilityState={{ disabled: false }}
          onPress={onOpen}
          style={styles.eventDetailsButton}
        >
          {event.coverImage ? <Image source={event.coverImage} contentFit="cover" style={styles.thumbnail} accessibilityLabel={`${event.title} event image`} /> : <View style={[styles.thumbnail, styles.thumbnailPlaceholder]} accessible accessibilityRole="image" accessibilityLabel={`${event.title} has no cover image`} />}
          <View style={styles.eventCopy}>
            <Text numberOfLines={1} style={styles.eventDate}>{`${event.dateLabel} · ${event.timeLabel}`.toUpperCase()}</Text>
            <Text numberOfLines={2} style={styles.eventTitle}>{event.title}</Text>
            <Text numberOfLines={1} style={styles.eventClub}>{event.hostClub}</Text>
            <Text numberOfLines={1} style={styles.eventLocation}>{event.location}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </SurfaceCard>
  );
}

export default function MyScheduleScreen() {
  const { events } = useEvents();
  const { upcoming, past, now } = useSchedule(events);
  const [activeTab, setActiveTab] = useState<ScheduleTab>("upcoming");
  const activeEvents = activeTab === "upcoming" ? upcoming : past;
  const upcomingGroups = useMemo(() => getUpcomingGroups(upcoming, now), [upcoming, now]);

  const openEvent = (event: CampusEvent) => {
    router.push({ pathname: "/event-detail", params: { id: event.id } });
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.title}>Calendar</Text>

        <View accessibilityRole="tablist" style={styles.tabs}>
          <TouchableOpacity activeOpacity={0.75} testID="schedule-upcoming-tab" accessibilityRole="tab" accessibilityLabel={`Upcoming events, ${upcoming.length}`} accessibilityState={{ selected: activeTab === "upcoming" }} onPress={() => setActiveTab("upcoming")} style={[styles.tab, activeTab === "upcoming" && styles.selectedTab]}>
            <Text style={[styles.tabText, activeTab === "upcoming" && styles.selectedTabText]}>Upcoming · {upcoming.length}</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.75} testID="schedule-past-tab" accessibilityRole="tab" accessibilityLabel={`Past events, ${past.length}`} accessibilityState={{ selected: activeTab === "past" }} onPress={() => setActiveTab("past")} style={[styles.tab, activeTab === "past" && styles.selectedTab]}>
            <Text style={[styles.tabText, activeTab === "past" && styles.selectedTabText]}>Past</Text>
          </TouchableOpacity>
        </View>

        {activeEvents.length === 0 ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>{activeTab === "upcoming" ? "Nothing on your calendar yet" : "No past events yet"}</Text>
            <Text style={styles.emptyDescription}>{activeTab === "upcoming" ? "RSVP to an event and it will show up here." : "Events you have attended will appear here."}</Text>
            <AppButton label="Browse Discover" accessibilityLabel="Browse events in Discover" onPress={() => router.replace("/discover")} style={styles.emptyAction} />
          </SurfaceCard>
        ) : activeTab === "upcoming" ? (
          <View style={styles.eventGroups}>
            {upcomingGroups.map((group) => (
              <View key={group.label}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <View style={styles.groupEvents}>
                  {group.events.map((event) => <EventScheduleCard key={event.id} event={event} onOpen={() => openEvent(event)} />)}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.eventGroups}>
            <Text style={styles.groupLabel}>COMPLETED</Text>
            <View style={styles.groupEvents}>
              {past.map((event) => <EventScheduleCard key={event.id} event={event} onOpen={() => openEvent(event)} />)}
            </View>
          </View>
        )}
      </ScrollView>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  scrollContent: { paddingBottom: tokens.spacing[24], paddingHorizontal: tokens.spacing[20], paddingTop: tokens.spacing[16] },
  title: { color: tokens.colors.textPrimary, fontSize: 30, fontWeight: "600", lineHeight: 41 },
  tabs: { alignItems: "center", backgroundColor: "#f0efeb", borderRadius: tokens.radius.pill, flexDirection: "row", marginTop: tokens.spacing[24], minHeight: 44, padding: tokens.spacing[4] },
  tab: { alignItems: "center", borderRadius: tokens.radius.pill, flex: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: tokens.spacing[8] },
  selectedTab: { backgroundColor: tokens.colors.surface },
  tabText: { color: tokens.colors.textSecondary, fontSize: 13 },
  selectedTabText: { color: tokens.colors.primary, fontWeight: "600" },
  eventGroups: { gap: tokens.spacing[20], marginTop: tokens.spacing[24] },
  groupLabel: { color: tokens.colors.textSecondary, fontSize: 11, fontWeight: "600", letterSpacing: 0.4, marginBottom: tokens.spacing[12] },
  groupEvents: { gap: tokens.spacing[12] },
  eventCard: { padding: tokens.spacing[12] },
  cardRow: { alignItems: "center", flexDirection: "row", gap: tokens.spacing[8] },
  eventDetailsButton: { alignItems: "center", flex: 1, flexDirection: "row", minHeight: 92 },
  thumbnail: { backgroundColor: tokens.colors.secondary, borderRadius: 13, height: 92, width: 82 },
  thumbnailPlaceholder: { backgroundColor: tokens.colors.secondary },
  eventCopy: { flex: 1, marginLeft: tokens.spacing[12] },
  eventDate: { color: tokens.colors.primary, fontSize: 10, fontWeight: "600" },
  eventTitle: { color: tokens.colors.textPrimary, fontSize: 17, fontWeight: "600", lineHeight: 23, marginTop: 4 },
  eventClub: { color: tokens.colors.textSecondary, fontSize: 10, marginTop: 3 },
  eventLocation: { color: tokens.colors.textSecondary, fontSize: 10, marginTop: 5 },
  emptyCard: { marginTop: tokens.spacing[24] },
  emptyTitle: { color: tokens.colors.textPrimary, fontSize: 18, fontWeight: "600" },
  emptyDescription: { color: tokens.colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: tokens.spacing[8] },
  emptyAction: { marginTop: tokens.spacing[16] },
});
