// PLATFORM AUDIENCE — THE DATA ACCESS.
//
// Three sources, each with a different shape and a different reliability, kept
// apart on purpose so a caller cannot accidentally treat one as another:
//
//   `rora`                 signup dates and birthdays. Complete history.
//   `session`              live sessions, a ROLLING 30-DAY WINDOW. No history.
//   `platform_audience_daily`  the accumulated daily record this feature writes.
//
// The middle one is why this feature exists in the shape it does. The session
// store answers "who is active now" perfectly and "who was active in March"
// not at all, so activity has to be captured while it is still in the window
// and kept as counts. Everything else can be derived from `rora` whenever it
// is asked.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { dayKey } from "../contracts/audienceMetrics.js";

export const AUDIENCE_TABLE = "platform_audience_daily";
const ACCOUNTS_TABLE = "rora";
const SESSION_TABLE = "session";

/** PostgREST's exact-count ceiling per request; used to page the account scan. */
const SCAN_PAGE = 1000;

// ─── The accumulated daily record ───────────────────────────────────────────

/**
 * Read the stored days in a range.
 *
 * A missing table is reported as an ABSENCE, not as an empty result: the
 * migration is prepared and deliberately unapplied, so "the feature has no
 * table yet" and "the feature has no data yet" are different answers and the
 * screen says which.
 */
export async function readDailyRange(fromDay, toDay) {
  const { data, error } = await supabase
    .from(AUDIENCE_TABLE)
    .select("*")
    .gte("day", fromDay)
    .lte("day", toDay)
    .order("day", { ascending: true });

  if (error) {
    if (isMissingTable(error)) {
      return { rows: [], tableAvailable: false, error: null };
    }
    logger.warn({ err: error, context: "audienceDailyModel" }, "Audience daily read failed");
    return { rows: [], tableAvailable: true, error: error.message };
  }
  return { rows: data || [], tableAvailable: true, error: null };
}

/**
 * Write a day, WITHOUT destroying activity that was already measured.
 *
 * This is the guard that makes re-running safe, and it is not optional. A
 * backfill recomputes signups, totals and ages — it cannot recompute activity,
 * because the sessions are gone — so its row carries `active_users: null` and
 * `activity_recorded: false`. Writing that over a day whose activity WAS
 * measured would destroy the one figure in this feature that cannot be
 * recovered.
 *
 * It matters because both callers hit it: the nightly job re-runs recent days,
 * and the in-process recorder closes the previous day every midnight.
 */
export async function upsertDailyPreservingActivity(row, {
  // Injected so the rule can be tested without a database. A module's internal
  // calls do not go through its own exports, so spying on them is not an
  // option — and this rule is too consequential to leave untested.
  read = readDailyRange,
  write = upsertDaily,
} = {}) {
  if (row.activity_recorded) return write(row);

  const existing = await read(row.day, row.day);
  const measured = existing?.rows?.[0];
  if (!measured?.activity_recorded) return write(row);

  return write({
    ...row,
    active_users: measured.active_users,
    returning_users: measured.returning_users,
    inactive_users: measured.inactive_users,
    inactive_window_days: measured.inactive_window_days,
    activity_recorded: true,
  });
}

export async function upsertDaily(row) {
  const { data, error } = await supabase
    .from(AUDIENCE_TABLE)
    .upsert(row, { onConflict: "day" })
    .select()
    .single();

  if (error) {
    if (isMissingTable(error)) {
      const missing = new Error(
        `${AUDIENCE_TABLE} does not exist. Apply scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql first.`,
      );
      missing.code = "audience_table_missing";
      throw missing;
    }
    throw error;
  }
  return data;
}

export async function latestRecordedDay() {
  const { data, error } = await supabase
    .from(AUDIENCE_TABLE)
    .select("day, activity_recorded")
    .order("day", { ascending: false })
    .limit(1);

  if (error) return isMissingTable(error) ? { day: null, tableAvailable: false } : { day: null, tableAvailable: true };
  return { day: data?.[0]?.day || null, tableAvailable: true, activityRecorded: Boolean(data?.[0]?.activity_recorded) };
}

function isMissingTable(error) {
  // PostgREST answers an unknown relation with 42P01, and its message names it.
  return String(error?.code) === "42P01" || /does not exist|schema cache/i.test(String(error?.message || ""));
}

// ─── Signups, from the authoritative source ─────────────────────────────────

/**
 * Signups per day across a range, and the cumulative total at the start.
 *
 * Counted with `head: true` per day rather than pulled and grouped in memory:
 * a range is at most 365 requests of a count each, against pulling every
 * account row the platform has ever created.
 */
export async function countSignupsOn(day) {
  const { count, error } = await supabase
    .from(ACCOUNTS_TABLE)
    .select("id", { count: "exact", head: true })
    .gte("created_at", `${day}T00:00:00.000Z`)
    .lt("created_at", `${nextDay(day)}T00:00:00.000Z`);

  if (error) {
    logger.warn({ err: error, day, context: "audienceDailyModel" }, "Signup count failed");
    return null;
  }
  return typeof count === "number" ? count : null;
}

