// PS-SAFE-API-012 (012-A): the TAKE IT DOWN countdown, computed from the
// database's fixed deadline and the current time (never a stale server
// snapshot). Plain JS so the backend tests can import it.
export const CLOCK_TICK_MS = 30_000;
export const LIST_REFRESH_MS = 60_000;
const OPEN_STATUSES = new Set(["received", "in_review"]);

export function remainingFor(request, now) {
  if (!OPEN_STATUSES.has(request?.status)) return null;
  const due = Date.parse(request?.dueAt);
  return Number.isFinite(due) ? due - now : null;
}

export function remainingLabel(ms) {
  if (ms === null || ms === undefined) return "closed";
  if (ms <= 0) return "OVERDUE";
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m left`;
}
