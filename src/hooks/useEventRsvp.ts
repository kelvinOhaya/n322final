import { useSyncExternalStore } from "react";
import { readStoredValue, storageKeys, writeStoredValue } from "@/hooks/persistentStorage";
import { enqueueRemoteOperation } from "@/firebase/remote";
import { hasAuthenticatedAccount } from "@/hooks/useAuth";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

type RsvpRecord = { going: boolean; spotsRemaining: number | null };
type Listener = () => void;

const records = new Map<string, RsvpRecord>();
const listeners = new Map<string, Set<Listener>>();
const scheduleListeners = new Set<Listener>();
let scheduleRevision = 0;
let activeUserId: string | null = null;
let hydratedUserId: string | null | undefined;
let hydrationToken = 0;
let rsvpHydration: Promise<void> = Promise.resolve();

function persistRecords() {
  if (activeUserId) writeStoredValue(storageKeys.rsvps(activeUserId), Array.from(records.entries()));
}

export async function hydrateRsvpsForUser(userId: string | null) {
  if (hydratedUserId === userId) return rsvpHydration;
  hydratedUserId = userId;
  const currentToken = ++hydrationToken;
  activeUserId = userId;
  const previous = new Map(records);
  rsvpHydration = (async () => {
    const stored = userId ? await readStoredValue<[string, RsvpRecord][]>(storageKeys.rsvps(userId)) : null;
    if (currentToken !== hydrationToken || activeUserId !== userId) return;
    const next = new Map<string, RsvpRecord>();
    previous.forEach((record, eventId) => next.set(eventId, { going: false, spotsRemaining: record.spotsRemaining }));
    if (Array.isArray(stored)) {
      stored.forEach(([eventId, record]) => {
        next.set(eventId, { going: record.going, spotsRemaining: previous.get(eventId)?.spotsRemaining ?? record.spotsRemaining });
      });
    }
    if (sameRecords(records, next)) return;
    records.clear();
    next.forEach((record, eventId) => records.set(eventId, record));
    notifyAll();
  })();
  return rsvpHydration;
}

export const rsvpsHydrated = Promise.resolve();

function getRecord(eventId: string, initialSpots: number | null): RsvpRecord {
  let record = records.get(eventId);
  if (!record) {
    record = { going: false, spotsRemaining: initialSpots };
    records.set(eventId, record);
  }
  return record;
}

function subscribe(eventId: string, listener: Listener) {
  let eventListeners = listeners.get(eventId);
  if (!eventListeners) {
    eventListeners = new Set();
    listeners.set(eventId, eventListeners);
  }
  eventListeners.add(listener);
  return () => eventListeners?.delete(listener);
}

function emit(eventId: string) {
  traceFirebaseActivity("RSVP store notification", { eventId, eventSubscribers: listeners.get(eventId)?.size ?? 0, scheduleSubscribers: scheduleListeners.size });
  listeners.get(eventId)?.forEach((listener) => listener());
  scheduleRevision += 1;
  scheduleListeners.forEach((listener) => listener());
  persistRecords();
}

function notifyAll() {
  scheduleRevision += 1;
  traceFirebaseActivity("RSVP store notification all", { eventStores: listeners.size, scheduleSubscribers: scheduleListeners.size, revision: scheduleRevision });
  listeners.forEach((eventListeners) => eventListeners.forEach((listener) => listener()));
  scheduleListeners.forEach((listener) => listener());
}

function sameRecords(left: Map<string, RsvpRecord>, right: Map<string, RsvpRecord>) {
  if (left.size !== right.size) return false;
  for (const [eventId, record] of left) {
    const other = right.get(eventId);
    if (!other || other.going !== record.going || other.spotsRemaining !== record.spotsRemaining) return false;
  }
  return true;
}

export function subscribeToRsvpChanges(listener: Listener) {
  scheduleListeners.add(listener);
  return () => scheduleListeners.delete(listener);
}

export function getRsvpRevision() {
  return scheduleRevision;
}

export function getRsvpSnapshot() {
  return Array.from(records.entries());
}

export function replaceRsvpsFromRemote(goingEventIds: string[]) {
  const going = new Set(goingEventIds);
  const replacement = new Map<string, RsvpRecord>();
  records.forEach((record, eventId) => replacement.set(eventId, { going: going.has(eventId), spotsRemaining: record.spotsRemaining }));
  going.forEach((eventId) => {
    if (!replacement.has(eventId)) replacement.set(eventId, { going: true, spotsRemaining: null });
  });
  if (sameRecords(records, replacement)) return false;
  records.clear();
  replacement.forEach((record, eventId) => records.set(eventId, record));
  notifyAll();
  persistRecords();
  return true;
}

export function setRemoteEventSpots(eventId: string, spotsRemaining: number | null) {
  const current = records.get(eventId);
  if (current?.spotsRemaining === spotsRemaining) return;
  if (!current && spotsRemaining === null) return;
  records.set(eventId, { going: current?.going ?? false, spotsRemaining });
  listeners.get(eventId)?.forEach((listener) => listener());
  scheduleRevision += 1;
  scheduleListeners.forEach((listener) => listener());
  persistRecords();
}

export function isEventGoing(eventId: string) {
  return records.get(eventId)?.going ?? false;
}

export function useEventRsvp(eventId: string, initialSpots: number | null) {
  const record = useSyncExternalStore(
    (listener) => subscribe(eventId, listener),
    () => getRecord(eventId, initialSpots),
    () => ({ going: false, spotsRemaining: initialSpots }),
  );
  const toggleGoing = () => {
    if (!hasAuthenticatedAccount()) return;
    const current = getRecord(eventId, initialSpots);
    if (current.going) records.set(eventId, { going: false, spotsRemaining: current.spotsRemaining === null ? null : current.spotsRemaining + 1 });
    else if (current.spotsRemaining === null || current.spotsRemaining > 0) records.set(eventId, { going: true, spotsRemaining: current.spotsRemaining === null ? null : current.spotsRemaining - 1 });
    else return;
    emit(eventId);
    enqueueRemoteOperation({ type: "rsvp", eventId, going: !current.going });
  };
  return { ...record, isFull: record.spotsRemaining === 0, toggleGoing };
}
