import { collection, doc, onSnapshot } from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import type { Club, ClubAnnouncement, ClubImageSource, ClubMemberRecord } from "@/data/clubs";
import type { CampusEvent } from "@/data/events";
import type { UserProfile } from "@/hooks/useProfile";
import { clubsHydrated, getClubsSnapshot, replaceClubsFromRemote } from "@/hooks/useClubs";
import { eventsHydrated, getEventsSnapshot, replaceEventsFromRemote } from "@/hooks/useEvents";
import { getProfileSnapshot, hydrateProfileForUser, profileHydrated, replaceProfileFromRemote } from "@/hooks/useProfile";
import { hydrateRsvpsForUser, replaceRsvpsFromRemote, rsvpsHydrated, setRemoteEventSpots } from "@/hooks/useEventRsvp";
import { flushPendingRemoteOperations, getPendingRemoteOperations, hydratePendingRemoteOperations, type RemoteOperation } from "@/firebase/remote";
import { firebaseAuth, firestore, getOrCreateFirebaseUser } from "@/firebase/firebase";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

let unsubscribeAll: (() => void) | null = null;
let unsubscribeAuth: (() => void) | null = null;
let flushTimer: ReturnType<typeof setInterval> | null = null;
let connectionAttempt = 0;
let disposed = false;
let previousAuthUid: string | null = null;
let hasObservedAuthState = false;
let syncGeneration = 0;
let connectingUid: string | null = null;
let permissionRefreshUid: string | null = null;
const permissionRecoveries = new Map<string, Promise<void>>();

function report(message: string, error?: unknown) {
  if (__DEV__) console.warn(`[Firebase sync] ${message}`, error);
}

function handleListenerError(uid: string, source: string, error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
    ? error.code.toLowerCase()
    : "";
  report(`${source} listener failed.`, error);
  if (!code.endsWith("permission-denied")) return;
  if (permissionRefreshUid === uid) {
    traceFirebaseActivity("permission retry skipped; token already refreshed for this account", { uid, source });
    return;
  }
  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== uid || user.isAnonymous || permissionRecoveries.has(uid)) return;
  permissionRefreshUid = uid;
  const recoveryAttempt = connectionAttempt;
  const recoveryGeneration = syncGeneration;
  traceFirebaseActivity("permission denied; refreshing auth token and reattaching listeners", { uid, source });
  const recovery = (async () => {
    await user.getIdToken(true);
    if (disposed || connectionAttempt !== recoveryAttempt || syncGeneration !== recoveryGeneration || firebaseAuth.currentUser?.uid !== uid) return;
    const detachPrevious = unsubscribeAll;
    unsubscribeAll = null;
    detachPrevious?.();
    unsubscribeAll = attachListeners(uid);
    traceFirebaseActivity("Firestore listeners reattached after token refresh", { uid, source });
  })().catch((refreshError) => {
    report(`Could not refresh the account token after ${source} listener was denied.`, refreshError);
  }).finally(() => {
    permissionRecoveries.delete(uid);
  });
  permissionRecoveries.set(uid, recovery);
}

function imageSource(url: unknown, fallback: ClubImageSource | null): ClubImageSource | null {
  if (typeof url === "string" && url.length) return { uri: url };
  return fallback;
}

