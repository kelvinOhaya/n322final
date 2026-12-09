import { useSyncExternalStore } from "react";
import type { User } from "firebase/auth";
import type { ClubImageSource } from "@/data/clubs";
import { syncClubMemberProfile } from "@/hooks/useClubs";
import { readStoredValue, storageKeys, writeStoredValue } from "@/hooks/persistentStorage";
import { enqueueRemoteOperation } from "@/firebase/remote";
import { hasAuthenticatedAccount, useAuth } from "@/hooks/useAuth";
import { traceFirebaseActivity } from "@/firebase/diagnostics";
import { storeValuesEqual } from "@/hooks/storeEquality";

export type UserProfile = {
  id: string;
  displayName: string;
  username: string;
  email: string;
  bio: string;
  interests: string[];
  avatar: ClubImageSource | null;
};

const emptyProfile: UserProfile = { id: "", displayName: "", username: "", email: "", bio: "", interests: [], avatar: null };
let profile: UserProfile = { ...emptyProfile };
let hydrationToken = 0;
let profileHydration: Promise<void> = Promise.resolve();
let profileHydrationKey: string | null | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  traceFirebaseActivity("profile store notification", { subscribers: listeners.size, uid: profile.id || null });
  listeners.forEach((listener) => listener());
}

function persistProfile() {
  if (profile.id) writeStoredValue(storageKeys.profile(profile.id), profile);
}

export const profileHydrated = Promise.resolve();

export function hydrateProfileForUser(user: Pick<User, "uid" | "email" | "displayName" | "photoURL"> | null) {
  const hydrationKey = user?.uid ?? null;
  if (profileHydrationKey === hydrationKey) return profileHydration;
  profileHydrationKey = hydrationKey;
  const currentToken = ++hydrationToken;
  const baseProfile = user ? { ...emptyProfile, id: user.uid, displayName: user.displayName ?? "", email: user.email ?? "", avatar: user.photoURL ? { uri: user.photoURL } : null } : { ...emptyProfile };
  if (!storeValuesEqual(profile, baseProfile)) {
    profile = baseProfile;
    emit();
  }
  if (!user) {
    profileHydration = Promise.resolve();
    return profileHydration;
  }
  profileHydration = readStoredValue<UserProfile>(storageKeys.profile(user.uid)).then((stored) => {
    if (hydrationToken !== currentToken || !stored || stored.id !== user.uid) return;
    const hydratedProfile = { ...profile, ...stored, id: user.uid, interests: Array.isArray(stored.interests) ? [...stored.interests] : [], avatar: stored.avatar ?? (user.photoURL ? { uri: user.photoURL } : null) };
    if (storeValuesEqual(profile, hydratedProfile)) return;
    profile = hydratedProfile;
    emit();
    syncClubMemberProfile(profile, false);
  });
  return profileHydration;
}

export function useProfile() {
  const value = useSyncExternalStore(subscribe, () => profile, () => emptyProfile);
  const { isAuthenticated, user } = useAuth();
  const visibleProfile = !isAuthenticated || !user
    ? emptyProfile
    : value.id === user.uid
      ? value
      : { ...emptyProfile, id: user.uid, displayName: user.displayName ?? "", email: user.email ?? "", avatar: user.photoURL ? { uri: user.photoURL } : null };
  return { profile: visibleProfile, updateProfile, saveProfile };
}

export function getProfileSnapshot() {
  return profile;
}

export function replaceProfileFromRemote(nextProfile: UserProfile) {
  const replacement = { ...nextProfile, interests: [...(nextProfile.interests ?? [])] };
  if (storeValuesEqual(profile, replacement)) return false;
  profile = replacement;
  emit();
  persistProfile();
  syncClubMemberProfile(profile, false);
  return true;
}

export function updateProfile(patch: Partial<UserProfile>) {
  if (!hasAuthenticatedAccount()) return profile;
  const replacement = { ...profile, ...patch, interests: patch.interests ? [...patch.interests] : profile.interests };
  if (storeValuesEqual(profile, replacement)) return profile;
  profile = replacement;
  emit();
  persistProfile();
  syncClubMemberProfile(profile);
  enqueueRemoteOperation({ type: "profile", profile });
  return profile;
}

export function saveProfile(nextProfile: UserProfile) {
  return updateProfile(nextProfile);
}

export async function waitForProfileHydration() {
  await profileHydration;
}
