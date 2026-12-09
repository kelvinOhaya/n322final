import AsyncStorage from "@react-native-async-storage/async-storage";
import { deleteDoc, doc, runTransaction, setDoc, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import type { Club, ClubAnnouncement, ClubImageSource, ClubMemberRecord } from "@/data/clubs";
import type { CampusEvent } from "@/data/events";
import type { UserProfile } from "@/hooks/useProfile";
import { firebaseAuth, firebaseStorage, firestore } from "@/firebase/firebase";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

const outboxKeyForUser = (uid: string) => `honors-contract-firebase-outbox:v2:${uid}`;

export type RemoteOperation =
  | { type: "profile"; profile: UserProfile }
  | { type: "club"; club: Club }
  | { type: "membership"; clubId: string; joined: boolean; role: ClubMemberRecord["role"]; profile: Pick<UserProfile, "id" | "displayName" | "avatar"> & { bio?: string } }
  | { type: "clubImage"; clubId: string; image: ClubImageSource }
  | { type: "clubBanner"; clubId: string; banner: ClubImageSource }
  | { type: "announcement"; clubId: string; announcement: ClubAnnouncement }
  | { type: "event"; event: CampusEvent }
  | { type: "rsvp"; eventId: string; going: boolean };

let writeQueue: Promise<void> = Promise.resolve();
let flushing = false;
const pendingOperationsByUser = new Map<string, Map<string, RemoteOperation>>();

function warn(message: string, error?: unknown) {
  if (__DEV__) console.warn(`[Firebase] ${message}`, error);
}

function operationKey(operation: RemoteOperation) {
  switch (operation.type) {
    case "profile": return "profile";
    case "club": return `club:${operation.club.id}`;
    case "membership": return `membership:${operation.clubId}`;
    case "clubImage": return `clubImage:${operation.clubId}`;
    case "clubBanner": return `clubBanner:${operation.clubId}`;
    case "announcement": return `announcement:${operation.announcement.id}`;
    case "event": return `event:${operation.event.id}`;
    case "rsvp": return `rsvp:${operation.eventId}`;
  }
}

async function readOutbox(key: string): Promise<RemoteOperation[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as RemoteOperation[] : [];
  } catch {
    return [];
  }
}

function pendingForUser(uid: string) {
  let operations = pendingOperationsByUser.get(uid);
  if (!operations) {
    operations = new Map();
    pendingOperationsByUser.set(uid, operations);
  }
  return operations;
}

export async function hydratePendingRemoteOperations(uid: string) {
  const storedOperations = await readOutbox(outboxKeyForUser(uid));
  const pending = pendingForUser(uid);
  const merged = new Map(storedOperations.map((operation) => [operationKey(operation), operation]));
  pending.forEach((operation, key) => merged.set(key, operation));
  pending.clear();
  merged.forEach((operation, key) => pending.set(key, operation));
  return [...pending.values()];
}

export function getPendingRemoteOperations(uid: string) {
  return [...(pendingOperationsByUser.get(uid)?.values() ?? [])];
}

function persistOutbox(key: string, operations: RemoteOperation[]) {
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    if (operations.length) await AsyncStorage.setItem(key, JSON.stringify(operations));
    else await AsyncStorage.removeItem(key);
  }).catch((error) => warn("Could not persist pending remote changes; local app data is still saved.", error));
  return writeQueue;
}

export function enqueueRemoteOperation(operation: RemoteOperation) {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid || firebaseAuth.currentUser?.isAnonymous) {
    traceFirebaseActivity("remote operation skipped", { type: operation.type, uid: uid ?? null, anonymous: firebaseAuth.currentUser?.isAnonymous ?? null });
    return;
  }
  traceFirebaseActivity("remote operation queued", { type: operation.type, uid });
  pendingForUser(uid).set(operationKey(operation), operation);
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    const storageKey = outboxKeyForUser(uid);
    const operations = await readOutbox(storageKey);
    const actionKey = operationKey(operation);
    const existingIndex = operations.findIndex((entry) => operationKey(entry) === actionKey);
    if (existingIndex >= 0) operations[existingIndex] = operation;
    else operations.push(operation);
    await AsyncStorage.setItem(storageKey, JSON.stringify(operations));
  }).catch((error) => warn("Could not queue a remote change; the local change remains available.", error));
  void writeQueue.then(() => flushPendingRemoteOperations());
}

