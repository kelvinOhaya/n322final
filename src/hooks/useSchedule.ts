import { useEffect, useState, useSyncExternalStore } from "react";
import type { CampusEvent } from "@/data/events";
import { getRsvpRevision, isEventGoing, subscribeToRsvpChanges } from "@/hooks/useEventRsvp";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

export function useSchedule(events: CampusEvent[]) {
  useSyncExternalStore(subscribeToRsvpChanges, getRsvpRevision, getRsvpRevision);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    traceFirebaseActivity("schedule clock started", { intervalMs: 60_000 });
    const timer = setInterval(() => {
      traceFirebaseActivity("schedule clock tick");
      setNow(Date.now());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);
  const goingEvents = events.filter((event) => isEventGoing(event.id));

  return {
    upcoming: goingEvents
      .filter((event) => new Date(event.startsAt).getTime() >= now)
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt)),
    past: goingEvents
      .filter((event) => new Date(event.startsAt).getTime() < now)
      .sort((left, right) => right.startsAt.localeCompare(left.startsAt)),
    now,
  };
}
