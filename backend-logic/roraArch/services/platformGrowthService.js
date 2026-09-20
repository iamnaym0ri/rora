// PLATFORM GROWTH — one payload for the screen.
//
// Composed from five reads taken at the same moment, so the headline figures,
// the charts and the trend describe one instant rather than five. Two of them
// — use and the Verse series — belong to a migration applied separately from
// the account one, so they are read as OPTIONAL: a deployment missing it draws
// the half it has and names the migration for the rest.
//
// The model is injectable for tests; nothing here touches the database directly.

import {
  ACTIVITY_AVAILABILITY_NOTE, ACTIVITY_DAYS, DEFAULT_RANGE_DAYS, GROWTH_AVAILABILITY_NOTE, MAX_RANGE_DAYS,
  RECENT_SIGNUPS_LIMIT, SESSION_WINDOW_DAYS, TREND_MONTHS, TREND_WEEKS,
  dayKey, dayRange, describeActivityDay, describeChannels, describeGrowthSeries, describeRollup, describeTrend,
  describeVerses, fillActivitySeries, fillGrowthSeries, percentChange, shiftDay, toCount,
} from "../contracts/platformGrowth.js";
import * as defaultModel from "../models/platformGrowthModel.js";

/**
 * A read whose migration may not be applied yet.
 *
 * The account figures and the use figures were built three weeks apart and
 * are applied separately. A deployment that has one and not the other must
 * still draw the half it has, and NAME the missing migration for the other —
 * not fail the whole screen, and not draw a chart of zeros that reads as a
 * platform nobody uses.
 */
async function optional(read) {
  try {
    return { available: true, data: await read() };
  } catch (error) {
    if (error?.code === "growth_migration_missing") {
      return { available: false, data: null, reason: error.message, code: error.code };
    }
    throw error;
  }
}

export async function getPlatformGrowth({ from = null, to = null } = {}, model = defaultModel) {
  const end = dayKey(to) || dayKey(new Date());
  const start = dayKey(from) || shiftDay(end, -(DEFAULT_RANGE_DAYS - 1));
  const days = dayRange(start, end);
  if (!days.length || days.length > MAX_RANGE_DAYS) {
    throw Object.assign(new Error(`Use a valid range of at most ${MAX_RANGE_DAYS} days.`), { status: 400, code: "invalid_range" });
  }

  const [rows, summary, baseline, activity, verseSeries] = await Promise.all([
    model.readGrowthSeries(start, end),
    model.readGrowthSummary(),
    model.readGrowthBaseline(),
    optional(() => model.readGrowthActivity(ACTIVITY_DAYS, TREND_WEEKS, TREND_MONTHS)),
    optional(() => model.readVerseSeries(start, end)),
  ]);

  const series = fillGrowthSeries(rows, days);
  const accounts = summary?.accounts || {};
  const active = summary?.active || {};

  return {
    range: { from: start, to: end, days: days.length },
    series,
    period: describeGrowthSeries(series),
    summary: {
      totalAccounts: toCount(accounts.total),
      newToday: toCount(accounts.newToday),
      newYesterday: toCount(accounts.newYesterday),
      new7d: toCount(accounts.new7d),
      prev7d: toCount(accounts.prev7d),
      change7d: percentChange(accounts.new7d, accounts.prev7d),
      new30d: toCount(accounts.new30d),
      prev30d: toCount(accounts.prev30d),
      change30d: percentChange(accounts.new30d, accounts.prev30d),
      firstSignupAt: accounts.firstSignupAt || null,
      lastSignupAt: accounts.lastSignupAt || null,
      pendingDeletion: toCount(summary?.pendingDeletion),
    },
    active: {
      online15m: toCount(active.online15m),
      active24h: toCount(active.active24h),
      active7d: toCount(active.active7d),
      active30d: toCount(active.active30d),
      withSession: toCount(active.withSession),
      liveSessions: toCount(active.liveSessions),
      windowDays: toCount(summary?.sessionWindowDays) ?? SESSION_WINDOW_DAYS,
    },
    channels: describeChannels(summary?.channels),
    // When reliable daily measurement began. Null means the ledger migration
    // has not been applied and every day is reconstruction only.
    baseline: baseline
      ? { day: baseline.day || null, startedAt: baseline.startedAt || null, openingTotal: toCount(baseline.openingTotal), note: baseline.note || null }
      : null,
    // USE — the recorded daily figures, and the trend over them. Null with a
    // named reason when its migration has not been applied.
    use: activity.available ? describeUse(activity.data) : null,
    useUnavailable: activity.available ? null : { reason: activity.reason, code: activity.code },
    verseSeries: verseSeries.available
      ? (verseSeries.data || []).map((row) => ({
        day: dayKey(row.day),
        newVerses: toCount(row.new_verses) ?? 0,
        totalVerses: toCount(row.total_verses) ?? 0,
      }))
      : [],
    takenAt: summary?.takenAt || new Date().toISOString(),
    utcDay: summary?.utcDay || end,
    availability: {
      source: "accounts",
      computedOnRead: true,
      cadence: "on_read",
      liveTopic: "growth",
      activityIsEstimate: true,
      note: GROWTH_AVAILABILITY_NOTE,
      useNote: ACTIVITY_AVAILABILITY_NOTE,
    },
  };
}

/**
 * The use payload: today, the daily record behind it, the two trends, and the
 * recorder's own health — which is part of the answer, not a footnote. A
 * nightly job that stopped three days ago makes every recent figure a floor.
 */
function describeUse(data) {
  const today = describeActivityDay(data?.today);
  const utcDay = dayKey(data?.utcDay) || dayKey(new Date());
  const days = dayRange(shiftDay(utcDay, -(ACTIVITY_DAYS - 1)), utcDay);
  return {
    today,
    daily: fillActivitySeries(data?.daily, days),
    weekly: describeTrend(data?.weekly, "weekStart"),
    monthly: describeTrend(data?.monthly, "monthStart"),
    verses: describeVerses(data?.verses),
    rollup: describeRollup(data?.rollup),
    takenAt: data?.takenAt || null,
    utcDay: dayKey(data?.utcDay),
  };
}

/**
 * The newest accounts — IDENTIFIABLE rows, kept out of the aggregate payload
 * and behind their own authorization (the route requires the same right the
 * Users screen does). Handle, when, and how they signed up; nothing more.
 */
export async function getRecentSignups({ limit = RECENT_SIGNUPS_LIMIT } = {}, model = defaultModel) {
  const rows = await model.readRecentSignups(Math.max(1, Math.min(Number(limit) || RECENT_SIGNUPS_LIMIT, 25)));
  return {
    recent: (rows || []).map((row) => ({
      id: row.id,
      username: row.username || null,
      createdAt: row.created_at || null,
      channel: String(row.created_via || "").trim() || "unknown",
    })),
    takenAt: new Date().toISOString(),
    identifiable: true,
  };
}
