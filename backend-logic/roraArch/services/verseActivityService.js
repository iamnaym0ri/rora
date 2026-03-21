/**
 * Verse Activity Service — Card 1 Profile Display Bar
 *
 * Provides:
 * - Event recording (called from verseEventService + presence hooks)
 * - Activity summary for profile display
 * - Dwell ping rate limiting
 */

import * as verseActivityModel from "../models/verseActivityModel.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

// Rate limit: at most 1 dwell_ping per 60s per user+verse
const DWELL_PING_INTERVAL_MS = 60 * 1000;

// Map verse event types to profile activity event types
const EVENT_TYPE_MAP = {
  enter: "enter_verse",
  return: "enter_verse",
  dwell: "dwell_ping",
  click: "action",
  join: "visit",
};

function normalizeVerseKey(value) {
  return String(value || "").trim().toLowerCase();
}

async function getJoinedVerseSet(userId) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("versetype")
    .eq("user_id", userId)
    .is("deactivated_at", null);

  if (error) {
    logger.error({ err: error, context: "getJoinedVerseSet" }, "Joined verse lookup failed");
    return new Set();
  }

  return new Set(
    (data || [])
      .map((row) => normalizeVerseKey(row?.versetype))
      .filter(Boolean)
  );
}

/**
 * Record a verse activity event for the profile display bar.
 * Called from verseEventService.recordEvent() as a fire-and-forget side-write.
 *
 * @param {number} userId
 * @param {string} verseKey
 * @param {string} sourceEventType - The original verse event type (enter, dwell, click, etc.)
 * @param {string|null} surface
 * @param {object} context
 */
export async function recordProfileActivity(userId, verseKey, sourceEventType, surface = null, context = {}) {
  const mappedType = EVENT_TYPE_MAP[sourceEventType];
  if (!mappedType) return; // Not a profile-relevant event type

  // Rate-limit dwell pings
  if (mappedType === "dwell_ping") {
    const lastPing = await verseActivityModel.getLastDwellPing(userId, verseKey);
    if (lastPing) {
      const elapsed = Date.now() - new Date(lastPing).getTime();
      if (elapsed < DWELL_PING_INTERVAL_MS) return; // Too recent, skip
    }
  }

  await verseActivityModel.insertEvent(userId, verseKey, mappedType, surface, context);
}

/**
 * Record a verse activity event safely (fire-and-forget).
 */
export async function recordProfileActivitySafe(userId, verseKey, sourceEventType, surface = null, context = {}) {
  try {
    await recordProfileActivity(userId, verseKey, sourceEventType, surface, context);
  } catch (err) {
    logger.warn({ err, context: "recordProfileActivitySafe" }, "Profile activity side-write suppressed");
  }
}

/**
 * Get structured verse activity summary for a user's profile.
 *
 * @param {number} userId
 * @param {number} windowHours - Time window (default 24)
 * @returns {Promise<{activeNow: Array, todayTimeline: Array, countsByVerse: Object, lastEventAt: string|null}>}
 */
export async function getUserVerseActivitySummary(userId, windowHours = 24) {
  const [eventsRaw, joinedVerses] = await Promise.all([
    verseActivityModel.getRecentEvents(userId, windowHours),
    getJoinedVerseSet(userId),
  ]);

  if (joinedVerses.size === 0) {
    return {
      activeNow: [],
      todayTimeline: [],
      countsByVerse: {},
      lastEventAt: null,
    };
  }

  const events = (eventsRaw || []).filter((row) => joinedVerses.has(normalizeVerseKey(row?.verse_key)));

  // Active now: verses with activity in last 10 minutes
  const activeNowCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const activeNowMap = {};
  for (const e of events) {
    if (e.created_at >= activeNowCutoff && !activeNowMap[e.verse_key]) {
      activeNowMap[e.verse_key] = { verseKey: e.verse_key, lastActiveAt: e.created_at };
    }
  }

  // Today timeline: all events sorted by recency
  const todayTimeline = events.map((e) => ({
    verseKey: e.verse_key,
    eventType: e.event_type,
    createdAt: e.created_at,
    surface: e.surface,
  }));

  // Counts by verse
  const countsByVerse = {};
  for (const e of events) {
    countsByVerse[e.verse_key] = (countsByVerse[e.verse_key] || 0) + 1;
  }

  // Last event timestamp
  const lastEventAt = events.length > 0 ? events[0].created_at : null;

  return {
    activeNow: Object.values(activeNowMap),
    todayTimeline: todayTimeline.slice(0, 20),
    countsByVerse,
    lastEventAt,
  };
}

/**
 * Build the profile payload shape for Card 1 (new structured format).
 * @param {number} userId
 * @returns {Promise<object>}
 */
export async function getProfileVerseActivity(userId) {
  const summary = await getUserVerseActivitySummary(userId, 24);

  // Also build the legacy-compatible recentActivity array
  const verseGrouped = {};
  for (const [verseKey, count] of Object.entries(summary.countsByVerse)) {
    const lastEvent = summary.todayTimeline.find((e) => e.verseKey === verseKey);
    verseGrouped[verseKey] = {
      verseKey,
      lastEventAt: lastEvent?.createdAt || null,
      eventCount: count,
    };
  }

  return {
    // New structured data
    activeNow: summary.activeNow,
    todayTimeline: summary.todayTimeline,
    countsByVerse: summary.countsByVerse,
    lastEventAt: summary.lastEventAt,
    // Legacy-compatible shape
    recentActivity: Object.values(verseGrouped)
      .sort((a, b) => String(b.lastEventAt || "").localeCompare(String(a.lastEventAt || "")))
      .slice(0, 8),
  };
}
