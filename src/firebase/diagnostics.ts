let nextTraceId = 0;
const counts = new Map<string, number>();

export function traceFirebaseActivity(label: string, details?: Record<string, unknown>) {
  if (!__DEV__) return;
  const count = (counts.get(label) ?? 0) + 1;
  counts.set(label, count);
  console.log(`[sync diagnostic #${++nextTraceId}] ${label} (${count})`, details ?? {});
}