function normalizeStartsAt(value: unknown, fallback?: string, dateLabel?: unknown, timeLabel?: unknown) {
  if (typeof value === "string" && Number.isFinite(new Date(value).getTime())) return value;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return date.toISOString();
  }
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const date = value.toDate();
    if (date instanceof Date && Number.isFinite(date.getTime())) return date.toISOString();
  }
  if (fallback && Number.isFinite(new Date(fallback).getTime())) return fallback;

  if (typeof dateLabel === "string" && typeof timeLabel === "string") {
    const dateText = dateLabel.trim().replace(/^[A-Za-z]{3},?\s+(?=[A-Za-z]{3,9}\s+\d)/, "");
    const dateMatch = dateText.match(/^([A-Za-z]{3,9})\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
    const timeMatch = timeLabel.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (dateMatch && timeMatch) {
      const months: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
      const month = months[dateMatch[1].slice(0, 3).toLowerCase()];
      const day = Number(dateMatch[2]);
      let hours = Number(timeMatch[1]);
      const minutes = Number(timeMatch[2] ?? 0);
      const meridiem = timeMatch[3]?.toUpperCase();
      if (month !== undefined && day >= 1 && day <= 31 && minutes < 60 && (meridiem ? hours >= 1 && hours <= 12 : hours <= 23)) {
        if (meridiem === "AM" && hours === 12) hours = 0;
        if (meridiem === "PM" && hours !== 12) hours += 12;
        const currentYear = new Date().getFullYear();
        const parsed = new Date(Number(dateMatch[3] ?? currentYear), month, day, hours, minutes, 0, 0);
        if (!dateMatch[3] && parsed.getTime() < Date.now()) parsed.setFullYear(parsed.getFullYear() + 1);
        if (Number.isFinite(parsed.getTime()) && parsed.getMonth() === month && parsed.getDate() === day) return parsed.toISOString();
      }
    }
  }
  return "";
}

function applyPendingMemberships(members: ClubMemberRecord[], clubId: string, uid: string) {
  const result = members.filter((member) => member.userId !== uid);
  for (const operation of getPendingRemoteOperations(uid)) {
    if (operation.type !== "membership" || operation.clubId !== clubId || !operation.joined) continue;
    result.push({
      membershipId: uid,
      clubId,
      userId: uid,
      displayName: operation.profile.displayName || "Club member",
      bio: operation.profile.bio ?? "",
      avatar: operation.profile.avatar,
      role: operation.role,
      status: "active",
    });
  }
  return result;
}

