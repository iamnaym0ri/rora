import { filterPostReferences } from "./mainPostAccess.js";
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
import * as presenceContract from "../contracts/presenceContract.js";
import {
  canViewAtVisibility,
  getEffectiveProfileVisibility,
  resolveProfileVisibility,
} from "../contracts/profileVisibility.js";
import { supabase } from "../../shared/db.js";
import {
  canViewActivityRule,
  resolveProfileActivityPrivacy,
} from "../contracts/activityPrivacy.js";
import { logger } from "../../shared/logger.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";

const VERSE_FRIEND_ACTIVITY_TYPES = new Set([
  "friend_entered_verse",
  "friend_joined_verse",
  "friend_created_verse",
]);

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
  const [friendIds, blockedIds, actorProfileResult, actorSettingsResult] = await Promise.all([
    getFriendIds(actorUserId),
    blockModel.getBidirectionalBlockedIds(actorUserId),
    supabase
      .from("user_profiles")
      .select("privacy_settings")
      .eq("user_id", actorUserId)
      .maybeSingle(),
    supabase
      .from("rora_main_settings")
      .select("settings")
      .eq("user_id", actorUserId)
      .maybeSingle(),
  ]);

  if (friendIds.length === 0) return [];

  if (actorProfileResult.error || actorSettingsResult.error) return [];
  const profileVisibility = resolveProfileVisibility({
    mainSettings: actorSettingsResult.data?.settings || {},
    legacyPrivacy: actorProfileResult.data?.privacy_settings || {},
  });
  if (!canViewAtVisibility({ visibility: profileVisibility, isFriend: true })) return [];
  const privacy = resolveProfileActivityPrivacy({
    mainSettings: actorSettingsResult.data?.settings || {},
    legacyPrivacy: actorProfileResult.data?.privacy_settings || {},
  });

  // Filter out blocked users
  const blockedSet = new Set(blockedIds);
  return friendIds.filter((id) => (
    !blockedSet.has(id)
    && canViewActivityRule({
      ownerUserId: actorUserId,
      viewerUserId: id,
      viewerRelation: "friend",
      rule: privacy.verse,
    })
  ));
}

/**
 * Fetch actor identity for payload enrichment.
 * Returns { userId, username, displayName, pfp, profileVisibility }.
 */
async function fetchActorIdentity(actorUserId) {
  try {
    // user_profiles has no `profile_visibility` column. The previous select hit
    // a Postgres error and silently fell through to the catch fallback, so
    // every actor identity was the "Unknown" placeholder. The row's own
    // visibility key is only a legacy fallback — the resolver below owns the
    // precedence.
    const [{ data: user }, { data: profile }] = await Promise.all([
      supabase.from("rora").select("id, username, name").eq("id", actorUserId).maybeSingle(),
      supabase.from("user_profiles").select("profile_picture, privacy_settings").eq("user_id", actorUserId).maybeSingle(),
    ]);

    return {
      userId: actorUserId,
      username: user?.username || "Unknown",
      displayName: user?.name || user?.username || "Unknown",
      pfp: profile?.profile_picture || null,
      // The profile row's own key is a legacy fallback that is absent on every
      // live row — the authority is `rora_main_settings`. Reading the row alone
      // reported "public" for a user who had chosen otherwise in Settings.
      profileVisibility: await getEffectiveProfileVisibility(
        actorUserId,
        profile?.privacy_settings || {},
      ),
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
 * @param {string} eventType - friend_entered_verse | friend_joined_verse | friend_created_verse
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
    if (extra.verseName) payload.verseName = String(extra.verseName);
    if (extra.recipeKey) payload.recipeKey = String(extra.recipeKey);
    if (extra.visibility) payload.visibility = String(extra.visibility);
  }
  return unlessOutreachDraft(userId, payload, () => emitFriendActivity(userId, "friend_entered_verse", payload));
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
    if (extra.verseName) payload.verseName = String(extra.verseName);
    if (extra.recipeKey) payload.recipeKey = String(extra.recipeKey);
    if (extra.visibility) payload.visibility = String(extra.visibility);
  }
  return unlessOutreachDraft(userId, payload, () => emitFriendActivity(userId, "friend_joined_verse", payload));
}

