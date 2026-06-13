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
import {
  groupProfileActivityEvents,
  resolveActivityAggregateGroup,
} from "./analyticsInstanceContext.js";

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

  // SELF-VERSE MVP REPAIR — Phase 6. Aggregate grouping is now instance-native:
  // two self-verses sharing `aesthetic_club` produce two groups (`v:151`,
  // `v:152`) keyed by the Phase 4 `context.verseInstance.verseId` — never one
  // merged `aesthetic_club` bucket. Self-verse events with no instance context
  // (old rows) fall into an explicitly-marked `legacy:aesthetic_club` bucket; no
  // false per-instance identity is invented. Predefined verses keep their
  // (unique) verse_key. See analyticsInstanceContext.groupProfileActivityEvents.
  const { activeNow, countsByVerse, countsByInstance } = groupProfileActivityEvents(events, {
    activeWindowMs: 10 * 60 * 1000,
  });

  // Today timeline: all events sorted by recency. Each row carries its canonical
  // instance context (Phase 4 `context.verseInstance`) plus the Phase 6 instance
  // group key + display name so a card can both re-enter the exact instance and
  // label it by its real name instead of the collapsed `aesthetic_club`.
  const todayTimeline = events.map((e) => {
    const verseInstance = e?.context && typeof e.context === "object" ? e.context.verseInstance : null;
    const navTarget = verseInstance && verseInstance.navTarget ? verseInstance.navTarget : null;
    const { descriptor } = resolveActivityAggregateGroup(e);
    return {
      verseKey: e.verse_key,
      instanceKey: descriptor.instanceKey,
      displayName: descriptor.displayName,
      eventType: e.event_type,
      createdAt: e.created_at,
      surface: e.surface,
      verseId: verseInstance?.verseId ?? descriptor.verseId ?? null,
      slug: verseInstance?.slug ?? descriptor.slug ?? null,
      isSelfVerse: descriptor.isSelfVerse,
      legacy: descriptor.legacy,
      navTarget,
    };
  });

  // Last event timestamp
  const lastEventAt = events.length > 0 ? events[0].created_at : null;

  return {
    activeNow,
    todayTimeline: todayTimeline.slice(0, 20),
    countsByVerse,
    countsByInstance,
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

  // Legacy-compatible recentActivity array, now built from the instance-native
  // aggregate so two self-verses are not merged under `aesthetic_club`. Each row
  // carries the instance display name + verseKey for backward-compatible render.
  const countsByInstance = Array.isArray(summary.countsByInstance) ? summary.countsByInstance : [];
  const recentActivity = countsByInstance
    .map((row) => ({
      verseKey: row.verseKey,
      instanceKey: row.instanceKey,
      displayName: row.displayName,
      verseId: row.verseId ?? null,
      slug: row.slug ?? null,
      lastEventAt: row.lastEventAt || null,
      eventCount: Number(row.count || 0),
    }))
    .sort((a, b) => String(b.lastEventAt || "").localeCompare(String(a.lastEventAt || "")))
    .slice(0, 8);

  return {
    // New structured data
    activeNow: summary.activeNow,
    todayTimeline: summary.todayTimeline,
    countsByVerse: summary.countsByVerse,
    countsByInstance: summary.countsByInstance,
    lastEventAt: summary.lastEventAt,
    // Legacy-compatible shape
    recentActivity,
  };
}