function attachListeners(uid: string) {
  traceFirebaseActivity("attach Firestore listener set", { uid });
  const unsubscribers: (() => void)[] = [];
  const childUnsubscribers = new Map<string, (() => void)[]>();
  const rsvpUnsubscribers = new Map<string, () => void>();
  const clubOwnerIds = new Map<string, string>();
  const goingEventIds = new Set<string>();
  const readyRsvpEventIds = new Set<string>();
  const localClubById = () => new Map(getClubsSnapshot().map((club) => [club.id, club]));

  unsubscribers.push(onSnapshot(doc(firestore, "users", uid), { includeMetadataChanges: true }, (snapshot) => {
    traceFirebaseActivity("profile snapshot", { uid, exists: snapshot.exists() });
    if (!snapshot.exists()) return;
    const data = snapshot.data();
    const cached = getProfileSnapshot();
    replaceProfileFromRemote({
      ...cached,
      ...data,
      id: uid,
      interests: Array.isArray(data.interests) ? data.interests : cached.interests,
      avatar: imageSource(data.avatarUrl, cached.avatar),
    } as UserProfile);
  }, (error) => handleListenerError(uid, "Profile", error)));

  unsubscribers.push(onSnapshot(collection(firestore, "clubs"), { includeMetadataChanges: true }, (snapshot) => {
    traceFirebaseActivity("clubs snapshot", { uid, count: snapshot.size });
    const current = localClubById();
    const remoteClubs = snapshot.docs.map((item) => {
      const data = item.data();
      const local = current.get(item.id);
      const ownerId = typeof data.organizerId === "string"
        ? data.organizerId
        : typeof data.createdBy === "string" ? data.createdBy : null;
      if (ownerId) clubOwnerIds.set(item.id, ownerId);
      return {
        ...(local ?? {} as Club),
        ...data,
        id: item.id,
        image: imageSource(data.imageUrl, local?.image ?? null),
        banner: imageSource(data.bannerUrl, local?.banner ?? null),
        membersList: local?.membersList ?? [],
        announcements: local?.announcements ?? [],
        isJoined: ownerId === uid,
        isOrganizer: ownerId === uid,
      } as Club;
    });
    const pendingOperations = getPendingRemoteOperations(uid);
    const clubsById = new Map(remoteClubs.map((club) => [club.id, club]));
    pendingOperations.forEach((operation) => {
      if (operation.type === "club") {
        const remote = clubsById.get(operation.club.id);
        clubsById.set(operation.club.id, {
          ...remote,
          ...operation.club,
          membersList: remote?.membersList?.length ? remote.membersList : operation.club.membersList,
        });
      } else if (operation.type === "membership") {
        const club = clubsById.get(operation.clubId);
        if (!club) return;
        const membersList = applyPendingMemberships(club.membersList ?? [], operation.clubId, uid);
        clubsById.set(operation.clubId, {
          ...club,
          membersList,
          isJoined: operation.joined || club.isOrganizer,
          isOrganizer: club.isOrganizer || operation.role === "organizer",
        });
      } else if (operation.type === "clubImage" || operation.type === "clubBanner") {
        const club = clubsById.get(operation.clubId);
        if (!club) return;
        clubsById.set(operation.clubId, operation.type === "clubImage"
          ? { ...club, image: operation.image }
          : { ...club, banner: operation.banner });
      }
    });
    const remoteClubIds = new Set(clubsById.keys());
    const guestBrowse = firebaseAuth.currentUser?.uid === uid && firebaseAuth.currentUser.isAnonymous;
    const clubsForStore = [...clubsById.values()];
    if (snapshot.metadata.fromCache) {
      const knownIds = new Set(clubsForStore.map((club) => club.id));
      getClubsSnapshot().forEach((club) => {
        if (!knownIds.has(club.id)) clubsForStore.push(club);
      });
    }
    if (guestBrowse) {
      clubsForStore.push(...getClubsSnapshot().filter((club) => !remoteClubIds.has(club.id)).map((club) => ({ ...club, isJoined: false, isOrganizer: false })));
    }
    replaceClubsFromRemote(clubsForStore);

    const activeIds = new Set(snapshot.docs.map((item) => item.id));
    childUnsubscribers.forEach((unsubs, clubId) => {
      if (!activeIds.has(clubId)) {
        unsubs.forEach((unsubscribe) => unsubscribe());
        childUnsubscribers.delete(clubId);
        clubOwnerIds.delete(clubId);
      }
    });
    snapshot.docs.forEach((clubDoc) => {
      if (childUnsubscribers.has(clubDoc.id)) return;
      const unsubs: (() => void)[] = [];
      traceFirebaseActivity("attach club subcollection listeners", { clubId: clubDoc.id, count: 2 });
      unsubs.push(onSnapshot(collection(firestore, "clubs", clubDoc.id, "members"), { includeMetadataChanges: true }, (membersSnapshot) => {
        traceFirebaseActivity("club members snapshot", { clubId: clubDoc.id, count: membersSnapshot.size });
        const remoteMembers = membersSnapshot.docs.map((memberDoc) => {
          const data = memberDoc.data();
          return {
            membershipId: memberDoc.id,
            clubId: clubDoc.id,
            userId: String(data.userId ?? memberDoc.id),
            displayName: String(data.displayName ?? "Club member"),
            bio: typeof data.bio === "string" ? data.bio : "",
            avatar: imageSource(data.avatarUrl, data.avatar ?? null),
            role: data.role === "organizer" || data.role === "officer" ? data.role : "member",
            status: data.status === "pending" || data.status === "left" ? data.status : "active",
          } as ClubMemberRecord;
        });
        if (membersSnapshot.metadata.fromCache) {
          const currentClub = getClubsSnapshot().find((club) => club.id === clubDoc.id);
          const merged = new Map(remoteMembers.map((member) => [member.userId, member]));
          currentClub?.membersList.forEach((member) => {
            if (!merged.has(member.userId)) merged.set(member.userId, member);
          });
          remoteMembers.splice(0, remoteMembers.length, ...merged.values());
        }
        const membersList = applyPendingMemberships(remoteMembers, clubDoc.id, uid);
        const ownerId = clubOwnerIds.get(clubDoc.id);
        const currentMember = membersList.find((member) => member.userId === uid && member.status === "active");
        const profile = getProfileSnapshot();
        if (ownerId === uid) {
          const ownerRecord: ClubMemberRecord = {
            membershipId: uid,
            clubId: clubDoc.id,
            userId: uid,
            displayName: profile.id === uid && profile.displayName ? profile.displayName : currentMember?.displayName || firebaseAuth.currentUser?.displayName || "Club organizer",
            bio: profile.id === uid ? profile.bio : currentMember?.bio ?? "",
            avatar: profile.id === uid ? profile.avatar : currentMember?.avatar ?? (firebaseAuth.currentUser?.photoURL ? { uri: firebaseAuth.currentUser.photoURL } : null),
            role: "organizer",
            status: "active",
          };
          const ownerIndex = membersList.findIndex((member) => member.userId === uid);
          if (ownerIndex >= 0) membersList[ownerIndex] = { ...membersList[ownerIndex], ...ownerRecord };
          else membersList.push(ownerRecord);
        }
        if (!getClubsSnapshot().some((club) => club.id === clubDoc.id)) return;
        replaceClubsFromRemote(getClubsSnapshot().map((club) => club.id === clubDoc.id
          ? { ...club, membersList, isJoined: Boolean(currentMember) || ownerId === uid, isOrganizer: ownerId === uid || currentMember?.role === "organizer" }
          : club));
      }, (error) => handleListenerError(uid, `Members for ${clubDoc.id}`, error)));
      unsubs.push(onSnapshot(collection(firestore, "clubs", clubDoc.id, "announcements"), { includeMetadataChanges: true }, (announcementsSnapshot) => {
        traceFirebaseActivity("club announcements snapshot", { clubId: clubDoc.id, count: announcementsSnapshot.size });
        const announcementsById = new Map(announcementsSnapshot.docs.map((announcementDoc) => [announcementDoc.id, {
          id: announcementDoc.id,
          text: String(announcementDoc.data().text ?? ""),
          timestamp: String(announcementDoc.data().timestamp ?? ""),
        } satisfies ClubAnnouncement]));
        getPendingRemoteOperations(uid).forEach((operation) => {
          if (operation.type === "announcement" && operation.clubId === clubDoc.id) announcementsById.set(operation.announcement.id, operation.announcement);
        });
        if (announcementsSnapshot.metadata.fromCache) {
          const currentAnnouncements = getClubsSnapshot().find((club) => club.id === clubDoc.id)?.announcements ?? [];
          currentAnnouncements.forEach((announcement) => {
            if (!announcementsById.has(announcement.id)) announcementsById.set(announcement.id, announcement);
          });
        }
        const announcements = [...announcementsById.values()];
        if (!getClubsSnapshot().some((club) => club.id === clubDoc.id)) return;
        replaceClubsFromRemote(getClubsSnapshot().map((club) => club.id === clubDoc.id ? { ...club, announcements } : club));
      }, (error) => handleListenerError(uid, `Announcements for ${clubDoc.id}`, error)));
      childUnsubscribers.set(clubDoc.id, unsubs);
    });
  }, (error) => handleListenerError(uid, "Clubs", error)));

  unsubscribers.push(onSnapshot(collection(firestore, "events"), { includeMetadataChanges: true }, (snapshot) => {
    traceFirebaseActivity("events snapshot", { uid, count: snapshot.size });
    const local = new Map(getEventsSnapshot().map((event) => [event.id, event]));
    const remoteEvents = snapshot.docs.map((item) => {
      const data = item.data();
      const old = local.get(item.id);
      return {
        ...(old ?? {} as CampusEvent),
        ...data,
        id: item.id,
        coverImage: imageSource(data.coverImageUrl, old?.coverImage ?? null),
        startsAt: normalizeStartsAt(data.startsAt, old?.startsAt, data.dateLabel, data.timeLabel),
      } as CampusEvent;
    });
    const eventsById = new Map(remoteEvents.map((event) => [event.id, event]));
    getPendingRemoteOperations(uid).forEach((operation) => {
      if (operation.type === "event") eventsById.set(operation.event.id, operation.event);
    });
    const events = [...eventsById.values()];
    if (snapshot.metadata.fromCache) {
      const knownIds = new Set(events.map((event) => event.id));
      getEventsSnapshot().forEach((event) => {
        if (!knownIds.has(event.id)) events.push(event);
      });
    }
    const guestBrowse = firebaseAuth.currentUser?.uid === uid && firebaseAuth.currentUser.isAnonymous;
    const remoteEventIds = new Set(events.map((event) => event.id));
    const eventsForStore = guestBrowse ? [...events, ...getEventsSnapshot().filter((event) => !remoteEventIds.has(event.id))] : events;
    replaceEventsFromRemote(eventsForStore);
    events.forEach((event) => setRemoteEventSpots(event.id, event.spotsRemaining));
    const activeEventIds = new Set(events.map((event) => event.id));
    rsvpUnsubscribers.forEach((unsubscribe, eventId) => {
      if (!activeEventIds.has(eventId)) {
        unsubscribe();
        rsvpUnsubscribers.delete(eventId);
        goingEventIds.delete(eventId);
        readyRsvpEventIds.delete(eventId);
      }
    });
    if (!activeEventIds.size) {
      const pendingGoing = getPendingRemoteOperations(uid)
        .filter((operation): operation is Extract<RemoteOperation, { type: "rsvp" }> => operation.type === "rsvp" && operation.going)
        .map((operation) => operation.eventId);
      replaceRsvpsFromRemote(pendingGoing);
    }
    events.forEach((event) => {
      if (rsvpUnsubscribers.has(event.id)) return;
      const rsvpRef = doc(firestore, "events", event.id, "rsvps", uid);
      traceFirebaseActivity("attach RSVP listener", { eventId: event.id, uid });
      rsvpUnsubscribers.set(event.id, onSnapshot(rsvpRef, { includeMetadataChanges: true }, (rsvpSnapshot) => {
        traceFirebaseActivity("RSVP snapshot", { eventId: event.id, exists: rsvpSnapshot.exists() });
        if (rsvpSnapshot.metadata.fromCache) return;
        if (rsvpSnapshot.exists() && rsvpSnapshot.data().going === true) goingEventIds.add(event.id);
        else goingEventIds.delete(event.id);
        readyRsvpEventIds.add(event.id);
        if ([...activeEventIds].every((eventId) => readyRsvpEventIds.has(eventId))) {
          const going = new Set(goingEventIds);
          getPendingRemoteOperations(uid).forEach((operation) => {
            if (operation.type !== "rsvp") return;
            if (operation.going) going.add(operation.eventId);
            else going.delete(operation.eventId);
          });
          replaceRsvpsFromRemote([...going]);
        }
      }, (error) => handleListenerError(uid, `RSVP ${event.id}`, error)));
    });
  }, (error) => handleListenerError(uid, "Events", error)));

  return () => {
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    childUnsubscribers.forEach((unsubs) => unsubs.forEach((unsubscribe) => unsubscribe()));
    rsvpUnsubscribers.forEach((unsubscribe) => unsubscribe());
    traceFirebaseActivity("Firestore listener set cleaned up", { uid, clubSubcollections: childUnsubscribers.size, rsvpListeners: rsvpUnsubscribers.size });
    childUnsubscribers.clear();
  };
}