/** Accounts existing at the END of `day` — the cumulative total. */
export async function countAccountsThrough(day) {
  const { count, error } = await supabase
    .from(ACCOUNTS_TABLE)
    .select("id", { count: "exact", head: true })
    .lt("created_at", `${nextDay(day)}T00:00:00.000Z`);

  if (error) {
    logger.warn({ err: error, day, context: "audienceDailyModel" }, "Account total count failed");
    return null;
  }
  return typeof count === "number" ? count : null;
}

/** Every account id created before `day`, for the returning-user split. */
export async function accountIdsCreatedBefore(day) {
  const ids = new Set();
  let offset = 0;

  for (;;) {
    const { data, error } = await supabase
      .from(ACCOUNTS_TABLE)
      .select("id")
      .lt("created_at", `${day}T00:00:00.000Z`)
      .order("id", { ascending: true })
      .range(offset, offset + SCAN_PAGE - 1);

    if (error) {
      logger.warn({ err: error, day, context: "audienceDailyModel" }, "Account id scan failed");
      return null;
    }
    for (const row of data || []) ids.add(Number(row.id));
    if (!data || data.length < SCAN_PAGE) break;
    offset += SCAN_PAGE;
  }
  return ids;
}

// ─── Birthdays ──────────────────────────────────────────────────────────────

/**
 * Every non-null `birth_date`, paged.
 *
 * Only the date is selected — no id, no username. The caller needs a
 * distribution, not a link between a person and their age, and selecting less
 * is the cheapest way to guarantee it cannot leak one.
 */
export async function readBirthDates() {
  const dates = [];
  let offset = 0;

  for (;;) {
    const { data, error } = await supabase
      .from(ACCOUNTS_TABLE)
      .select("birth_date")
      .not("birth_date", "is", null)
      .order("birth_date", { ascending: true })
      .range(offset, offset + SCAN_PAGE - 1);

    if (error) {
      // A missing column is the in-flight birthday work not having landed —
      // reported as "unavailable", never as "nobody has a birthday".
      logger.warn({ err: error, context: "audienceDailyModel" }, "Birth date scan failed");
      return { dates: [], available: false };
    }
    for (const row of data || []) if (row.birth_date) dates.push(row.birth_date);
    if (!data || data.length < SCAN_PAGE) break;
    offset += SCAN_PAGE;
  }
  return { dates, available: true };
}

// ─── Activity, from the session store ───────────────────────────────────────

/**
 * User ids with a live session, and when each was last active.
 *
 * The store writes `sess` as `json` (not `jsonb`), which has no containment
 * operator, so the shape has to be read here — the same constraint
 * `roraArch/models/sessionModel.js` documents. The table is small by design:
 * it prunes every 15 minutes and holds live sessions only.
 *
 * @returns {Promise<{ lastActivityByUser: Map<number, number>|null, sessions: number }>}
 */
export async function readLiveSessionActivity() {
  const { data, error } = await supabase
    .from(SESSION_TABLE)
    .select("sess, expire")
    .gt("expire", new Date().toISOString());

  if (error) {
    logger.warn({ err: error, context: "audienceDailyModel" }, "Session activity read failed");
    return { lastActivityByUser: null, sessions: 0 };
  }

  const lastActivityByUser = new Map();
  for (const row of data || []) {
    const userId = Number(row?.sess?.user?.id);
    if (!Number.isFinite(userId) || userId <= 0) continue;

    // `lastActivity` is written by the session layer as epoch ms. Where it is
    // absent the session's own expiry is the only evidence, and an expiry is
    // not an activity time — such a row counts toward "has a live session"
    // and not toward any particular day.
    const raw = Number(row?.sess?.lastActivity);
    const at = Number.isFinite(raw) && raw > 0 ? raw : null;
    const known = lastActivityByUser.get(userId);
    if (at !== null && (known === undefined || known === null || at > known)) {
      lastActivityByUser.set(userId, at);
    } else if (!lastActivityByUser.has(userId)) {
      lastActivityByUser.set(userId, at);
    }
  }

  return { lastActivityByUser, sessions: (data || []).length };
}

/** The subset of `lastActivityByUser` whose activity falls on `day`. */
export function activeOn(lastActivityByUser, day) {
  if (!lastActivityByUser) return null;
  const start = Date.parse(`${day}T00:00:00.000Z`);
  const end = Date.parse(`${nextDay(day)}T00:00:00.000Z`);
  const active = new Set();

  for (const [userId, at] of lastActivityByUser) {
    if (at === null) continue;
    if (at >= start && at < end) active.add(userId);
  }
  return active;
}

/** Accounts whose last activity is older than the window, or absent entirely. */
export function inactiveCount({ totalAccounts, lastActivityByUser, asOf, windowDays }) {
  if (!lastActivityByUser || typeof totalAccounts !== "number") return null;
  const cutoff = Date.parse(`${dayKey(asOf)}T00:00:00.000Z`) - windowDays * 86_400_000;

  let recentlyActive = 0;
  for (const at of lastActivityByUser.values()) {
    if (at !== null && at >= cutoff) recentlyActive += 1;
  }
  // Everything the session window cannot vouch for is inactive by this
  // definition, which is only sound because the window (30 days) is at least
  // as long as the inactivity threshold. The service enforces that.
  return Math.max(0, totalAccounts - recentlyActive);
}

function nextDay(day) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export const __test = Object.freeze({ nextDay, isMissingTable });
