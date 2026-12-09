import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui/AppButton";
import { ClubPhotoAvatar } from "@/components/ui/ClubPhotoAvatar";
import { CategoryChip } from "@/components/ui/CategoryChip";
import { FormField } from "@/components/forms/FormField";
import { DateTimePickerField } from "@/components/forms/DateTimePickerField";
import type { ClubImageSource } from "@/data/clubs";
import { useClubs } from "@/hooks/useClubs";
import { addEvent } from "@/hooks/useEvents";
import { tokens } from "@/theme/tokens";
import { requireSignIn, useAuth } from "@/hooks/useAuth";

const formatDate = (date: Date) => date.toLocaleDateString("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

const formatTime = (date: Date) => date.toLocaleTimeString("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

const monthIndexes: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseDateLabel(label: string) {
  const normalized = label.trim().replace(/^[A-Za-z]{3},?\s*/, "");
  const match = normalized.match(/^([A-Za-z]{3,9})\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
  if (!match) return null;
  const month = monthIndexes[match[1].slice(0, 3).toLowerCase()];
  const day = Number(match[2]);
  if (month === undefined || day < 1 || day > 31) return null;
  const currentYear = new Date().getFullYear();
  const date = new Date(Number(match[3] ?? currentYear), month, day);
  if (!match[3] && date.getTime() < new Date(currentYear, new Date().getMonth(), new Date().getDate()).getTime()) {
    date.setFullYear(date.getFullYear() + 1);
  }
  return date;
}

function parseTimeLabel(label: string) {
  const match = label.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3]?.toUpperCase();
  if (minutes > 59 || (meridiem ? hours < 1 || hours > 12 : hours > 23)) return null;
  if (meridiem === "AM" && hours === 12) hours = 0;
  if (meridiem === "PM" && hours !== 12) hours += 12;
  const time = new Date();
  time.setHours(hours, minutes, 0, 0);
  return time;
}

function buildStartsAt(date: Date, time: Date) {
  const startsAt = new Date(date.getTime());
  startsAt.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return startsAt;
}

export default function CreateEventScreen() {
  const { clubId } = useLocalSearchParams<{ clubId?: string }>();
  const { clubs } = useClubs();
  const { isAuthenticated } = useAuth();
  const organizerClubs = useMemo(() => clubs.filter((club) => isAuthenticated && club.isOrganizer), [clubs, isAuthenticated]);
  const insets = useSafeAreaInsets();
  const requestedClubId = Array.isArray(clubId) ? clubId[0] : clubId;

  const [title, setTitle] = useState("");
  const [selectedHostClubId, setSelectedHostClubId] = useState<string | null>(null);
  const [clubSelectorVisible, setClubSelectorVisible] = useState(false);
  const [coverImage, setCoverImage] = useState<ClubImageSource | null>(null);
  const [dateLabel, setDateLabel] = useState("");
  const [timeLabel, setTimeLabel] = useState("");
  const [dateValue, setDateValue] = useState(new Date());
  const [timeValue, setTimeValue] = useState(new Date());
  const [location, setLocation] = useState("");
  const [attendanceAccess, setAttendanceAccess] = useState<"public" | "approval">("public");
  const [guestCapEnabled, setGuestCapEnabled] = useState(false);
  const [capacityText, setCapacityText] = useState("");
  const [description, setDescription] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [scheduleError, setScheduleError] = useState("");

  const requestedClub = organizerClubs.find((club) => club.id === requestedClubId);
  const hostClubId = selectedHostClubId && organizerClubs.some((club) => club.id === selectedHostClubId)
    ? selectedHostClubId
    : requestedClub?.id ?? organizerClubs[0]?.id ?? "";

  const errors = useMemo(() => {
    const capacity = capacityText.trim() ? Number(capacityText) : null;
    return {
      title: title.trim() ? "" : "Enter an event name to publish.",
      club: hostClubId ? "" : "Choose a club you organize.",
      date: dateLabel ? "" : "Choose an event date.",
      time: timeLabel ? "" : "Choose a start time.",
      location: location.trim() ? "" : "Add a location or room.",
      capacity: guestCapEnabled && (!Number.isInteger(capacity) || (capacity ?? 0) < 1)
        ? "Enter a positive whole-number guest cap."
        : "",
    };
  }, [title, hostClubId, dateLabel, timeLabel, location, capacityText, guestCapEnabled]);
  const isValid = Object.values(errors).every((error) => !error);
  const selectedClub = organizerClubs.find((club) => club.id === hostClubId);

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
        setCoverImage({ uri: result.assets[0].uri });
      }
    } catch {
      Alert.alert("Could not open photos", "Please try selecting a cover image again.");
    }
  };

  const setSelectedScheduleValue = (kind: "date" | "time", value: Date) => {
    if (kind === "date") {
      setDateValue(value);
      setDateLabel(formatDate(value));
    } else {
      setTimeValue(value);
      setTimeLabel(formatTime(value));
    }
    setScheduleError("");
  };

  const submit = () => {
    if (!requireSignIn()) return;
    setShowErrors(true);
    if (!isValid || !selectedClub) return;

    const eventDate = Platform.OS === "web" ? parseDateLabel(dateLabel) : dateValue;
    const eventTime = Platform.OS === "web" ? parseTimeLabel(timeLabel) : timeValue;
    const startsAt = eventDate && eventTime ? buildStartsAt(eventDate, eventTime) : null;
    if (!startsAt || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      setScheduleError("Choose a valid date and time in the future.");
      return;
    }

    const createdEvent = addEvent({
      title: title.trim(),
      category: selectedClub.category.toUpperCase(),
      hostClubId: selectedClub.id,
      hostClub: selectedClub.name,
      dateLabel: dateLabel.trim(),
      timeLabel: timeLabel.trim(),
      startsAt: startsAt.toISOString(),
      location: location.trim(),
      address: location.trim(),
      description: description.trim(),
      capacity: guestCapEnabled ? Number(capacityText) : null,
      attendanceAccess,
      coverImage,
    });
    if (createdEvent) router.replace({ pathname: "/club-hub", params: { clubId: selectedClub.id } });
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Close create event"
            accessibilityState={{ disabled: false }}
            onPress={() => router.back()}
            style={styles.headerButton}
          >
            <Image source={require("../../assets/events/create-event/close.svg")} contentFit="contain" style={styles.closeIcon} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.headerTitle}>Create an event</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <Text style={styles.intro}>Give your community something to look forward to.</Text>
          {!isAuthenticated ? <AppButton label="Sign in to create an event" accessibilityLabel="Sign in to create an event" onPress={() => requireSignIn()} variant="secondary" style={styles.signInPrompt} /> : null}

          <Text style={styles.sectionLabel}>Hosting as</Text>
          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={selectedClub ? `Hosting as ${selectedClub.name}. Change hosting club` : "Choose hosting club"}
            accessibilityState={{ expanded: clubSelectorVisible, disabled: organizerClubs.length < 2 }}
            disabled={organizerClubs.length < 2}
            onPress={() => setClubSelectorVisible((visible) => !visible)}
            style={styles.hostRow}
          >
            <ClubPhotoAvatar image={selectedClub?.image} name={selectedClub?.name ?? "Club"} size={40} accessibilityLabel={selectedClub ? `${selectedClub.name} emblem` : "Club image placeholder"} />
            <View style={styles.hostCopy}>
              <Text style={styles.hostEyebrow}>HOSTING AS</Text>
              <Text numberOfLines={1} style={styles.hostName}>{selectedClub?.name ?? "No organizer clubs available"}</Text>
            </View>
            {organizerClubs.length > 1 ? (
              <Image source={require("../../assets/events/create-event/chevron.svg")} contentFit="contain" style={styles.chevronIcon} />
            ) : null}
          </TouchableOpacity>
          {clubSelectorVisible ? (
            <View style={styles.clubOptions}>
              {organizerClubs.map((club) => (
                <CategoryChip
                  key={club.id}
                  label={club.name}
                  selected={hostClubId === club.id}
                  onPress={() => {
                    setSelectedHostClubId(club.id);
                    setClubSelectorVisible(false);
                  }}
                />
              ))}
            </View>
          ) : null}
          {showErrors && errors.club ? <Text accessibilityRole="alert" style={styles.error}>{errors.club}</Text> : null}

          <TouchableOpacity activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={coverImage ? "Change event cover image" : "Add event cover image"}
            accessibilityState={{ disabled: false }}
            onPress={chooseCover}
            style={[styles.coverPicker, coverImage ? styles.coverSelected : undefined]}
          >
            {coverImage ? (
              <>
                <Image source={coverImage} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityLabel="Selected event cover preview" />
                <View style={styles.coverScrim} />
                <Text style={styles.coverOverlayLabel}>Change cover</Text>
              </>
            ) : (
              <>
                <Image source={require("../../assets/events/create-event/camera.svg")} contentFit="contain" style={styles.cameraIcon} />
                <Text style={styles.coverLabel}>Set the scene. Add a cover.</Text>
              </>
            )}
          </TouchableOpacity>

          <FormField
            testID="create-event-title"
            label="Event name"
            value={title}
            onChangeText={setTitle}
            placeholder="Give your gathering a name"
            accessibilityLabel="Event name"
            error={showErrors ? errors.title : undefined}
          />

          <View style={styles.splitFields}>
            <DateTimePickerField
              kind="date"
              value={dateLabel}
              dateValue={dateValue}
              onChange={(value) => setSelectedScheduleValue("date", value)}
              onTextChange={(value) => { setDateLabel(value); setScheduleError(""); }}
              formatValue={formatDate}
              error={showErrors ? errors.date : undefined}
              testID="create-event-date"
            />
            <DateTimePickerField
              kind="time"
              value={timeLabel}
              dateValue={timeValue}
              onChange={(value) => setSelectedScheduleValue("time", value)}
              onTextChange={(value) => { setTimeLabel(value); setScheduleError(""); }}
              formatValue={formatTime}
              error={showErrors ? errors.time : undefined}
              testID="create-event-time"
            />
          </View>
          {showErrors && scheduleError ? <Text accessibilityRole="alert" style={styles.error}>{scheduleError}</Text> : null}

          <View style={styles.locationField}>
            <FormField testID="create-event-location" label="Where" value={location} onChangeText={setLocation} placeholder="Building and room or virtual link" accessibilityLabel="Event location, room, or virtual link" error={showErrors ? errors.location : undefined} />
            <Image source={require("../../assets/events/create-event/pin.svg")} contentFit="contain" style={styles.locationIcon} />
          </View>

          <Text style={styles.sectionLabel}>Who can attend?</Text>
          <View accessibilityRole="radiogroup" style={styles.accessOptions}>
            <TouchableOpacity activeOpacity={0.75} accessibilityRole="radio" accessibilityLabel="Public event" accessibilityState={{ checked: attendanceAccess === "public" }} onPress={() => setAttendanceAccess("public")} style={[styles.accessOption, attendanceAccess === "public" && styles.accessSelected]}>
              {attendanceAccess === "public" ? <Image source={require("../../assets/events/create-event/check.svg")} contentFit="contain" style={styles.accessCheck} /> : null}
              <Text style={[styles.accessText, attendanceAccess === "public" && styles.accessTextSelected]}>Public</Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.75} accessibilityRole="radio" accessibilityLabel="Approval required" accessibilityState={{ checked: attendanceAccess === "approval" }} onPress={() => setAttendanceAccess("approval")} style={[styles.accessOption, attendanceAccess === "approval" && styles.accessSelected]}>
              {attendanceAccess === "approval" ? <Image source={require("../../assets/events/create-event/check.svg")} contentFit="contain" style={styles.accessCheck} /> : null}
              <Text style={[styles.accessText, attendanceAccess === "approval" && styles.accessTextSelected]}>Approval required</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity activeOpacity={0.75} accessibilityRole="switch" accessibilityLabel="Set a guest capacity" accessibilityState={{ checked: guestCapEnabled, disabled: false }} onPress={() => setGuestCapEnabled((enabled) => !enabled)} style={styles.capacityToggleRow}>
            <View>
              <Text style={styles.capacityTitle}>Guest cap</Text>
              <Text style={styles.capacitySubtitle}>Optional · Keep it cozy</Text>
            </View>
            <View style={[styles.switchTrack, guestCapEnabled && styles.switchTrackOn]}>
              <View style={[styles.switchThumb, guestCapEnabled && styles.switchThumbOn]} />
            </View>
          </TouchableOpacity>
          {guestCapEnabled ? (
            <FormField label="Maximum guests" value={capacityText} onChangeText={setCapacityText} placeholder="Enter a guest limit" accessibilityLabel="Maximum guest capacity" keyboardType="numeric" error={showErrors ? errors.capacity : undefined} />
          ) : null}

          <FormField label="Description" value={description} onChangeText={setDescription} placeholder="What should guests know? (optional)" accessibilityLabel="Event description (optional)" multiline />
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, tokens.spacing[8]) }]}>
          <Text style={styles.footerHint}>{isValid ? "Your event is ready to publish." : "Add an event name to publish."}</Text>
          <AppButton
            label={isAuthenticated ? "Publish event" : "Sign in to publish event"}
            accessibilityLabel={isAuthenticated ? "Publish event" : "Sign in to publish event"}
            accessibilityState={{ disabled: isAuthenticated && !isValid }}
            disabled={isAuthenticated && !isValid}
            onPress={submit}
            testID="create-event-submit"
            style={styles.publishButton}
          />
        </View>
      </KeyboardAvoidingView>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  flex: { flex: 1 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: tokens.spacing[8], paddingBottom: tokens.spacing[8] },
  headerButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  closeIcon: { height: 22, width: 22 },
  headerTitle: { color: tokens.colors.textPrimary, fontSize: 20, fontWeight: "600" },
  headerSpacer: { width: 44 },
  content: { paddingBottom: tokens.spacing[16], paddingHorizontal: 20, paddingTop: tokens.spacing[8] },
  intro: { color: tokens.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  sectionLabel: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600", marginBottom: tokens.spacing[8], marginTop: tokens.spacing[16] },
  hostRow: { alignItems: "center", flexDirection: "row", minHeight: 48 },
  hostCopy: { flex: 1, marginLeft: tokens.spacing[12] },
  hostEyebrow: { color: tokens.colors.textSecondary, fontSize: 9, fontWeight: "600", letterSpacing: 0.5 },
  hostName: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600", marginTop: 3 },
  chevronIcon: { height: 18, width: 18 },
  clubOptions: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[8], marginTop: tokens.spacing[8] },
  coverPicker: { alignItems: "center", backgroundColor: tokens.colors.secondary, borderColor: tokens.colors.secondary, borderRadius: 20, borderWidth: 1, height: 110, justifyContent: "center", marginTop: tokens.spacing[16], overflow: "hidden", position: "relative" },
  coverSelected: { borderColor: tokens.colors.primary },
  coverScrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(20,20,22,0.28)" },
  cameraIcon: { height: 24, width: 24 },
  coverLabel: { color: tokens.colors.primary, fontSize: 12, fontWeight: "600", marginTop: tokens.spacing[12] },
  coverOverlayLabel: { color: tokens.colors.onPrimary, fontSize: 14, fontWeight: "600" },
  splitFields: { flexDirection: "row", gap: tokens.spacing[12] },
  locationField: { position: "relative" },
  locationIcon: { bottom: 15, height: 18, position: "absolute", right: 14, width: 18 },
  accessOptions: { alignItems: "center", backgroundColor: "#f0efeb", borderRadius: tokens.radius.pill, flexDirection: "row", minHeight: 44, padding: 4 },
  accessOption: { alignItems: "center", borderRadius: tokens.radius.pill, flex: 1, flexDirection: "row", height: 44, justifyContent: "center", minHeight: 44, paddingHorizontal: 6 },
  accessSelected: { backgroundColor: tokens.colors.surface },
  accessCheck: { height: 16, marginRight: 6, width: 16 },
  accessText: { color: tokens.colors.textSecondary, fontSize: 12 },
  accessTextSelected: { color: tokens.colors.primary, fontWeight: "600" },
  capacityToggleRow: { alignItems: "center", backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: 16, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", marginTop: tokens.spacing[16], minHeight: 58, paddingHorizontal: 15 },
  capacityTitle: { color: tokens.colors.textPrimary, fontSize: 13, fontWeight: "500" },
  capacitySubtitle: { color: tokens.colors.textSecondary, fontSize: 10, marginTop: 3 },
  switchTrack: { backgroundColor: "#e5e4e0", borderRadius: 13, height: 26, justifyContent: "center", paddingHorizontal: 3, width: 44 },
  switchTrackOn: { backgroundColor: tokens.colors.primary },
  switchThumb: { backgroundColor: tokens.colors.surface, borderRadius: 10, height: 20, width: 20 },
  switchThumbOn: { alignSelf: "flex-end" },
  error: { color: tokens.colors.errorText, fontSize: 12, marginTop: 5 },
  footer: { backgroundColor: tokens.colors.background, borderTopColor: tokens.colors.border, borderTopWidth: 1, paddingHorizontal: 20, paddingTop: tokens.spacing[8] },
  footerHint: { color: tokens.colors.textSecondary, fontSize: 12, marginBottom: tokens.spacing[8], textAlign: "center" },
  publishButton: { minHeight: 48 },
  signInPrompt: { marginTop: tokens.spacing[12] },
});
