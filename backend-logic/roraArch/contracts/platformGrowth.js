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
/** How much of the daily record, and how many whole weeks and months, the screen asks for. */
export const ACTIVITY_DAYS = 30;
export const TREND_WEEKS = 8;
export const TREND_MONTHS = 6;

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

// ───────────────────────────── use, not just arrival ─────────────────────────
//
// Everything above answers "how many accounts exist". Everything below answers
// "how many are being used", which is a different question with a different
// weakness: arrival is recomputable from the account table forever, use can
// only be counted while the evidence lives. `scripts/sql/2026-09-20_platform_growth_activity.sql`
// is the recorder that makes a trend over use possible at all.

export const ACTIVITY_AVAILABILITY_NOTE =
  "Use is counted once a day and kept as plain totals — how many accounts were active, never which. "
  + "A day is measured from the live session store and from recorded product events; both forget "
  + "(a session after thirty idle days, an event after fourteen), so a day can only be counted while "
  + "it is fresh and these figures can only undercount. Days before the recorder started were "
  + "reconstructed from the events that still existed, which is why their session share is zero.";

/** One day of the record, named the way the screen reads it. */
export function describeActivityDay(row) {
  if (!row) return null;
  const active = toCount(row.active_accounts) ?? 0;
  return {
    day: dayKey(row.day),
    activeAccounts: active,
    // The people who had joined before today and came back: the figure that
    // separates a platform in use from one that is only being signed up for.
    returningAccounts: toCount(row.returning_accounts) ?? 0,
    newActiveAccounts: toCount(row.new_active_accounts) ?? 0,
    active7d: toCount(row.active_7d) ?? 0,
    active30d: toCount(row.active_30d) ?? 0,
    accountsTotal: toCount(row.accounts_total) ?? 0,
    inactiveAccounts: toCount(row.inactive_accounts) ?? 0,
    versesTotal: toCount(row.verses_total) ?? 0,
    versesCreated: toCount(row.verses_created) ?? 0,
    events: toCount(row.events) ?? 0,
    // Which sources knew about this day. A day with no session share is one
    // the recorder reached only after the fact.
    fromSessions: toCount(row.from_sessions) ?? 0,
    fromEvents: toCount(row.from_events) ?? 0,
    measuredAt: row.measured_at || null,
  };
}

/**
 * The daily record across every day of the window, gaps included.
 *
 * The recorder writes one row a night; a night it did not run leaves no row.
 * Returning only the rows that exist would draw a shorter chart, which reads
 * as a shorter history rather than as a job that stopped. A day with no row is
 * therefore present and `recorded: false`, which is what breaks the chart's
 * line — the same rule the account series already keeps for unmeasured days.
 */
export function fillActivitySeries(rows, days) {
  const byDay = new Map();
  for (const row of rows || []) {
    const described = describeActivityDay(row);
    if (described?.day) byDay.set(described.day, described);
  }
  return days.map((day) => {
    const entry = byDay.get(day);
    if (entry) return { ...entry, recorded: true };
    return {
      day,
      recorded: false,
      activeAccounts: null,
      returningAccounts: null,
      newActiveAccounts: null,
      active7d: null,
      active30d: null,
      accountsTotal: null,
      inactiveAccounts: null,
      versesTotal: null,
      versesCreated: null,
      events: null,
      fromSessions: null,
      fromEvents: null,
      measuredAt: null,
    };
  });
}

/**
 * A week or a month of the trend, with the change against the one before it.
 *
 * `complete` comes from the database and means FINISHED — the period that
 * contains today is still running, and its figures must not be read as a fall.
 * `daysMeasured` against `daysInSpan` says how much of the period the recorder
 * actually saw, so a night the job missed reads as a gap and not as a decline.
 */
export function describeTrend(buckets, key) {
  const list = Array.isArray(buckets) ? buckets : [];
  return list.map((bucket, index) => {
    const previous = index > 0 ? list[index - 1] : null;
    const daysMeasured = toCount(bucket.daysMeasured) ?? 0;
    const daysInSpan = toCount(bucket.daysInSpan) ?? 0;
    return {
      start: dayKey(bucket[key]),
      end: dayKey(bucket.weekEnd || bucket.monthEnd),
      complete: bucket.complete === true,
      signups: toCount(bucket.signups) ?? 0,
      versesCreated: toCount(bucket.versesCreated) ?? 0,
      activeAccounts: toCount(bucket.activeAccounts),
      events: toCount(bucket.events) ?? 0,
      daysMeasured,
      daysInSpan,
      // A period the recorder did not see every day of is partial, and the
      // screen says so rather than drawing it level with a whole one.
      partial: daysInSpan > 0 && daysMeasured < daysInSpan,
      changeSignups: previous ? percentChange(bucket.signups, previous.signups) : null,
      changeActive: previous ? percentChange(bucket.activeAccounts, previous.activeAccounts) : null,
      changeVerses: previous ? percentChange(bucket.versesCreated, previous.versesCreated) : null,
    };
  });
}

/** The recorder's own health. A nightly job that stopped must be visible as a gap. */
export function describeRollup(rollup) {
  const missing = toCount(rollup?.missingSinceLastRun) ?? 0;
  return {
    lastDay: dayKey(rollup?.lastDay),
    lastRunAt: rollup?.lastRunAt || null,
    firstDay: dayKey(rollup?.firstDay),
    daysStored: toCount(rollup?.daysStored) ?? 0,
    missingDays: missing,
    // Healthy means the record reaches yesterday. Today is computed live and
    // is never the thing that is waiting to be written.
    healthy: missing <= 0,
  };
}

/** Verse totals and the two comparisons that say whether Verses are still being made. */
export function describeVerses(verses) {
  return {
    total: toCount(verses?.total) ?? 0,
    public: toCount(verses?.public) ?? 0,
    owners: toCount(verses?.owners) ?? 0,
    newToday: toCount(verses?.newToday) ?? 0,
    new7d: toCount(verses?.new7d) ?? 0,
    prev7d: toCount(verses?.prev7d) ?? 0,
    change7d: percentChange(verses?.new7d, verses?.prev7d),
    new30d: toCount(verses?.new30d) ?? 0,
    prev30d: toCount(verses?.prev30d) ?? 0,
    change30d: percentChange(verses?.new30d, verses?.prev30d),
    firstAt: verses?.firstAt || null,
    lastAt: verses?.lastAt || null,
  };
}