async function connect(user: User) {
  if (disposed || unsubscribeAll || connectingUid === user.uid) {
    traceFirebaseActivity("connect skipped", { uid: user.uid, disposed, listenersAlreadyAttached: Boolean(unsubscribeAll), alreadyConnecting: connectingUid === user.uid });
    return;
  }
  const currentAttempt = ++connectionAttempt;
  connectingUid = user.uid;
  traceFirebaseActivity("connect attempt", { uid: user.uid, anonymous: user.isAnonymous, attempt: currentAttempt });
  try {
    await Promise.all([clubsHydrated, eventsHydrated, profileHydrated, rsvpsHydrated]);
    if (disposed || currentAttempt !== connectionAttempt || firebaseAuth.currentUser?.uid !== user.uid) return;
    replaceClubsFromRemote(getClubsSnapshot().map((club) => {
      const member = club.membersList.find((entry) => entry.userId === user.uid && entry.status === "active");
      const persistedOwnerId = (club as Club & { organizerId?: string; createdBy?: string }).organizerId
        ?? (club as Club & { createdBy?: string }).createdBy;
      const isOrganizer = persistedOwnerId === user.uid || member?.role === "organizer";
      return { ...club, isOrganizer, isJoined: isOrganizer || Boolean(member) };
    }));
    const accountUser = user.isAnonymous ? null : user;
    await Promise.all([hydrateProfileForUser(accountUser), hydrateRsvpsForUser(accountUser?.uid ?? null)]);
    if (disposed || currentAttempt !== connectionAttempt || firebaseAuth.currentUser?.uid !== user.uid) return;
    if (!user.isAnonymous) await hydratePendingRemoteOperations(user.uid);
    if (disposed || currentAttempt !== connectionAttempt || firebaseAuth.currentUser?.uid !== user.uid) return;
    try {
      await user.getIdToken();
    } catch (error) {
      report("Could not prefetch the Firebase ID token before attaching listeners; permission-denied listeners will retry after refresh.", error);
    }
    if (disposed || currentAttempt !== connectionAttempt || firebaseAuth.currentUser?.uid !== user.uid) return;
    unsubscribeAll = attachListeners(user.uid);
    void flushPendingRemoteOperations();
    flushTimer = setInterval(() => {
      traceFirebaseActivity("periodic outbox flush timer fired", { uid: user.uid });
      void flushPendingRemoteOperations();
    }, 20_000);
  } catch (error) {
    traceFirebaseActivity("connect attempt failed; no automatic retry", { uid: user.uid, attempt: currentAttempt, error: String(error) });
    report("Could not attach Firebase listeners. Local cache remains available; use refreshFirebaseSync() after resolving the error.", error);
  } finally {
    if (connectionAttempt === currentAttempt && connectingUid === user.uid) connectingUid = null;
  }
}

