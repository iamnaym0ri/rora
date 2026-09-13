// PLATFORM GROWTH — the definitions. Pure, testable, no database.
//
// Growth is a question about ACCOUNTS: how many exist, how many were created on
// each day, and how many are in use. Every figure here is a count computed on
// read from records that already exist — `rora.created_at` for signups and
// totals, the live session store for activity — so there is no recorder to
// schedule and no day that can be "missed". A day with no signups is a day
// with zero signups, which is a real value, not a gap: the account table is
// the complete history, unlike the paused daily audience record, whose
// activity columns could only be measured on the day.
//
// What this deliberately is NOT: it reads no birthday, keeps no per-user
// activity trail and stores nothing. The Audience feature and its legal review
// are a separate track and are left exactly as they are.

export const MAX_RANGE_DAYS = 366;
export const DEFAULT_RANGE_DAYS = 30;
export const RECENT_SIGNUPS_LIMIT = 10;
/** The session store forgets after this many idle days; activity windows cannot exceed it. */
export const SESSION_WINDOW_DAYS = 30;

export const GROWTH_AVAILABILITY_NOTE =
  "Counts computed when the page loads. Total accounts and the per-day reconstruction come from each "
  + "surviving account's creation time, so an erased account stops counting everywhere and the "
  + "reconstruction is not a historical registration ledger. From the dated baseline onward, daily "
  + "registrations and deletions are counted transactionally as they happen and are not rewritten. "
  + "Activity figures are estimates from retained live sessions: a session that expired or was revoked "
  + "leaves no trace, so they can only undercount. No birthday is read and no per-user history is kept.";

export const CHANNEL_LABEL = Object.freeze({
  password: "Email & password",
  google: "Google",
  discord: "Discord",
  unknown: "Not recorded",
});

/**
 * `YYYY-MM-DD` for a date-like value, or null.
 *
 * Never `new Date(null)`: that is 1 January 1970, and an absent bound that
 * silently became the epoch would ask for a fifty-six-year range and look like
 * it worked. Absent, empty and unparseable all return null and the caller
 * chooses the default.
 */
export function dayKey(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export function shiftDay(day, days) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Every UTC day key from `from` to `to` inclusive; empty when the range is invalid. */
export function dayRange(from, to) {
  const start = dayKey(from);
  const end = dayKey(to);
  if (!start || !end || start > end) return [];
  const days = [];
  for (let day = start; day <= end; day = shiftDay(day, 1)) {
    days.push(day);
    if (days.length > MAX_RANGE_DAYS + 1) break;
  }
  return days;
}

/**
 * The series the chart draws, one entry per requested day.
 *
 * The database answers every day in the range, so this is mostly a shape
 * conversion — but it is also the one place a missing row is decided: a day
 * the RPC did not return gets zero signups and carries the previous total
 * forward, because for the account table "no row" means "nobody signed up",
 * not "nobody looked".
 */
export function fillGrowthSeries(rows, days) {
  const byDay = new Map();
  for (const row of rows || []) {
    const key = dayKey(row?.day);
    if (key) byDay.set(key, row);
  }
  let carried = null;
  return days.map((day) => {
    const row = byDay.get(day);
    const total = toCount(row?.total_users);
    if (total !== null) carried = total;
    const measured = row?.measured === true;
    return {
      day,
      recorded: true,
      // The reconstruction: accounts that exist today, created that day.
      newUsers: toCount(row?.new_users) ?? 0,
      totalUsers: total ?? carried,
      // The ledger: committed registrations and deletions that day. Null on
      // days before the baseline — those were never measured, and a chart
      // must not draw them as zero.
      measured,
      registrations: measured ? (toCount(row?.registrations) ?? 0) : null,
      deletions: measured ? (toCount(row?.deletions) ?? 0) : null,
    };
  });
}

/** What happened over the range: signups in it, and the total at each end. */
export function describeGrowthSeries(series) {
  if (!series?.length) {
    return { days: 0, newInRange: null, totalAtStart: null, totalAtEnd: null, measuredDays: 0, registrationsInRange: null, deletionsInRange: null };
  }
  const first = series[0];
  const last = series.at(-1);
  const measured = series.filter((entry) => entry.measured);
  return {
    days: series.length,
    newInRange: series.reduce((sum, entry) => sum + (toCount(entry.newUsers) ?? 0), 0),
    totalAtStart: toCount(first.totalUsers),
    totalAtEnd: toCount(last.totalUsers),
    measuredDays: measured.length,
    registrationsInRange: measured.length ? measured.reduce((sum, entry) => sum + (entry.registrations ?? 0), 0) : null,
    deletionsInRange: measured.length ? measured.reduce((sum, entry) => sum + (entry.deletions ?? 0), 0) : null,
  };
}

/**
 * Relative change between two periods, as a fraction, or null.
 *
 * Null — not 0, not Infinity — when the previous period is empty: "up from
 * nothing" is not a percentage, and a screen that printed +Infinity% would be
 * telling the truth in a way nobody can read.
 */
export function percentChange(current, previous) {
  const now = toCount(current);
  const before = toCount(previous);
  if (now === null || before === null || before === 0) return null;
  return (now - before) / before;
}

/** Sort the channel histogram for display, with the declared label for each. */
export function describeChannels(channels) {
  return Object.entries(channels || {})
    .map(([key, value]) => ({
      key,
      label: CHANNEL_LABEL[key] || key,
      value: toCount(value) ?? 0,
    }))
    .sort((left, right) => right.value - left.value || left.key.localeCompare(right.key));
}

export function toCount(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
