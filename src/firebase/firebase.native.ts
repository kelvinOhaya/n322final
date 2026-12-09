import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as AuthSdk from "@firebase/auth";
import type { Persistence } from "@firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyCvYfFcZhdu6a8xF9aEYkZEz1yZoCMwSk0",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "n315-79608.firebaseapp.com",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "n315-79608",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "n315-79608.firebasestorage.app",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "691966975858",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "1:691966975858:web:417e778512f23c4c2807eb",
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? "G-J3HC6GSXJ3",
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const nativeAuthSdk = AuthSdk as typeof AuthSdk & {
  getReactNativePersistence(storage: typeof AsyncStorage): Persistence;
};

function createAuth() {
  try {
    return AuthSdk.initializeAuth(firebaseApp, {
      persistence: nativeAuthSdk.getReactNativePersistence(AsyncStorage),
    });
  } catch {
    // Fast refresh may re-evaluate this module after Auth has already been initialized.
    return AuthSdk.getAuth(firebaseApp);
  }
}

export const firebaseAuth = createAuth();
export const firestore = getFirestore(firebaseApp);
export const firebaseStorage = getStorage(firebaseApp);

let anonymousSignIn: Promise<AuthSdk.User> | null = null;

export async function getOrCreateFirebaseUser() {
  if (firebaseAuth.currentUser) return firebaseAuth.currentUser;
  if (!anonymousSignIn) {
    anonymousSignIn = AuthSdk.signInAnonymously(firebaseAuth)
      .then(({ user }) => user)
      .finally(() => { anonymousSignIn = null; });
  }
  return anonymousSignIn;
}