/**
 * Emit when a user publishes a newly created self-Verse. Verses are the Main
 * profile content model, so this replaces the old "posted on Main" signal.
 */
export function emitCreatedVerse(userId, verse = {}) {
  const visibility = String(verse.visibility || "invite_only").trim().toLowerCase();
  const coordinates = {
    verseId: Number(verse.verseId || verse.verse_id) || null,
    slug: String(verse.slug || "").trim() || null,
  };
  return unlessOutreachDraft(userId, coordinates, () => emitFriendActivity(userId, "friend_created_verse", {
    verseKey: String(verse.templateKey || verse.template_key || "aesthetic_club").trim().toLowerCase(),
    verseId: Number(verse.verseId || verse.verse_id) || null,
    slug: String(verse.slug || "").trim() || null,
    verseName: String(verse.name || verse.slug || "New Verse").trim(),
    recipeKey: String(verse.recipeKey || "").trim() || null,
    defaultSurface: String(verse.defaultSurface || "").trim() || null,
    visibility,
    isPredefined: false,
    profileAudience: visibility === "public" ? "public" : "friends",
  }));
}

/**
 * Track A / A2a (R3) — an outreach draft announces nothing to friends. Its
 * creation, and the operator entering it, would otherwise fan out a
 * "created / entered a Verse" row plus a realtime ping to every friend. The
 * check is direct and uncached, because a draft is reserved moments before
 * its Verse is created; with the feature flag off it makes no query.
 */