export function startFirebaseSync() {
  disposed = false;
  if (unsubscribeAuth) {
    traceFirebaseActivity("startFirebaseSync ignored; auth observer already active");
    return stopFirebaseSync;
  }
  const generation = ++syncGeneration;
  hasObservedAuthState = false;
  traceFirebaseActivity("startFirebaseSync subscribed");
  unsubscribeAuth = onAuthStateChanged(firebaseAuth, (user) => {
    if (disposed || generation !== syncGeneration) return;
    const nextUid = user?.uid ?? null;
    traceFirebaseActivity("sync auth observer callback", { uid: user?.uid ?? null, anonymous: user?.isAnonymous ?? null });
    const identityChanged = previousAuthUid !== nextUid;
    traceFirebaseActivity("auth identity transition", { previousUid: previousAuthUid, nextUid, changed: identityChanged });
    if (hasObservedAuthState && !identityChanged) {
      traceFirebaseActivity("duplicate auth callback ignored", { uid: nextUid });
      if (user && !unsubscribeAll && connectingUid !== user.uid) void connect(user);
      return;
    }
    hasObservedAuthState = true;
    previousAuthUid = nextUid;
    permissionRefreshUid = null;
    connectionAttempt += 1;
    connectingUid = null;
    unsubscribeAll?.();
    unsubscribeAll = null;
    if (flushTimer) clearInterval(flushTimer);
    flushTimer = null;
    if (user) {
      replaceClubsFromRemote(getClubsSnapshot().map((club) => ({ ...club, isJoined: false, isOrganizer: false })));
      void connect(user);
    }
    else void getOrCreateFirebaseUser().catch((error) => {
      report("Could not start a guest browsing session yet.", error);
      traceFirebaseActivity("anonymous auth creation failed; automatic retry suppressed", { error: String(error) });
    });
  });
  return stopFirebaseSync;
}

export function stopFirebaseSync() {
  traceFirebaseActivity("stopFirebaseSync called", { hadAuthObserver: Boolean(unsubscribeAuth), hadStoreListeners: Boolean(unsubscribeAll) });
  disposed = true;
  syncGeneration += 1;
  connectionAttempt += 1;
  connectingUid = null;
  if (flushTimer) clearInterval(flushTimer);
  flushTimer = null;
  unsubscribeAll?.();
  unsubscribeAll = null;
  unsubscribeAuth?.();
  unsubscribeAuth = null;
}

export async function refreshFirebaseSync() {
  traceFirebaseActivity("refreshFirebaseSync called", { uid: firebaseAuth.currentUser?.uid ?? null });
  permissionRefreshUid = null;
  connectionAttempt += 1;
  unsubscribeAll?.();
  unsubscribeAll = null;
  connectingUid = null;
  if (flushTimer) clearInterval(flushTimer);
  flushTimer = null;
  if (firebaseAuth.currentUser) await connect(firebaseAuth.currentUser);
  else await connect(await getOrCreateFirebaseUser());
}