async function uploadImage(image: ClubImageSource | null, storagePath: string): Promise<string | undefined> {
  if (!image) return undefined;
  if (typeof image === "number") return undefined;
  if (/^https?:\/\//i.test(image.uri)) return image.uri;
  const response = await fetch(image.uri);
  if (!response.ok) throw new Error(`Could not read selected image (${response.status}).`);
  const blob = await response.blob();
  const imageRef = ref(firebaseStorage, storagePath);
  await uploadBytes(imageRef, blob, { contentType: blob.type || "image/jpeg" });
  return getDownloadURL(imageRef);
}

export const uploadImageForStorage = uploadImage;

async function writeProfile(profile: UserProfile) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const avatarUrl = await uploadImage(profile.avatar, `users/${user.uid}/avatar.jpg`);
  const { avatar: _avatar, ...fields } = profile;
  await setDoc(doc(firestore, "users", user.uid), {
    ...fields,
    avatarUrl: avatarUrl ?? null,
    updatedAt: Date.now(),
  }, { merge: true });
}

async function writeClub(club: Club) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const { membersList, announcements: _announcements, isJoined: _isJoined, isOrganizer: _isOrganizer, image: _image, banner: _banner, ...fields } = club;
  await setDoc(doc(firestore, "clubs", club.id), {
    ...fields,
    createdBy: user.uid,
    organizerId: user.uid,
    updatedAt: Date.now(),
  }, { merge: true });
  const ownerRecord: ClubMemberRecord = membersList.find((member) => member.userId === user.uid) ?? {
    membershipId: user.uid,
    clubId: club.id,
    userId: user.uid,
    displayName: "Club organizer",
    avatar: null,
    role: "organizer",
    status: "active",
  };
  const memberships = [
    ...membersList.filter((member) => member.userId !== user.uid),
    { ...ownerRecord, membershipId: user.uid, role: "organizer" as const, status: "active" as const },
  ];
  await Promise.all(memberships.map(async (member) => {
    const isCurrentUser = member.userId === user.uid;
    const memberId = isCurrentUser ? user.uid : member.membershipId;
    const { avatar: _avatar, ...memberFields } = member;
    await setDoc(doc(firestore, "clubs", club.id, "members", memberId), {
      ...memberFields,
      membershipId: memberId,
      userId: isCurrentUser ? user.uid : member.userId,
      ...(isCurrentUser && club.isOrganizer ? { role: "organizer" } : {}),
      ...(isCurrentUser && !club.isOrganizer ? { role: "member" } : {}),
    }, { merge: true });
  }));
  const [imageUrl, bannerUrl] = await Promise.all([
    uploadImage(club.image, `clubs/${club.id}/profile.jpg`),
    uploadImage(club.banner, `clubs/${club.id}/cover.jpg`),
  ]);
  const media: Record<string, string> = {};
  media.imageUrl = imageUrl ?? "";
  media.bannerUrl = bannerUrl ?? "";
  await updateDoc(doc(firestore, "clubs", club.id), { ...media, updatedAt: Date.now() });
}

async function writeMembership(operation: Extract<RemoteOperation, { type: "membership" }>) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const memberRef = doc(firestore, "clubs", operation.clubId, "members", user.uid);
  if (!operation.joined) {
    await deleteDoc(memberRef);
    return;
  }
  const avatarUrl = await uploadImage(operation.profile.avatar, `users/${user.uid}/avatar.jpg`);
  await setDoc(memberRef, {
    membershipId: user.uid,
    clubId: operation.clubId,
    userId: user.uid,
    displayName: operation.profile.displayName,
    bio: operation.profile.bio,
    ...(avatarUrl ? { avatarUrl } : {}),
    role: operation.role,
    status: "active",
    updatedAt: Date.now(),
  }, { merge: true });
}

async function writeClubImage(operation: Extract<RemoteOperation, { type: "clubImage" }>) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const imageUrl = await uploadImage(operation.image, `clubs/${operation.clubId}/profile.jpg`);
  if (imageUrl) await updateDoc(doc(firestore, "clubs", operation.clubId), { imageUrl, updatedAt: Date.now() });
}

async function writeClubBanner(operation: Extract<RemoteOperation, { type: "clubBanner" }>) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const bannerUrl = await uploadImage(operation.banner, `clubs/${operation.clubId}/cover.jpg`);
  if (bannerUrl) await updateDoc(doc(firestore, "clubs", operation.clubId), { bannerUrl, updatedAt: Date.now() });
}

async function writeAnnouncement(operation: Extract<RemoteOperation, { type: "announcement" }>) {
  await setDoc(doc(firestore, "clubs", operation.clubId, "announcements", operation.announcement.id), operation.announcement);
}

