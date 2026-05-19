/**
 * Friend Activity Service — Card 3 Profile Display Bar
 *
 * Fan-out on write pattern:
 * When a user performs a visible action, this service writes one row
 * per eligible friend (privacy + block filtered at write time).
 *
 * Provides:
 * - Fan-out event emission (called from hook points)
 * - Activity stream read for profile display
 */

import * as friendActivityModel from "../models/friendActivityModel.js";
import * as blockModel from "../models/blockModel.js";
import { supabase } from "../../shared/db.js";
import { DEFAULT_PRIVACY } from "../contracts/profilePrivacy.js";
import { logger } from "../../shared/logger.js";

/**
 * Get the friend IDs for a user.
 * @param {number} userId
 * @returns {Promise<number[]>}
 */
async function getFriendIds(userId) {
  const { data, error } = await supabase
    .from("friends")
    .select("friend_id")
    .eq("user_id", userId);

  if (error) return [];
  return (data || []).map((r) => Number(r.friend_id)).filter(Number.isFinite);
}

/**
 * Get eligible viewers for a friend activity fan-out.
 * Filters by: friendship, privacy settings, block relationships.
 *
 * @param {number} actorUserId - The user performing the action
 * @returns {Promise<number[]>} - Array of user IDs who should receive the event
 */
async function getEligibleViewers(actorUserId) {
  const [friendIds, blockedIds, actorProfile] = await Promise.all([
    getFriendIds(actorUserId),
    blockModel.getBidirectionalBlockedIds(actorUserId),
    supabase
      .from("user_profiles")
      .select("privacy_settings")
      .eq("user_id", actorUserId)
      .maybeSingle()
      .then((r) => r.data),
  ]);

  if (friendIds.length === 0) return [];

  // Check actor's privacy: friends_activity_visibility
  const privacy = actorProfile?.privacy_settings || DEFAULT_PRIVACY;
  const visibility = privacy.friends_activity_visibility || DEFAULT_PRIVACY.friends_activity_visibility;

  // If actor has set visibility to "self" or "hidden", no fan-out
  if (visibility === "self" || visibility === "hidden") return [];

  // Filter out blocked users
  const blockedSet = new Set(blockedIds);
  return friendIds.filter((id) => !blockedSet.has(id));
}

/**
 * Fetch actor identity for payload enrichment.
 * Returns { userId, username, displayName, pfp, profileVisibility }.
 */
async function fetchActorIdentity(actorUserId) {
  try {
    // user_profiles has no `profile_visibility` column — visibility lives in
    // privacy_settings.profileVisibility (see migration 001). The previous
    // select hit a Postgres error and silently fell through to the catch
    // fallback, so every actor identity was the "Unknown" placeholder.
    const [{ data: user }, { data: profile }] = await Promise.all([
      supabase.from("rora").select("id, username, name").eq("id", actorUserId).maybeSingle(),
      supabase.from("user_profiles").select("profile_picture, privacy_settings").eq("user_id", actorUserId).maybeSingle(),
    ]);

    return {
      userId: actorUserId,
      username: user?.username || "Unknown",
      displayName: user?.name || user?.username || "Unknown",
      pfp: profile?.profile_picture || null,
      profileVisibility: profile?.privacy_settings?.profileVisibility || "public",
    };
  } catch {
    return {
      userId: actorUserId,
      username: "Unknown",
      displayName: "Unknown",
      pfp: null,
      profileVisibility: "public",
    };
  }
}

/**
 * Emit a friend activity event with fan-out.
 * Privacy + block filtering happens here at write time.
 * Actor identity is embedded in the payload so realtime records are render-ready.
 *
 * @param {number} actorUserId
 * @param {string} eventType - friend_entered_verse | friend_posted_main_content | friend_updated_profile | friend_joined_verse
 * @param {object} payload - Event-specific data
 */
export async function emitFriendActivity(actorUserId, eventType, payload = {}) {
  try {
    const [eligibleViewers, actorIdentity] = await Promise.all([
      getEligibleViewers(actorUserId),
      fetchActorIdentity(actorUserId),
    ]);
    if (eligibleViewers.length === 0) return;

    // Enrich payload with actor identity + pre-computed display strings
    const enrichedPayload = {
      ...payload,
      actor: actorIdentity,
      action: eventTypeToAction(eventType),
      detail: eventTypeToDetail(eventType, payload),
    };

    const rows = eligibleViewers.map((friendUserId) => ({
      friendUserId,
      actorUserId,
      eventType,
      payload: enrichedPayload,
    }));

    await friendActivityModel.insertFanout(rows);
  } catch (err) {
    // Fire-and-forget: log but don't throw
    logger.warn({ err, context: "emitFriendActivity" }, "Friend activity fan-out suppressed");
  }
}

// ─── Convenience emitters for specific hook points ──────────────────

/**
 * Emit when user enters a verse.
 *
 * Callers should pass `verseId` + `slug` whenever they have them — for
 * self-verses sharing a template_key (e.g. channel_hub topic verses) the
 * verseKey alone collapses every instance onto one URL, so consumers of
 * the activity feed can't route back to the exact instance the friend
 * actually entered. Both extra fields are optional to keep predefined
 * verses working unchanged.
 *
 * @param {number} userId
 * @param {string} verseKey
 * @param {{verseId?: number|null, slug?: string|null, defaultSurface?: string|null, isPredefined?: boolean}} [extra]
 */
