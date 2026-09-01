/**
 * Friend Activity Model — Data access for friend_activity_events
 *
 * Fan-out on write: when a user does something visible to friends,
 * backend writes one row per friend who should see it.
 * All writes use service_role. Reads are server-side for API;
 * client-side realtime reads go through RLS (friend_user_id = viewer).
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { emitProfileActivityChanged } from "../../realtimeArch/realtimeEmit.js";

/**
 * Insert a batch of friend activity events (fan-out).
 * @param {Array<{friendUserId: number, actorUserId: number, eventType: string, payload: object}>} rows
 */
export async function insertFanout(rows) {
  if (!rows || rows.length === 0) return;

  const mapped = rows.map((r) => ({
    friend_user_id: r.friendUserId,
    actor_user_id: r.actorUserId,
    event_type: r.eventType,
    payload: r.payload || {},
  }));

  const { error } = await supabase
    .from("friend_activity_events")
    .insert(mapped);

  if (error) {
    logger.error({ err: error, context: "insertFanout" }, "Friend activity fan-out insert failed");
    // Non-critical: don't throw, just log
    return;
  }

  // One self-scoped doorbell per durable recipient row. The insert above is a
  // single atomic batch, so none are emitted when the write fails.
  for (const row of mapped) {
    emitProfileActivityChanged(row.friend_user_id);
  }
}

/**
 * Get recent friend activity events for a viewer.
 * @param {number} viewerUserId - The user viewing their friends' activity
 * @param {number} limit
 * @param {string[]|null} eventTypes - Optional event-type filter
 * @returns {Promise<Array>}
 */
export async function getRecentForViewer(viewerUserId, limit = 20, eventTypes = null) {
  let query = supabase
    .from("friend_activity_events")
    .select("id, actor_user_id, event_type, payload, created_at")
    .eq("friend_user_id", viewerUserId);

  if (Array.isArray(eventTypes) && eventTypes.length > 0) {
    query = query.in("event_type", eventTypes);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "getRecentForViewer" }, "Failed to load recent friend activity");
    return [];
  }
  return data || [];
}
