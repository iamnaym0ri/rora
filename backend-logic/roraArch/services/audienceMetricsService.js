// PLATFORM AUDIENCE — THE SERVICE.
//
// Composes a range of days for the portal, and computes one day for the job.
// Every number it returns is either measured or `null`; nothing is inferred,
// and nothing missing is rendered as zero.

import {
  DEFAULT_INACTIVE_AFTER_DAYS,
  DEFAULT_RANGE_DAYS,
  MAX_RANGE_DAYS,
  SESSION_WINDOW_DAYS,
  dayKey,
  dayRange,
  describeSeries,
  fillSeries,
  summariseAges,
  summariseRange,
} from "../contracts/audienceMetrics.js";
import * as model from "../models/audienceDailyModel.js";

/**
 * Read a range for the portal.
 *
 * Deliberately does NOT compute missing days on the fly. The stored record is
 * what the job measured while the evidence still existed; recomputing a past
 * day from today's session store would produce a confident number from a
 * window that no longer covers it. A day nobody recorded is reported as a day
 * nobody recorded.
 *
 * The exception is TODAY, which the session store can still answer, so a live
 * figure is offered separately and labelled as live rather than merged into
 * the recorded series.
 */
export async function getAudienceRange({ from, to, inactiveAfterDays = DEFAULT_INACTIVE_AFTER_DAYS } = {}) {
  const today = dayKey(new Date());
  const end = dayKey(to) || today;
  const start = dayKey(from) || dayKey(new Date(Date.parse(`${end}T00:00:00.000Z`) - (DEFAULT_RANGE_DAYS - 1) * 86_400_000));

  const days = dayRange(start, end);
  if (!days.length) {
    const error = new Error("The date range is empty or inverted.");
    error.status = 400;
    error.code = "invalid_range";
    throw error;
  }
  if (days.length > MAX_RANGE_DAYS) {
    const error = new Error(`A range may cover at most ${MAX_RANGE_DAYS} days.`);
    error.status = 400;
    error.code = "range_too_long";
    throw error;
  }

  const stored = await model.readDailyRange(days[0], days[days.length - 1]);
  const series = fillSeries(stored.rows, days);
  const coverage = describeSeries(series);
  const summary = summariseRange(series);

  return {
    range: { from: days[0], to: days[days.length - 1], days: days.length },
    series,
    coverage,
    summary,
    // Read from the record, so the age chart describes the same day the rest
    // of the panel does rather than silently being "now".
    ageDistribution: latestAgeDistribution(series),
    // What this feature can and cannot answer, sent to the screen rather than
    // assumed by it.
    availability: {
      recordTableExists: stored.tableAvailable,
      recordReadError: stored.error,
      activityAvailable: coverage.activityAvailable,
      inactiveAfterDays,
      sessionWindowDays: SESSION_WINDOW_DAYS,
      // Stated because it is the one limitation an operator will otherwise
      // discover by drawing a wrong conclusion from a short history.
      note: stored.tableAvailable
        ? "Signup and total figures are derived from account records and can be backfilled for any past day. Activity figures exist only for days this job recorded while the sessions were still live."
        : "The daily audience record has not been created yet. Apply the prepared migration and run the job; until then this panel has nothing to read.",
    },
  };
}

function latestAgeDistribution(series) {
  const latest = [...series].reverse().find((entry) => entry.recorded && entry.ageBands);
  if (!latest) return null;
  return {
    day: latest.day,
    bands: latest.ageBands,
    averageAge: latest.averageAge,
    coverage: latest.ageCoverage,
  };
}

/**
 * Compute one day, for the job.
 *
 * `backfill: true` computes only what a past day can honestly be computed from
 * — signups, totals and the age snapshot — and leaves activity null with
 * `activity_recorded: false`. That flag is what stops a backfilled month from
 * looking like a month where nobody used the product.
 */
export async function computeDay(day, {
  backfill = false,
  inactiveAfterDays = DEFAULT_INACTIVE_AFTER_DAYS,
  now = new Date(),
} = {}) {
  const target = dayKey(day);
  if (!target) {
    const error = new Error("A day must be a valid date.");
    error.status = 400;
    throw error;
  }

  // The inactivity threshold cannot exceed what the session window can vouch
  // for: claiming "inactive for 60 days" from a store that forgets after 30
  // would count every 31-to-60-day-old absence as certainty it does not have.
  const window = Math.min(inactiveAfterDays, SESSION_WINDOW_DAYS);

  const [newUsers, totalUsers, birthDates] = await Promise.all([
    model.countSignupsOn(target),
    model.countAccountsThrough(target),
    model.readBirthDates(),
  ]);

  const ages = birthDates.available
    ? summariseAges(birthDates.dates, { asOf: now, totalAccounts: totalUsers })
    : null;

  const row = {
    day: target,
    new_users: newUsers,
    total_users: totalUsers,
    active_users: null,
    returning_users: null,
    inactive_users: null,
    activity_recorded: false,
    average_age: ages?.averageAge ?? null,
    median_age: ages?.medianAge ?? null,
    age_coverage: ages?.coverage ?? null,
    age_bands: ages?.bands ?? null,
    computed_at: new Date().toISOString(),
    // The window this row's inactivity figure was computed against, stored
    // with the row so a later change of threshold cannot silently reinterpret
    // history that was measured under a different one.
    inactive_window_days: null,
  };

  if (backfill) return { row, activity: null };

  const [{ lastActivityByUser, sessions }, priorIds] = await Promise.all([
    model.readLiveSessionActivity(),
    model.accountIdsCreatedBefore(target),
  ]);

  if (!lastActivityByUser) return { row, activity: null };

  const active = model.activeOn(lastActivityByUser, target);
  if (active) {
    row.active_users = active.size;
    // Returning is active AND pre-existing. A signup who used the product on
    // their first day is new, not returning; counting them as both is how a
    // growth chart flatters itself.
    row.returning_users = priorIds
      ? [...active].filter((userId) => priorIds.has(userId)).length
      : null;
    row.inactive_users = model.inactiveCount({
      totalAccounts: totalUsers,
      lastActivityByUser,
      asOf: now,
      windowDays: window,
    });
    row.inactive_window_days = window;
    row.activity_recorded = true;
  }

  return { row, activity: { sessions, distinctUsers: lastActivityByUser.size } };
}

/**
 * Today's figures computed live, for the panel to show alongside the record.
 *
 * Labelled `live` by the caller and never merged into the stored series: it is
 * a different kind of number, taken at a different moment, and a chart that
 * mixed them would be drawing a partial day beside complete ones.
 */
export async function getLiveToday({ inactiveAfterDays = DEFAULT_INACTIVE_AFTER_DAYS } = {}) {
  const now = new Date();
  const { row } = await computeDay(dayKey(now), { inactiveAfterDays, now });
  return {
    day: row.day,
    newUsers: row.new_users,
    totalUsers: row.total_users,
    activeUsers: row.active_users,
    returningUsers: row.returning_users,
    inactiveUsers: row.inactive_users,
    averageAge: row.average_age,
    ageCoverage: row.age_coverage,
    ageBands: row.age_bands,
    activityAvailable: row.activity_recorded,
    partialDay: true,
    takenAt: new Date().toISOString(),
  };
}
