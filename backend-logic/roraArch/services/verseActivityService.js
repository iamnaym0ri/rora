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
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import * as presenceContract from "../contracts/presenceContract.js";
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

function positiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function displayNameFromVerse(row = {}) {
  return String(
    row?.compiledName
    || row?.builder_config?.name
    || row?.slug
    || "Verse"
  ).trim();
}

function enrichDescriptor(descriptor = {}, verseById = new Map()) {
  const verseId = positiveInt(descriptor?.verseId);
  const verse = verseId ? verseById.get(verseId) : null;
  if (!verse) return descriptor;
  return {
    ...descriptor,
    displayName: displayNameFromVerse(verse),
    slug: verse.slug || descriptor.slug || null,
    recipeKey: verse.recipeKey || descriptor.recipeKey || null,
    defaultSurface: verse.defaultSurface || descriptor.defaultSurface || null,
    visibility: verse.visibility || null,
    isPredefined: verse.is_predefined === true,
  };
}

export async function getActivityAccessContext(userId, viewerUserId = userId) {
  const profileUserId = positiveInt(userId);
  const requestingUserId = positiveInt(viewerUserId);
  if (!profileUserId) {
    return { validVerseIds: new Set(), visibleVerseIds: new Set(), predefinedKeys: new Set(), verseById: new Map() };
  }

  const [membershipsResult, ownedResult, legacyResult] = await Promise.all([
    supabase
      .from("verse_memberships")
      .select("verse_id")
      .eq("user_id", profileUserId)
      .eq("status", "active"),
    supabase
      .from("verses")
      .select("verse_id")
      .eq("owner_user_id", profileUserId)
      .eq("status", "active"),
    supabase
      .from("verse_sub_accounts")
      .select("versetype, verse_id")
      .eq("user_id", profileUserId)
      .is("deactivated_at", null)
      .is("purged_at", null),
  ]);

  const lookupError = membershipsResult.error || ownedResult.error || legacyResult.error;
  if (lookupError) {
    logger.error(
      { err: lookupError, userId: profileUserId, context: "verseActivity.access" },
      "Canonical Verse activity access lookup failed",
    );
    return { validVerseIds: new Set(), visibleVerseIds: new Set(), predefinedKeys: new Set(), verseById: new Map() };
  }

  const membershipVerseIds = (membershipsResult.data || []).map((row) => positiveInt(row.verse_id)).filter(Boolean);
  const ownedVerseIds = (ownedResult.data || []).map((row) => positiveInt(row.verse_id)).filter(Boolean);
  const legacyVerseIds = (legacyResult.data || []).map((row) => positiveInt(row.verse_id)).filter(Boolean);
  const candidateVerseIds = [...new Set([...membershipVerseIds, ...ownedVerseIds, ...legacyVerseIds])];
  const predefinedKeys = new Set(
    (legacyResult.data || []).map((row) => normalizeVerseKey(row.versetype)).filter(Boolean),
  );

  let verseRows = [];
  if (candidateVerseIds.length > 0) {
    const { data, error } = await supabase
      .from("verses")
      .select(`
        verse_id, owner_user_id, slug, template_key, visibility, status,
        is_predefined, builder_config,
        publication:profile_verse_publications(audience,status),
        compiledName:compiled_payload->>name,
        recipeKey:compiled_payload->manifest->recipe->>key,
        defaultSurface:compiled_payload->manifest->runtime->>defaultSurface
      `)
      .in("verse_id", candidateVerseIds)
      .eq("status", "active");
    if (error) {
      logger.error({ err: error, userId: profileUserId, context: "verseActivity.verses" }, "Verse activity instance lookup failed");
      return { validVerseIds: new Set(), visibleVerseIds: new Set(), predefinedKeys, verseById: new Map() };
    }
    // Track A / A2a (R3) — LOAD-BEARING: an outreach draft is never a valid
    // activity Verse for anyone, including the operator's own profile, so no
    // "entered / posted in" row about it can surface to a friend.
    verseRows = await outreachDraftGuard.filterRows(data || [], {
      idKey: "verse_id", slugKey: "slug", ownerKey: "owner_user_id",
    });
  }

  const verseById = new Map(verseRows.map((row) => [Number(row.verse_id), row]));
  const validVerseIds = new Set(verseById.keys());
  for (const row of verseRows) {
    if (row.is_predefined === true) {
      const key = normalizeVerseKey(row.template_key || row.slug);
      if (key) predefinedKeys.add(key);
    }
  }

  const visibleVerseIds = new Set();
  if (requestingUserId === profileUserId) {
    for (const verseId of validVerseIds) visibleVerseIds.add(verseId);
  } else {
    let requestingMembershipIds = new Set();
    let friendOwnerIds = new Set();
    if (requestingUserId && candidateVerseIds.length > 0) {
      const { data, error } = await supabase
        .from("verse_memberships")
        .select("verse_id")
        .eq("user_id", requestingUserId)
        .eq("status", "active")
        .in("verse_id", candidateVerseIds);
      if (error) {
        logger.warn(
          { err: error, viewerUserId: requestingUserId, context: "verseActivity.viewerMembership" },
          "Verse activity viewer membership lookup failed closed",
        );
      } else {
        requestingMembershipIds = new Set((data || []).map((row) => Number(row.verse_id)));
      }
    }
    const ownerIds = [...new Set(verseRows.map((row) => positiveInt(row.owner_user_id)).filter(Boolean))];
    if (requestingUserId && ownerIds.length > 0) {
      const { data, error } = await supabase
        .from("friends")
        .select("user_id")
        .in("user_id", ownerIds)
        .eq("friend_id", requestingUserId);
      if (!error) friendOwnerIds = new Set((data || []).map((row) => Number(row.user_id)));
    }
    for (const [verseId, verse] of verseById) {
      const publication = Array.isArray(verse.publication) ? verse.publication[0] : verse.publication;
      const publishedAudience = publication?.status === "published"
        ? String(publication.audience || "").toLowerCase()
        : "";
      const visibleAsProfileVerse = publishedAudience === "public"
        || (publishedAudience === "friends" && friendOwnerIds.has(Number(verse.owner_user_id)));
      // MAIN-B5 C5-2.09: a Verse this profile OWNS appears in its activity only
      // to viewers inside its profile post's audience; to anyone else it is
      // anonymous and must not be tied to this profile.
      if (Number(verse.owner_user_id) === profileUserId && verse.is_predefined !== true) {
        if (visibleAsProfileVerse) visibleVerseIds.add(verseId);
        continue;
      }
      if (
        verse.is_predefined === true
        || verse.visibility === "public"
        || visibleAsProfileVerse
        || Number(verse.owner_user_id) === requestingUserId
        || requestingMembershipIds.has(verseId)
      ) {
        visibleVerseIds.add(verseId);
      }
    }
  }

  return { validVerseIds, visibleVerseIds, predefinedKeys, verseById };
}