export function emitEnteredVerse(userId, verseKey, extra = {}) {
  const payload = { verseKey };
  if (extra && typeof extra === "object") {
    if (extra.verseId != null) payload.verseId = Number(extra.verseId) || null;
    if (extra.slug) payload.slug = String(extra.slug);
    if (extra.defaultSurface) payload.defaultSurface = String(extra.defaultSurface);
    if (extra.isPredefined != null) payload.isPredefined = extra.isPredefined === true;
  }
  return emitFriendActivity(userId, "friend_entered_verse", payload);
}

/**
 * Emit when user posts main content (post or tweet).
 * @param {number} userId
 * @param {number} postId
 * @param {string} postType - "post" | "tweet"
 */
export function emitPostedMainContent(userId, postId, postType) {
  return emitFriendActivity(userId, "friend_posted_main_content", { postId, postType });
}

/**
 * Emit when user updates their profile (pfp, bio, banner).
 * @param {number} userId
 * @param {string[]} changedFields - e.g. ["pfp", "bio", "banner"]
 */
export function emitUpdatedProfile(userId, changedFields) {
  return emitFriendActivity(userId, "friend_updated_profile", { changedFields });
}

/**
 * Emit when user joins a new verse.
 *
 * Same instance-aware payload extension as `emitEnteredVerse` — pass
 * verseId/slug when available so the activity feed can route to the
 * correct self-verse instance instead of collapsing onto a shared
 * template_key URL.
 *
 * @param {number} userId
 * @param {string} verseKey
 * @param {{verseId?: number|null, slug?: string|null, defaultSurface?: string|null, isPredefined?: boolean}} [extra]
 */
export function emitJoinedVerse(userId, verseKey, extra = {}) {
  const payload = { verseKey };
  if (extra && typeof extra === "object") {
    if (extra.verseId != null) payload.verseId = Number(extra.verseId) || null;
    if (extra.slug) payload.slug = String(extra.slug);
    if (extra.defaultSurface) payload.defaultSurface = String(extra.defaultSurface);
    if (extra.isPredefined != null) payload.isPredefined = extra.isPredefined === true;
  }
  return emitFriendActivity(userId, "friend_joined_verse", payload);
}

// ─── Read API ───────────────────────────────────────────────────────

/**
 * Get the friend activity stream for a viewer's profile display.
 * Prefers embedded actor identity from payload (V1.1+).
 * Falls back to DB lookup for older rows missing payload.actor.
 *
 * @param {number} viewerUserId
 * @param {number} limit
 * @returns {Promise<{recentActivity: Array}>}
 */
export async function getFriendActivityStream(viewerUserId, limit = 20) {
  const events = await friendActivityModel.getRecentForViewer(viewerUserId, limit);
  if (events.length === 0) return { recentActivity: [] };

  // Identify events that need DB-based actor enrichment (legacy rows without payload.actor)
  const needsEnrichment = events.filter((e) => !e.payload?.actor?.username);
  let actorMap = {};

  if (needsEnrichment.length > 0) {
    const actorIds = [...new Set(needsEnrichment.map((e) => e.actor_user_id))];
    const [{ data: users }, { data: profiles }] = await Promise.all([
      supabase.from("rora").select("id, username, name").in("id", actorIds),
      supabase.from("user_profiles").select("user_id, profile_picture").in("user_id", actorIds),
    ]);
    const userMap = Object.fromEntries((users || []).map((u) => [Number(u.id), u]));
    const pfpMap = Object.fromEntries((profiles || []).map((p) => [Number(p.user_id), p.profile_picture]));
    for (const id of actorIds) {
      actorMap[id] = {
        userId: id,
        username: userMap[id]?.username || "Unknown",
        displayName: userMap[id]?.name || userMap[id]?.username || "Unknown",
        pfp: pfpMap[id] || null,
      };
    }
  }

  const recentActivity = events.map((e) => {
    // Prefer embedded actor from payload (V1.1+), fall back to DB lookup
    const embeddedActor = e.payload?.actor;
    const fallbackActor = actorMap[e.actor_user_id];
    const actor = embeddedActor || fallbackActor || {};

    return {
      actorUserId: e.actor_user_id,
      username: actor.username || "Unknown",
      displayName: actor.displayName || actor.username || "Unknown",
      avatar: actor.pfp || null,
      eventType: e.event_type,
      action: e.payload?.action || eventTypeToAction(e.event_type),
      detail: e.payload?.detail || eventTypeToDetail(e.event_type, e.payload),
      payload: e.payload,
      occurredAt: e.created_at,
    };
  });

  return { recentActivity };
}

/**
 * Map event type to human-readable action.
 */
function eventTypeToAction(eventType) {
  switch (eventType) {
    case "friend_entered_verse": return "entered a verse";
    case "friend_posted_main_content": return "posted on Main";
    case "friend_updated_profile": return "updated their profile";
    case "friend_joined_verse": return "joined a verse";
    default: return "did something";
  }
}

/**
 * Map event type + payload to human-readable detail string.
 */
function eventTypeToDetail(eventType, payload = {}) {
  switch (eventType) {
    case "friend_entered_verse": return payload.verseKey ? `Entered ${payload.verseKey}` : "Entered a verse";
    case "friend_posted_main_content": return payload.postType === "tweet" ? "Shared a tweet" : "Shared a post";
    case "friend_updated_profile": {
      const fields = payload.changedFields || [];
      return fields.length > 0 ? `Updated ${fields.join(", ")}` : "Updated profile";
    }
    case "friend_joined_verse": return payload.verseKey ? `Joined ${payload.verseKey}` : "Joined a verse";
    default: return "";
  }
}
