import { useSyncExternalStore } from "react";
import type { Club, ClubAnnouncement, ClubImageSource, ClubMemberRecord } from "@/data/clubs";
import { readStoredValue, storageKeys, writeStoredValue } from "@/hooks/persistentStorage";
import { enqueueRemoteOperation } from "@/firebase/remote";
import { hasAuthenticatedAccount } from "@/hooks/useAuth";
import { traceFirebaseActivity } from "@/firebase/diagnostics";
import { storeValuesEqual } from "@/hooks/storeEquality";

export type ClubMemberIdentity = {
  id: string;
  displayName: string;
  bio?: string;
  avatar: ClubImageSource | null;
};

type NewClub = Omit<Club, "id" | "membersList" | "isOrganizer" | "isJoined">;

function makeMember(clubId: string, profile: ClubMemberIdentity, role: ClubMemberRecord["role"]): ClubMemberRecord {
  return { membershipId: `membership-${clubId}-${profile.id}`, clubId, userId: profile.id, displayName: profile.displayName, bio: profile.bio, avatar: profile.avatar, role, status: "active" };
}

function normalizeClub(club: Club): Club {
  const membersList = (Array.isArray(club.membersList) ? club.membersList : []).filter((member) => member.status === "active");
  const normalized = { ...club, membersList } as Club & { members?: number; icon?: unknown };
  delete normalized.members;
  delete normalized.icon;
  return normalized;
}

let clubList: Club[] = [];
let revision = 0;
let clubHydrated = false;
let pendingProfile: ClubMemberIdentity | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  revision += 1;
  traceFirebaseActivity("clubs store notification", { subscribers: listeners.size, count: clubList.length, revision });
  listeners.forEach((listener) => listener());
}

function persistClubs() {
  writeStoredValue(storageKeys.clubs, clubList);
}

export const clubsHydrated = readStoredValue<Club[]>(storageKeys.clubs).then((stored) => {
  if (revision === 0 && Array.isArray(stored)) {
    clubList = stored.map(normalizeClub);
    emit();
  }
  clubHydrated = true;
  if (pendingProfile) syncClubMemberProfile(pendingProfile);
});

export function getClubsSnapshot() {
  return clubList;
}

export function replaceClubsFromRemote(clubs: Club[]) {
  const replacement = clubs.map(normalizeClub);
  if (storeValuesEqual(clubList, replacement)) return false;
  clubList = replacement;
  emit();
  persistClubs();
  return true;
}

export function addClub(input: NewClub, creator: ClubMemberIdentity) {
  if (!hasAuthenticatedAccount()) return null;
  const timestamp = Date.now();
  let id = `club-${timestamp}`;
  let duplicate = 1;
  while (clubList.some((club) => club.id === id)) id = `club-${timestamp}-${duplicate++}`;
  const club: Club = { ...input, id, membersList: [makeMember(id, creator, "organizer")], isOrganizer: true, isJoined: true };
  clubList = [...clubList, club];
  emit();
  persistClubs();
  enqueueRemoteOperation({ type: "club", club });
  return club;
}

export function updateClubImage(clubId: string, image: ClubImageSource) {
  if (!hasAuthenticatedAccount() || !clubList.some((club) => club.id === clubId && club.isOrganizer)) return;
  clubList = clubList.map((club) => club.id === clubId ? { ...club, image } : club);
  emit();
  persistClubs();
  enqueueRemoteOperation({ type: "clubImage", clubId, image });
}

export function addClubAnnouncement(clubId: string, text: string) {
  if (!hasAuthenticatedAccount()) return null;
  const message = text.trim();
  const target = clubList.find((club) => club.id === clubId);
  if (!message || target?.isOrganizer !== true) return null;
  const announcement: ClubAnnouncement = {
    id: `announcement-${clubId}-${Date.now()}`,
    text: message,
    timestamp: new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  };
  clubList = clubList.map((club) => club.id === clubId ? { ...club, announcements: [...(club.announcements ?? []), announcement] } : club);
  emit();
  persistClubs();
  enqueueRemoteOperation({ type: "announcement", clubId, announcement });
  return announcement;
}

export function toggleClubJoin(clubId: string, profile: ClubMemberIdentity) {
  if (!hasAuthenticatedAccount()) return;
  const target = clubList.find((club) => club.id === clubId);
  if (!target || target.isOrganizer) return;
  clubList = clubList.map((club) => {
    if (club.id !== clubId) return club;
    const isJoined = !club.isJoined;
    const others = club.membersList.filter((member) => member.userId !== profile.id);
    return { ...club, isJoined, membersList: isJoined ? [...others, makeMember(club.id, profile, "member")] : others };
  });
  emit();
  persistClubs();
  const changed = clubList.find((club) => club.id === clubId);
  if (changed) enqueueRemoteOperation({ type: "membership", clubId, joined: changed.isJoined, role: "member", profile });
}

export function syncClubMemberProfile(profile: ClubMemberIdentity, syncRemote = true) {
  if (syncRemote && !hasAuthenticatedAccount()) return;
  pendingProfile = profile;
  if (!clubHydrated) return;
  let changed = false;
  clubList = clubList.map((club) => {
    const oldMembers = club.membersList;
    const others = oldMembers.filter((member) => member.userId !== profile.id);
    const isMember = club.isJoined || club.isOrganizer;
    const membersList = isMember ? [...others, makeMember(club.id, profile, club.isOrganizer ? "organizer" : "member")] : others;
    if (membersList.length !== oldMembers.length || membersList.some((member, index) => member.membershipId !== oldMembers[index]?.membershipId || member.displayName !== oldMembers[index]?.displayName || member.bio !== oldMembers[index]?.bio || member.avatar !== oldMembers[index]?.avatar || member.role !== oldMembers[index]?.role)) changed = true;
    return { ...club, membersList };
  });
  if (!changed) return;
  emit();
  persistClubs();
  if (syncRemote) clubList.filter((club) => club.isJoined || club.isOrganizer).forEach((club) => enqueueRemoteOperation({ type: "membership", clubId: club.id, joined: true, role: club.isOrganizer ? "organizer" : "member", profile }));
}

export function useClubs() {
  const value = useSyncExternalStore(subscribe, () => clubList, () => []);
  return { clubs: value, addClub, updateClubImage, addAnnouncement: addClubAnnouncement, toggleJoin: toggleClubJoin };
}
