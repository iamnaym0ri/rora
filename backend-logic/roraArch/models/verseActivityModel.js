/**
 * Verse Activity Model — Data access for user_verse_activity_events
 *
 * Provides insert + query operations for the profile display bar Card 1.
 * All writes use service_role (bypass RLS). Reads here are server-side
 * (also service_role); client-side realtime reads go through RLS.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { emitProfileActivityChanged } from "../../realtimeArch/realtimeEmit.js";

/**
 * Insert a verse activity event for profile display.
 * @param {number} userId
 * @param {string} verseKey
 * @param {string} eventType - enter_verse | leave_verse | dwell_ping | action | visit
 * @param {string|null} surface
 * @param {object} context
 */
export async function insertEvent(userId, verseKey, eventType, surface = null, context = {}) {
  const { error } = await supabase
    .from("user_verse_activity_events")
    .insert({
      user_id: userId,
      verse_key: verseKey,
      event_type: eventType,
      surface: surface || null,
      context: context || {},
    });

  if (error) {
    logger.error({ err: error, context: "insertEvent" }, "Verse activity insert failed");
    throw error;
  }

  // The row belongs to the acting account's own activity surface. Realtime is
  // only a doorbell; the browser rereads the privacy-filtered HTTP projection.
  emitProfileActivityChanged(userId);
}

/**
 * Get recent verse activity events for a user within a time window.
 * @param {number} userId
 * @param {number} windowHours - How far back to look (default 24)
 * @param {number} limit - Max events to return
 * @returns {Promise<Array>}
 */
export async function getRecentEvents(userId, windowHours = 24, limit = 50) {
  const since = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("user_verse_activity_events")
    .select("id, verse_key, event_type, surface, context, created_at")
    .eq("user_id", userId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "getRecentEvents" }, "Failed to load recent verse activity");
    return [];
  }
  return data || [];
}

/**
 * Get the latest dwell_ping timestamp per user+verse to enforce rate limiting.
 * @param {number} userId
 * @param {string} verseKey
 * @returns {Promise<string|null>} ISO timestamp of last dwell_ping or null
 */
export async function getLastDwellPing(userId, verseKey) {
  const { data, error } = await supabase
    .from("user_verse_activity_events")
    .select("created_at")
    .eq("user_id", userId)
    .eq("verse_key", verseKey)
    .eq("event_type", "dwell_ping")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return null;
  return data?.created_at || null;
}