async function unlessOutreachDraft(userId, { verseId = null, slug = null } = {}, emit) {
  if (await outreachDraftGuard.isDraftVerse({ verseId, slug, ownerId: userId })) return null;
  return emit();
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
export async function getFriendActivityStream(profileOwnerUserId, options = 20) {
  const legacyCall = typeof options === "number";
  const viewerUserId = legacyCall
    ? profileOwnerUserId
    : Object.prototype.hasOwnProperty.call(options || {}, "viewerUserId")
      ? options.viewerUserId
      : profileOwnerUserId;
  const limit = Math.max(1, Math.min(Number(legacyCall ? options : options?.limit) || 20, 50));
  const [eventsRaw, ownerFriendIds] = await Promise.all([
    friendActivityModel.getRecentForViewer(
      profileOwnerUserId,
      Math.min(limit * 3, 100),
      [...VERSE_FRIEND_ACTIVITY_TYPES],
    ),
    getFriendIds(profileOwnerUserId),
  ]);
  // Rora Main no longer has a post/tweet activity model. Historical fan-out
  // rows may still contain those legacy event types, but the profile window is
  // now intentionally Verse-native and must not resurrect removed Main posts.
  const eventsForVerseSystem = eventsRaw.filter((event) => VERSE_FRIEND_ACTIVITY_TYPES.has(event.event_type));
  if (eventsForVerseSystem.length === 0) return { recentActivity: [], totalFriendCount: ownerFriendIds.length };

  const actorIds = [...new Set(eventsForVerseSystem.map((event) => Number(event.actor_user_id)).filter(Number.isInteger))];
  const viewerId = Number(viewerUserId);
  const [settingsResult, profilesResult, friendshipsResult, blockedIds] = await Promise.all([
    supabase.from("rora_main_settings").select("user_id, settings").in("user_id", actorIds),
    supabase.from("user_profiles").select("user_id, privacy_settings").in("user_id", actorIds),
    Number.isInteger(viewerId) && viewerId > 0
      ? supabase.from("friends").select("user_id").in("user_id", actorIds).eq("friend_id", viewerId)
      : Promise.resolve({ data: [], error: null }),
    Number.isInteger(viewerId) && viewerId > 0
      ? blockModel.getBidirectionalBlockedIds(viewerId).catch(() => actorIds)
      : Promise.resolve([]),
  ]);

  if (settingsResult.error || profilesResult.error || friendshipsResult.error) {
    logger.warn(
      { context: "friendActivity.readPrivacy", profileOwnerUserId },
      "Friend activity privacy read failed closed",
    );
  }
  const settingsByActor = new Map((settingsResult.data || []).map((row) => [Number(row.user_id), row.settings || {}]));
  const profilesByActor = new Map((profilesResult.data || []).map((row) => [Number(row.user_id), row.privacy_settings || {}]));
  const viewerFriendActorIds = new Set((friendshipsResult.data || []).map((row) => Number(row.user_id)));
  const blockedSet = new Set(blockedIds || []);

  let events = eventsForVerseSystem.filter((event) => {
    const actorUserId = Number(event.actor_user_id);
    if (!Number.isInteger(actorUserId) || blockedSet.has(actorUserId)) return false;
    if (actorUserId === viewerId) return true;
    if (settingsResult.error || profilesResult.error || friendshipsResult.error) return false;
    const isFriend = viewerFriendActorIds.has(actorUserId);
    const profileVisibility = resolveProfileVisibility({
      mainSettings: settingsByActor.get(actorUserId) || {},
      legacyPrivacy: profilesByActor.get(actorUserId) || {},
    });
    if (!canViewAtVisibility({ visibility: profileVisibility, isFriend })) return false;
    const privacy = resolveProfileActivityPrivacy({
      mainSettings: settingsByActor.get(actorUserId) || {},
      legacyPrivacy: profilesByActor.get(actorUserId) || {},
    });
    return canViewActivityRule({
      ownerUserId: actorUserId,
      viewerUserId: Number.isInteger(viewerId) ? viewerId : null,
      viewerRelation: isFriend ? "friend" : "outsider",
      rule: privacy.verse,
    });
  });

  events = await filterVerseEventAccess(events, {
    viewerUserId: Number.isInteger(viewerId) && viewerId > 0 ? viewerId : null,
    viewerFriendActorIds,
  });
  events = await filterPostReferences(events, viewerId, event =>
    event.event_type === 'friend_posted_main_content' ? event.payload?.postId || -1 : null);
  events = events.slice(0, limit);
  if (events.length === 0) return { recentActivity: [], totalFriendCount: ownerFriendIds.length };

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

  const visibleActorIds = [...new Set(events.map((event) => Number(event.actor_user_id)).filter(Number.isInteger))];
  const presenceMap = await presenceContract.getPresenceBatch(visibleActorIds, Number.isInteger(viewerId) ? viewerId : null);

  const recentActivity = events.map((e) => {
    // Prefer embedded actor from payload (V1.1+), fall back to DB lookup
    const embeddedActor = e.payload?.actor;
    const fallbackActor = actorMap[e.actor_user_id];
    const actor = embeddedActor || fallbackActor || {};

    return {
      id: e.id,
      actorUserId: e.actor_user_id,
      username: actor.username || "Unknown",
      displayName: actor.displayName || actor.username || "Unknown",
      avatar: actor.pfp || null,
      eventType: e.event_type,
      action: e.payload?.action || eventTypeToAction(e.event_type),
      detail: e.payload?.detail || eventTypeToDetail(e.event_type, e.payload),
      payload: e.payload,
      occurredAt: e.created_at,
      presenceStatus: presenceMap.get(Number(e.actor_user_id))?.status || "offline",
      presenceLastActiveAt: presenceMap.get(Number(e.actor_user_id))?.lastActiveAt || null,
    };
  });

  return projectMediaDeep({ recentActivity, totalFriendCount: ownerFriendIds.length });
}

async function filterVerseEventAccess(events, { viewerUserId, viewerFriendActorIds }) {
  const verseEvents = (events || []).filter((event) => (
    ["friend_entered_verse", "friend_joined_verse", "friend_created_verse"].includes(event.event_type)
  ));
  const verseIds = [...new Set(verseEvents.map((event) => Number(event.payload?.verseId)).filter((id) => Number.isInteger(id) && id > 0))];
  if (verseIds.length === 0) return events;

  const [versesResult, membershipsResult] = await Promise.all([
    supabase
      .from("verses")
      .select("verse_id, owner_user_id, visibility, status, publication:profile_verse_publications(audience,status)")
      .in("verse_id", verseIds),
    viewerUserId
      ? supabase
          .from("verse_memberships")
          .select("verse_id")
          .eq("user_id", viewerUserId)
          .eq("status", "active")
          .in("verse_id", verseIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (versesResult.error || membershipsResult.error) return (events || []).filter((event) => !verseEvents.includes(event));

  // Track A / A2a (R3) — LOAD-BEARING: drop outreach drafts before any event
  // is judged, so an event naming one finds no Verse and is withheld.
  const listedVerseRows = await outreachDraftGuard.filterRows(versesResult.data || [], {
    idKey: "verse_id", slugKey: null, ownerKey: "owner_user_id",
  });
  const verseById = new Map(listedVerseRows.map((row) => [Number(row.verse_id), row]));
  const membershipIds = new Set((membershipsResult.data || []).map((row) => Number(row.verse_id)));
  const ownerIds = [...new Set((versesResult.data || []).map((row) => Number(row.owner_user_id)).filter((id) => Number.isInteger(id) && id > 0))];
  let friendOwnerIds = new Set();
  if (viewerUserId && ownerIds.length > 0) {
    const { data } = await supabase
      .from("friends")
      .select("user_id")
      .in("user_id", ownerIds)
      .eq("friend_id", viewerUserId);
    friendOwnerIds = new Set((data || []).map((row) => Number(row.user_id)));
  }

  return (events || []).filter((event) => {
    if (!["friend_entered_verse", "friend_joined_verse", "friend_created_verse"].includes(event.event_type)) return true;
    if (event.payload?.isPredefined === true || !event.payload?.verseId) return true;
    const verseId = Number(event.payload.verseId);
    const verse = verseById.get(verseId);
    if (!verse || verse.status !== "active") return false;
    const publication = Array.isArray(verse.publication) ? verse.publication[0] : verse.publication;
    if (event.event_type === "friend_created_verse") {
      // Creation is the Profile-post event, so its current publication is the
      // authority. An archived/removed card must disappear from Friends
      // Activity too; an old fan-out payload cannot keep republishing it.
      if (publication && publication.status !== "published") return false;
      const audience = publication?.status === "published"
        ? String(publication.audience || "self").toLowerCase()
        : (verse.visibility === "public" ? "public" : "friends");
      if (audience === "public") return true;
      return audience === "friends" && viewerFriendActorIds.has(Number(event.actor_user_id));
    }
    const audience = publication?.status === "published" ? String(publication.audience || "").toLowerCase() : "";
    // MAIN-B5 C5-2.09: the owner entering or joining their own Verse would tie
    // it to them; shown only to someone inside its profile post's audience
    // (the anonymity rule), whatever else they may see of the Verse.
    if (Number(event.actor_user_id) === Number(verse.owner_user_id) && Number(verse.owner_user_id) !== viewerUserId) {
      return audience === "public" || (audience === "friends" && viewerFriendActorIds.has(Number(event.actor_user_id)));
    }
    if (viewerUserId && (Number(verse.owner_user_id) === viewerUserId || membershipIds.has(verseId))) return true;
    return verse.visibility === "public"
      || audience === "public"
      || (audience === "friends" && friendOwnerIds.has(Number(verse.owner_user_id)));
  });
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
    case "friend_created_verse": return "created a new Verse";
    default: return "did something";
  }
}

/**
 * Map event type + payload to human-readable detail string.
 */
function eventTypeToDetail(eventType, payload = {}) {
  switch (eventType) {
    case "friend_entered_verse": return payload.verseName ? `Entered ${payload.verseName}` : (payload.verseKey ? `Entered ${payload.verseKey}` : "Entered a verse");
    case "friend_posted_main_content": return payload.postType === "tweet" ? "Shared a tweet" : "Shared a post";
    case "friend_updated_profile": {
      const fields = payload.changedFields || [];
      return fields.length > 0 ? `Updated ${fields.join(", ")}` : "Updated profile";
    }
    case "friend_joined_verse": return payload.verseName ? `Joined ${payload.verseName}` : (payload.verseKey ? `Joined ${payload.verseKey}` : "Joined a verse");
    case "friend_created_verse": return payload.verseName ? `Published ${payload.verseName}` : "Published a new Verse";
    default: return "";
  }
}
