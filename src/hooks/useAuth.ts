import { useSyncExternalStore } from "react";
import { router } from "expo-router";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { firebaseAuth } from "@/firebase/firebase";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

type AuthSnapshot = { user: User | null; ready: boolean };
let snapshot: AuthSnapshot = { user: firebaseAuth.currentUser, ready: false };
const listeners = new Set<() => void>();
let previousAuthUid: string | null = firebaseAuth.currentUser?.uid ?? null;

onAuthStateChanged(firebaseAuth, (user) => {
  traceFirebaseActivity("useAuth observer callback", { uid: user?.uid ?? null, anonymous: user?.isAnonymous ?? null, subscribers: listeners.size });
  traceFirebaseActivity("useAuth identity transition", { previousUid: previousAuthUid, nextUid: user?.uid ?? null, changed: previousAuthUid !== (user?.uid ?? null) });
  const currentUser = snapshot.user;
  const isSameUserState = currentUser?.uid === user?.uid
    && currentUser?.isAnonymous === user?.isAnonymous
    && currentUser?.displayName === user?.displayName
    && currentUser?.email === user?.email
    && currentUser?.photoURL === user?.photoURL;
  previousAuthUid = user?.uid ?? null;
  if (snapshot.ready && isSameUserState) {
    traceFirebaseActivity("useAuth notification skipped; user unchanged", { uid: user?.uid ?? null });
    return;
  }
  snapshot = { user, ready: true };
  listeners.forEach((listener) => listener());
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasAuthenticatedAccount() {
  const user = firebaseAuth.currentUser;
  return Boolean(user && !user.isAnonymous);
}

export function requireSignIn() {
  if (hasAuthenticatedAccount()) return true;
  router.push("/sign-in");
  return false;
}

export function useAuth() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => ({ user: null, ready: false }));
  return {
    user: state.user,
    isAuthenticated: Boolean(state.user && !state.user.isAnonymous),
    isLoading: !state.ready,
    signIn: (email: string, password: string) => signInWithEmailAndPassword(firebaseAuth, email.trim(), password),
    createAccount: (email: string, password: string) => createUserWithEmailAndPassword(firebaseAuth, email.trim(), password),
    signOut: async () => {
      await signOut(firebaseAuth);
    },
  };
}


