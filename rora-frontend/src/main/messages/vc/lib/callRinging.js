// Owner UX: ring for thirty seconds, then allow one minute to join silently.
export const CALL_RING_MS = 30_000;
export const CALL_WAIT_MS = 60_000;
export function unansweredCallPhase({ startedAt, now, answered = false, ended = false }) {
  if (ended) return 'ended';
  if (answered) return 'active';
  if (!Number.isFinite(startedAt) || !Number.isFinite(now)) return 'unknown';
  const age = Math.max(0, now - startedAt);
  if (age < CALL_RING_MS) return 'ringing';
  if (age < CALL_RING_MS + CALL_WAIT_MS) return 'waiting';
  return 'expired';
}
