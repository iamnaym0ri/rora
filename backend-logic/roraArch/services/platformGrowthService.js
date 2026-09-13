// PLATFORM GROWTH — one payload for the screen.
//
// Composed from three reads taken at the same moment, so the headline figures,
// the chart and the recent list describe one instant rather than three. The
// model is injectable for tests; nothing here touches the database directly.

import {
  DEFAULT_RANGE_DAYS, GROWTH_AVAILABILITY_NOTE, MAX_RANGE_DAYS, RECENT_SIGNUPS_LIMIT, SESSION_WINDOW_DAYS,
  dayKey, dayRange, describeChannels, describeGrowthSeries, fillGrowthSeries, percentChange, shiftDay, toCount,
} from "../contracts/platformGrowth.js";
import * as defaultModel from "../models/platformGrowthModel.js";

export async function getPlatformGrowth({ from = null, to = null } = {}, model = defaultModel) {
  const end = dayKey(to) || dayKey(new Date());
  const start = dayKey(from) || shiftDay(end, -(DEFAULT_RANGE_DAYS - 1));
  const days = dayRange(start, end);
  if (!days.length || days.length > MAX_RANGE_DAYS) {
    throw Object.assign(new Error(`Use a valid range of at most ${MAX_RANGE_DAYS} days.`), { status: 400, code: "invalid_range" });
  }

  const [rows, summary, baseline] = await Promise.all([
    model.readGrowthSeries(start, end),
    model.readGrowthSummary(),
    model.readGrowthBaseline(),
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
    takenAt: summary?.takenAt || new Date().toISOString(),
    utcDay: summary?.utcDay || end,
    availability: {
      source: "accounts",
      computedOnRead: true,
      cadence: "on_read",
      liveTopic: "growth",
      activityIsEstimate: true,
      note: GROWTH_AVAILABILITY_NOTE,
    },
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
