import { useSyncExternalStore } from "react";
import type { CampusEvent } from "@/data/events";
import { readStoredValue, storageKeys, writeStoredValue } from "@/hooks/persistentStorage";
import { enqueueRemoteOperation } from "@/firebase/remote";
import { hasAuthenticatedAccount } from "@/hooks/useAuth";
import { traceFirebaseActivity } from "@/firebase/diagnostics";
import { storeValuesEqual } from "@/hooks/storeEquality";

export type NewEventInput = {
  title: string;
  category: string;
  hostClubId: string;
  hostClub: string;
  dateLabel: string;
  timeLabel: string;
  startsAt: string;
  location: string;
  address: string;
  description: string;
  capacity: number | null;
  attendanceAccess: "public" | "approval";
  coverImage: CampusEvent["coverImage"];
};

let eventList: CampusEvent[] = [];
let revision = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  revision += 1;
  traceFirebaseActivity("events store notification", { subscribers: listeners.size, count: eventList.length, revision });
  listeners.forEach((listener) => listener());
}

export const eventsHydrated = readStoredValue<CampusEvent[]>(storageKeys.events).then((stored) => {
  if (revision === 0 && Array.isArray(stored)) {
    eventList = stored;
    emit();
  }
});

export function getEventById(eventId: string) {
  return eventList.find((event) => event.id === eventId);
}

export function getEventsSnapshot() {
  return eventList;
}

export function replaceEventsFromRemote(events: CampusEvent[]) {
  if (storeValuesEqual(eventList, events)) return false;
  eventList = events;
  emit();
  writeStoredValue(storageKeys.events, eventList);
  return true;
}

export function addEvent(input: NewEventInput) {
  if (!hasAuthenticatedAccount()) return null;
  const timestamp = Date.now();
  let id = `event-${timestamp}`;
  let duplicate = 1;
  while (eventList.some((event) => event.id === id)) id = `event-${timestamp}-${duplicate++}`;
  const event: CampusEvent = { ...input, id, spotsRemaining: input.capacity, admission: "Free entry · All experience levels welcome", startsAt: input.startsAt };
  eventList = [...eventList, event];
  emit();
  writeStoredValue(storageKeys.events, eventList);
  enqueueRemoteOperation({ type: "event", event });
  return event;
}

export function useEvents() {
  const events = useSyncExternalStore(subscribe, () => eventList, () => []);
  return { events, addEvent };
}
