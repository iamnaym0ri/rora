/**
 * PS-AGE-API-903 (owner 16-8, 29 Oct): no push notifications to 16-17 accounts
 * overnight or during school hours on weekdays in the school year, in the
 * DEVICE's local time. Contract and fixtures:
 * docs/reports/platform-sweep-2026-10/server/contracts/quiet-hours-contract.json.
 *
 * The windows below are the owner's (midnight-6 a.m.) and the server's reading
 * of California SB 976 (Health & Safety Code s. 27002) for school hours. The
 * statute text could not be fetched here (the official sites refuse automated
 * reads), so the school window is UNVERIFIED and the coordinator's 16-16 check
 * confirms it; changing a window is a change to this one policy object.
 *
 * Unknown or invalid time zone: the push is suppressed (treated as quiet), and
 * the client sends its IANA zone on every launch and registration. A quiet
 * hour suppresses only the push alert; the in-app notification still exists.
 */
export const MINOR_QUIET_HOURS_POLICY = Object.freeze({
  version: "minor-quiet-hours-2026-10-29.1",
  windows: Object.freeze([
    Object.freeze({ id: "overnight", start: "00:00", end: "06:00", weekdays: [0, 1, 2, 3, 4, 5, 6], months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }),
    Object.freeze({ id: "school", start: "08:00", end: "15:00", weekdays: [1, 2, 3, 4, 5], months: [9, 10, 11, 12, 1, 2, 3, 4, 5], verified: false }),
  ]),
  unknownTimeZone: "quiet",
});

const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone || timeZone.length > 64) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone }).format(0); return true; } catch { return false; }
}

/** Local wall-clock parts of `now` in `timeZone`. */
export function localParts(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", weekday: "short", month: "numeric", hour: "2-digit", minute: "2-digit",
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return { weekday: WEEKDAY[parts.weekday], month: Number(parts.month), minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** { quiet, window, timeZoneKnown } for a minor's device at `now`. */
export function quietHoursActive({ now = new Date(), timeZone = null, policy = MINOR_QUIET_HOURS_POLICY } = {}) {
  if (!isValidTimeZone(timeZone)) return { quiet: policy.unknownTimeZone === "quiet", window: "unknown_time_zone", timeZoneKnown: false };
  const local = localParts(now, timeZone);
  for (const window of policy.windows) {
    if (!window.weekdays.includes(local.weekday) || !window.months.includes(local.month)) continue;
    if (local.minutes >= toMinutes(window.start) && local.minutes < toMinutes(window.end)) return { quiet: true, window: window.id, timeZoneKnown: true };
  }
  return { quiet: false, window: null, timeZoneKnown: true };
}
