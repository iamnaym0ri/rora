/**
 * Connector Activity Foundation
 *
 * Defines contracts for external service connectors (Spotify, gaming, social).
 * This is foundation-only: data contracts, storage prep, and placeholder strategy.
 * Full integrations are deferred.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

// --- Connector Types ---

export const CONNECTOR_TYPES = {
  SPOTIFY: "spotify",
  GAMING: "gaming",
  SOCIAL: "social",
  CUSTOM: "custom",
};

/**
 * Known connector definitions with display metadata.
 * The UI pass will use this to render connector widgets and settings.
 */
export const CONNECTOR_CATALOG = {
  spotify: {
    type: CONNECTOR_TYPES.SPOTIFY,
    key: "spotify",
    displayName: "Spotify",
    icon: "Music",
    description: "Share what you're listening to",
    activityTypes: ["now_playing", "recently_played", "top_tracks"],
    status: "planned", // "planned" | "available" | "deprecated"
  },
  steam: {
    type: CONNECTOR_TYPES.GAMING,
    key: "steam",
    displayName: "Steam",
    icon: "Gamepad2",
    description: "Show your gaming activity",
    activityTypes: ["now_playing", "recently_played", "achievements"],
    status: "planned",
  },
  discord: {
    type: CONNECTOR_TYPES.SOCIAL,
    key: "discord",
    displayName: "Discord",
    icon: "MessageSquare",
    description: "Link your Discord presence",
    activityTypes: ["status", "activity"],
    status: "planned",
  },
};

// --- Connector Linkage Operations ---

/**
 * Link a connector account.
 */
export async function linkConnector(userId, { connectorType, connectorKey, displayName, externalUsername, metadata }) {
  const { data, error } = await supabase
    .from("user_connectors")
    .upsert(
      {
        user_id: userId,
        connector_type: connectorType,
        connector_key: connectorKey,
        display_name: displayName || CONNECTOR_CATALOG[connectorKey]?.displayName || connectorKey,
        external_username: externalUsername || null,
        linked_at: new Date().toISOString(),
        status: "linked",
        metadata: metadata || {},
      },
      { onConflict: "user_id,connector_type,connector_key" }
    );

  if (error) {
    logger.error({ err: error, context: "linkConnector" }, "Failed to link connector");
    throw error;
  }
  return data;
}

/**
 * Unlink (revoke) a connector.
 */
export async function unlinkConnector(userId, connectorType, connectorKey) {
  const { error } = await supabase
    .from("user_connectors")
    .update({ status: "revoked" })
    .eq("user_id", userId)
    .eq("connector_type", connectorType)
    .eq("connector_key", connectorKey);

  if (error) {
    logger.error({ err: error, context: "unlinkConnector" }, "Failed to unlink connector");
    throw error;
  }
}

/**
 * Get all linked connectors for a user.
 */
export async function getUserConnectors(userId) {
  const { data, error } = await supabase
    .from("user_connectors")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "linked")
    .order("linked_at", { ascending: false });

  if (error) {
    logger.error({ err: error, context: "getUserConnectors" }, "Failed to load user connectors");
    return [];
  }
  return data || [];
}

// --- Connector Activity Operations ---

/**
 * Record a connector activity event.
 * Called by connector sync workers / webhooks.
 */
export async function recordActivity(userId, { connectorType, connectorKey, activityType, summary, detail }) {
  const { error } = await supabase
    .from("connector_activity")
    .insert({
      user_id: userId,
      connector_type: connectorType,
      connector_key: connectorKey,
      activity_type: activityType,
      summary: summary || null,
      detail: detail || {},
      occurred_at: new Date().toISOString(),
    });

  if (error) logger.error({ err: error, context: "recordActivity" }, "Failed to record connector activity");
}

/**
 * Get recent connector activity for a user (for profile widget).
 * @param {number} userId
 * @param {number} limit
 */
export async function getRecentActivity(userId, limit = 10) {
  const { data, error } = await supabase
    .from("connector_activity")
    .select("*")
    .eq("user_id", userId)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "getRecentActivity" }, "Failed to load recent connector activity");
    return [];
  }
  return data || [];
}

/**
 * Build activity summary slots for profile display.
 * Groups recent activity by connector for widget rendering.
 */
export function buildActivitySlots(activities) {
  const slots = {};
  for (const act of activities) {
    const key = `${act.connector_type}:${act.connector_key}`;
    if (!slots[key]) {
      slots[key] = {
        connectorType: act.connector_type,
        connectorKey: act.connector_key,
        latest: null,
        count: 0,
      };
    }
    slots[key].count++;
    if (!slots[key].latest || new Date(act.occurred_at) > new Date(slots[key].latest.occurredAt)) {
      slots[key].latest = {
        activityType: act.activity_type,
        summary: act.summary,
        occurredAt: act.occurred_at,
      };
    }
  }
  return Object.values(slots);
}