function eventIsVisible(event, access) {
  const { descriptor } = resolveActivityAggregateGroup(event);
  if (descriptor.isSelfVerse) {
    const verseId = positiveInt(descriptor.verseId);
    return !!verseId && access.validVerseIds.has(verseId) && access.visibleVerseIds.has(verseId);
  }
  return access.predefinedKeys.has(normalizeVerseKey(descriptor.verseKey));
}

async function getActivityPresence(userId, viewerUserId) {
  const profileUserId = positiveInt(userId);
  const requestingUserId = positiveInt(viewerUserId);
  if (!profileUserId) return null;
  if (requestingUserId === profileUserId) {
    return presenceContract.getPresence(profileUserId, profileUserId);
  }
  const presenceMap = await presenceContract.getPresenceBatch([profileUserId], requestingUserId);
  return presenceMap.get(profileUserId) || null;
}

function buildSessionPresence(events, access, presence) {
  const latest = Array.isArray(events) ? events[0] : null;
  if (!latest) {
    return {
      state: presence?.status === "hidden" ? "hidden" : "offline",
      platformStatus: presence?.status || "offline",
      verse: null,
      lastActiveAt: presence?.lastActiveAt || null,
    };
  }

  const { descriptor } = resolveActivityAggregateGroup(latest);
  const verse = enrichDescriptor(descriptor, access.verseById);
  const lastActiveAt = latest.created_at || null;
  const elapsed = Math.max(0, Date.now() - new Date(lastActiveAt || 0).getTime());
  const platformStatus = String(presence?.status || "offline").toLowerCase();
  const eventProvesLive = elapsed <= 2 * 60 * 1000;
  const activeInVerse = elapsed <= 10 * 60 * 1000 && (platformStatus === "active" || eventProvesLive);
  const awayFromVerse = elapsed <= 30 * 60 * 1000 && ["idle", "inactive", "dnd"].includes(platformStatus);

  return {
    state: platformStatus === "hidden"
      ? "hidden"
      : activeInVerse
        ? "active"
        : awayFromVerse
          ? "away"
          : "recent",
    platformStatus,
    verse: {
      verseKey: verse.verseKey || latest.verse_key || null,
      instanceKey: verse.instanceKey || null,
      verseId: verse.verseId || null,
      slug: verse.slug || null,
      displayName: verse.displayName || "Verse",
      recipeKey: verse.recipeKey || null,
      defaultSurface: verse.defaultSurface || null,
      isSelfVerse: verse.isSelfVerse === true,
      isPredefined: verse.isPredefined === true,
      navTarget: verse.navTarget || null,
    },
    lastActiveAt,
    platformLastActiveAt: presence?.lastActiveAt || null,
  };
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
export async function getUserVerseActivitySummary(userId, windowHours = 24, options = {}) {
  const viewerUserId = Object.prototype.hasOwnProperty.call(options || {}, "viewerUserId")
    ? options.viewerUserId
    : userId;
  const [eventsRaw, access, presence] = await Promise.all([
    verseActivityModel.getRecentEvents(userId, windowHours),
    getActivityAccessContext(userId, viewerUserId),
    getActivityPresence(userId, viewerUserId),
  ]);

  const events = (eventsRaw || []).filter((row) => eventIsVisible(row, access));
  const sessionPresence = buildSessionPresence(events, access, presence);

  if (events.length === 0) {
    return {
      activeNow: [],
      todayTimeline: [],
      countsByVerse: {},
      countsByInstance: [],
      lastEventAt: null,
      sessionPresence,
    };
  }

  // SELF-VERSE MVP REPAIR — Phase 6. Aggregate grouping is now instance-native:
  // two self-verses sharing `aesthetic_club` produce two groups (`v:151`,
  // `v:152`) keyed by the Phase 4 `context.verseInstance.verseId` — never one
  // merged `aesthetic_club` bucket. Self-verse events with no instance context
  // (old rows) fall into an explicitly-marked `legacy:aesthetic_club` bucket; no
  // false per-instance identity is invented. Predefined verses keep their
  // (unique) verse_key. See analyticsInstanceContext.groupProfileActivityEvents.
  const { countsByVerse, countsByInstance: rawCountsByInstance } = groupProfileActivityEvents(events, {
    activeWindowMs: 10 * 60 * 1000,
  });
  const countsByInstance = rawCountsByInstance.map((row) => enrichDescriptor(row, access.verseById));
  const activeNow = sessionPresence.state === "active" && sessionPresence.verse
    ? [{ ...sessionPresence.verse, lastActiveAt: sessionPresence.lastActiveAt }]
    : [];

  // Today timeline: all events sorted by recency. Each row carries its canonical
  // instance context (Phase 4 `context.verseInstance`) plus the Phase 6 instance
  // group key + display name so a card can both re-enter the exact instance and
  // label it by its real name instead of the collapsed `aesthetic_club`.
  const todayTimeline = events.map((e) => {
    const verseInstance = e?.context && typeof e.context === "object" ? e.context.verseInstance : null;
    const navTarget = verseInstance && verseInstance.navTarget ? verseInstance.navTarget : null;
    const resolved = resolveActivityAggregateGroup(e);
    const descriptor = enrichDescriptor(resolved.descriptor, access.verseById);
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
      isPredefined: descriptor.isPredefined === true,
      recipeKey: descriptor.recipeKey || null,
      defaultSurface: descriptor.defaultSurface || null,
      visibility: descriptor.visibility || null,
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
    sessionPresence,
  };
}

/**
 * Build the profile payload shape for Card 1 (new structured format).
 * @param {number} userId
 * @returns {Promise<object>}
 */
export async function getProfileVerseActivity(userId, options = {}) {
  const summary = await getUserVerseActivitySummary(userId, 24, options);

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
    sessionPresence: summary.sessionPresence,
    // Legacy-compatible shape
    recentActivity,
  };
}
