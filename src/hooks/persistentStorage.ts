import AsyncStorage from "@react-native-async-storage/async-storage";

export const storageKeys = {
  clubs: "honors-contract:clubs:v2",
  events: "honors-contract:events:v2",
  profile: (uid: string) => `honors-contract:profile:v2:${uid}`,
  rsvps: (uid: string) => `honors-contract:rsvps:v2:${uid}`,
} as const;

const legacyPrefixes = ["honors-contract-demo:v1:"];
const legacyKeys = ["honors-contract-firebase-outbox:v1"];

const clearedLegacyData = AsyncStorage.getAllKeys()
  .then((keys) => {
    const stale = keys.filter((key) => legacyKeys.includes(key) || legacyPrefixes.some((prefix) => key.startsWith(prefix)));
    return stale.length ? AsyncStorage.multiRemove(stale) : undefined;
  })
  .catch(() => undefined);

let storageQueue: Promise<void> = Promise.resolve();

export async function readStoredValue<T>(key: string): Promise<T | null> {
  try {
    await clearedLegacyData;
    const value = await AsyncStorage.getItem(key);
    return value === null ? null : (JSON.parse(value) as T);
  } catch {
    return null;
  }
}

export function writeStoredValue<T>(key: string, value: T) {
  try {
    const serialized = JSON.stringify(value);
    storageQueue = storageQueue
      .catch(() => undefined)
      .then(() => AsyncStorage.setItem(key, serialized))
      .then(() => undefined)
      .catch(() => undefined);
  } catch {
    // Keep the in-memory store usable when persistence is unavailable.
  }
}