async function writeEvent(event: CampusEvent) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const { coverImage: _coverImage, ...fields } = event;
  await setDoc(doc(firestore, "events", event.id), {
    ...fields,
    createdBy: user.uid,
    updatedAt: Date.now(),
  }, { merge: true });
  const coverImageUrl = await uploadImage(event.coverImage, `events/${event.id}/cover.jpg`);
  if (coverImageUrl) await updateDoc(doc(firestore, "events", event.id), { coverImageUrl, updatedAt: Date.now() });
}

async function writeRsvp(eventId: string, going: boolean) {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Firebase Auth is not ready yet.");
  const eventRef = doc(firestore, "events", eventId);
  const rsvpRef = doc(firestore, "events", eventId, "rsvps", user.uid);
  await runTransaction(firestore, async (transaction) => {
    const [eventSnapshot, rsvpSnapshot] = await Promise.all([transaction.get(eventRef), transaction.get(rsvpRef)]);
    if (!eventSnapshot.exists()) throw new Error("Event is not available in Firebase yet.");
    const currentGoing = rsvpSnapshot.exists() && rsvpSnapshot.data().going === true;
    if (currentGoing === going) return;
    const event = eventSnapshot.data();
    const spots = typeof event.spotsRemaining === "number" ? event.spotsRemaining : null;
    if (going && spots === 0) return;
    if (going) {
      transaction.set(rsvpRef, { userId: user.uid, going: true, updatedAt: Date.now() });
    } else {
      transaction.delete(rsvpRef);
    }
    if (spots !== null) transaction.update(eventRef, { spotsRemaining: spots + (going ? -1 : 1), updatedAt: Date.now() });
  });
}

async function applyOperation(operation: RemoteOperation) {
  switch (operation.type) {
    case "profile": return writeProfile(operation.profile);
    case "club": return writeClub(operation.club);
    case "membership": return writeMembership(operation);
    case "clubImage": return writeClubImage(operation);
    case "clubBanner": return writeClubBanner(operation);
    case "announcement": return writeAnnouncement(operation);
    case "event": return writeEvent(operation.event);
    case "rsvp": return writeRsvp(operation.eventId, operation.going);
  }
}

export async function flushPendingRemoteOperations() {
  if (flushing || !firebaseAuth.currentUser || firebaseAuth.currentUser.isAnonymous) return;
  const uid = firebaseAuth.currentUser.uid;
  const key = outboxKeyForUser(uid);
  flushing = true;
  try {
    await writeQueue.catch(() => undefined);
    const operations = await readOutbox(key);
    traceFirebaseActivity("outbox flush started", { uid, pendingOperations: operations.length });
    const initialOperations = [...operations];
    const failedOperations: RemoteOperation[] = [];
    for (const current of operations) {
      if (firebaseAuth.currentUser?.uid !== uid || firebaseAuth.currentUser.isAnonymous) {
        failedOperations.push(current);
        continue;
      }
      try {
        await applyOperation(current);
      } catch (error) {
        warn(`Remote ${current.type} write is pending; local state remains available.`, error);
        failedOperations.push(current);
      }
    }
    await writeQueue.catch(() => undefined);
    const latestOperations = await readOutbox(key);
    const newlyQueued = latestOperations.filter((latest) => !initialOperations.some((initial) =>
      operationKey(initial) === operationKey(latest) && JSON.stringify(initial) === JSON.stringify(latest)));
    const merged = failedOperations.filter((failed) => !newlyQueued.some((latest) => operationKey(latest) === operationKey(failed)));
    const pending = pendingForUser(uid);
    const concurrentOperations = [...pending.values()].filter((operation) => !initialOperations.some((initial) =>
      operationKey(initial) === operationKey(operation) && JSON.stringify(initial) === JSON.stringify(operation)));
    const pendingByKey = new Map([...merged, ...newlyQueued].map((operation) => [operationKey(operation), operation]));
    concurrentOperations.forEach((operation) => pendingByKey.set(operationKey(operation), operation));
    const pendingAfterFlush = [...pendingByKey.values()];
    pending.clear();
    pendingAfterFlush.forEach((operation) => pending.set(operationKey(operation), operation));
    await persistOutbox(key, pendingAfterFlush);
    traceFirebaseActivity("outbox flush finished", { uid, failedOperations: failedOperations.length, pendingAfterFlush: merged.length + newlyQueued.length });
  } finally {
    flushing = false;
  }
}

export async function clearPendingRemoteOperations() {
  try {
    await writeQueue.catch(() => undefined);
    const uid = firebaseAuth.currentUser?.uid;
    if (uid) await AsyncStorage.removeItem(outboxKeyForUser(uid));
  } catch (error) {
    warn("Could not clear pending remote changes.", error);
  }
}
