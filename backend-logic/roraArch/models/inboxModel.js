import {getBlockedUserIds,getBlockedByUserIds,isBlocked} from "./blockModel.js";
import { supabase } from "../../shared/db.js";
import { bucketForEvent, isKnownEventType } from "../contracts/inboxEventVocabulary.js";
import {
  canonicalizeMediaDeep,
  canonicalizeMediaUrl,
} from "../../mediaArch/mediaProjection.js";
import { emitInboxChanged } from "../../realtimeArch/realtimeEmit.js";

// ─── Bucket Classification ─────────────────────────────────
// The bucket map used to live here as a literal that omitted every self-Verse
// event, so a `verse_post_liked` row would have filed under "social" and never
// appeared in the Content tab. It now derives from the shared vocabulary.

const EVENT_GROUP_BUILDERS = {
  post_liked: (e) => `like_${e.targetId || e.target_id}`,
  tweet_liked: (e) => `like_${e.targetId || e.target_id}`,
  post_commented: (e) => `comment_${e.parentId || e.parent_id || e.targetId || e.target_id}`,
  tweet_replied: (e) => `comment_${e.parentId || e.parent_id || e.targetId || e.target_id}`,
  // Self-Verse engagement groups per Verse post, so twelve likes on one Verse
  // collapse into one row the way twelve likes on one post used to.
  verse_post_liked: (e) => `verse_like_${e.targetId || e.target_id}`,
  verse_post_commented: (e) => `verse_comment_${e.parentId || e.parent_id || e.targetId || e.target_id}`,
  verse_post_reply: (e) => `verse_comment_${e.parentId || e.parent_id || e.targetId || e.target_id}`,
  verse_member_joined: (e) => `verse_join_${e.parentId || e.parent_id || e.targetId || e.target_id}`,
};

export function classifyBucket(eventType) {
  return bucketForEvent(eventType);
}

export function buildGroupKey(eventType, params) {
  const builder = EVENT_GROUP_BUILDERS[eventType];
  return builder ? builder(params) : null;
}

// ─── Event Creation ─────────────────────────────────────────

export async function createInboxEvent({
  userId,
  actorId,
  eventType,
  status = "unread",
  message,
  resolvedMessage = null,
  targetType = null,
  targetId = null,
  parentType = null,
  parentId = null,
  navTarget = {},
  actorUsername = null,
  actorPfp = null,
  actorDisplayName = null,
  actionPayload = {},
  idempotencyKey = null,
  bodyPreview = null,
  focusTarget = {},
  sourceDomain = "main",
  createdAt = null,
}) {
  // Fail loudly and locally on an unknown type. Without this the insert
  // reaches the DB, trips the event_type CHECK, and the 23514 disappears into
  // whatever `.catch()` the fire-and-forget call site used — which is exactly
  // how `verse_invite_received` shipped broken and went unnoticed.
  if (!isKnownEventType(eventType)) {
    throw new Error(
      `Unknown inbox event type '${eventType}'. Add it to inboxEventVocabulary.js and to the inbox_events_valid_event_type CHECK.`
    );
  }

  // Dedupe check
  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from("inbox_events")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existing) {
      const { enqueueForInboxEvent } = await import('../../pushArch/pushDispatchService.js');
      await enqueueForInboxEvent(existing);
      return existing;
    }
  }

  const bucket = classifyBucket(eventType);
  const groupKey = buildGroupKey(eventType, { targetId, parentId });

  const { data, error } = await supabase
    .from("inbox_events")
    .insert({
      ...(createdAt ? { created_at: createdAt } : {}),
      user_id: userId,
      actor_id: actorId,
      event_type: eventType,
      status,
      message,
      resolved_message: resolvedMessage,
      target_type: targetType,
      target_id: targetId != null ? String(targetId) : null,
      parent_type: parentType,
      parent_id: parentId != null ? String(parentId) : null,
      nav_target: canonicalizeMediaDeep(navTarget),
      actor_username: actorUsername,
      actor_pfp: canonicalizeMediaUrl(actorPfp),
      actor_display_name: actorDisplayName,
      action_payload: canonicalizeMediaDeep(actionPayload),
      idempotency_key: idempotencyKey,
      bucket,
      source_domain: sourceDomain,
      group_key: groupKey,
      body_preview: bodyPreview,
      // `focusTarget = {}` above only defaults an ABSENT argument — an explicit
      // `null` reaches here intact and `Object.keys(null)` throws. Callers do
      // pass null (emitModerationNotice always has), so every moderation notice
      // was dying on this line inside a fire-and-forget catch.
      focus_target: focusTarget && Object.keys(focusTarget).length > 0
        ? canonicalizeMediaDeep(focusTarget)
        : null,
    })
    .select()
    .single();

  if (error?.code === '23505' && eventType === 'direct_message_received' && idempotencyKey) {
    const { data: existing, error: readError } = await supabase.from('inbox_events').select('*').eq('idempotency_key', idempotencyKey).maybeSingle();
    if (readError) throw readError;
    if (existing) return existing;
  }
  if (error) throw error;
  // Realtime doorbell. One choke point for all ~19 emitters, placed after the
  // durable write so a notification is never announced before it exists, and
  // never thrown from — the inbox row is already committed and already readable
  // over HTTP whether or not the signal lands.
  emitInboxChanged(userId);
  // The same doorbell, for a phone rather than an open tab, and under exactly
  // the same rule: after the durable write, never thrown from. A push that
  // cannot be queued leaves the notification completely unaffected — it is in
  // the inbox, the badge counts it, and the realtime signal above already
  // announced it.
  //
  // This is a second write, so a process dying here leaves a notification
  // nobody was told about. That window is closed by the reconciliation sweep
  // in pushDispatchService, not by pretending it does not exist.
  //
  // Imported lazily, the way `isContentModerated` reaches the moderation
  // repository in inboxService: the dispatcher pulls in the Verse and settings
  // models, and this model is deep enough in the graph that a static edge back
  // out of it risks an initialisation cycle for no benefit. The module is
  // cached after the first notification.
  void (async () => {
    try {
      const { enqueueForInboxEvent } = await import("../../pushArch/pushDispatchService.js");
      await enqueueForInboxEvent(data);
    } catch {
      // Already handled and logged inside the dispatcher; an import failure
      // here must still never disturb a committed notification.
    }
  })();
  return data;
}

// ─── Querying (cursor-based) ────────────────────────────────

export async function getInboxEvents(userId, {
  limit = 50,
  cursor = null,
  statusFilter = null,
  bucketFilter = null,
} = {}) {
  const blocked = [...new Set([...(await getBlockedUserIds(userId)), ...(await getBlockedByUserIds(userId))])];
  // Request one extra to determine hasMore
  const fetchLimit = limit + 1;

  let query = supabase
    .from("inbox_events")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(fetchLimit);

  if (blocked.length) query = query.or(`actor_id.is.null,actor_id.not.in.(${blocked.join(",")})`);

  // Cursor: fetch events older than cursor timestamp
  if (cursor) {
    query = query.lt("created_at", cursor);
  }

  // Status filters
  if (statusFilter === "unread") {
    query = query.in("status", ["unread", "actionable"]);
  } else if (statusFilter === "requests") {
    query = query.eq("bucket", "requests");
  } else if (statusFilter === "social") {
    query = query.eq("bucket", "social");
  } else if (statusFilter === "content") {
    query = query.eq("bucket", "content");
  } else if (statusFilter === "mentions") {
    query = query.eq("bucket", "mentions");
  } else if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  // Default: hide archived/dismissed
  if (!statusFilter || statusFilter === "all") {
    query = query.not("status", "in", '("archived","dismissed")');
  }

  // Bucket filter (separate from status filter)
  if (bucketFilter && bucketFilter !== "all") {
    query = query.eq("bucket", bucketFilter);
  }

  const { data, error } = await query;
  if (error) throw error;

  const rows = data || [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = page.length > 0 ? page[page.length - 1].created_at : null;

  return { events: page, hasMore, nextCursor };
}

export async function getUnreadCount(userId) {
  const blocked = [...new Set([...(await getBlockedUserIds(userId)), ...(await getBlockedByUserIds(userId))])];
  let query = supabase
    .from("inbox_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["unread", "actionable"]);

  if (blocked.length) query = query.or(`actor_id.is.null,actor_id.not.in.(${blocked.join(",")})`);
  const {count,error} = await query;
  if (error) throw error;
  return count || 0;
}

// ─── Direct event lookup by ID ──────────────────────────────

export async function getEventById(eventId, userId) {
  const { data, error } = await supabase
    .from("inbox_events")
    .select("*")
    .eq("id", eventId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (data?.actor_id && await isBlocked(userId, data.actor_id)) return null;
  return data;
}

// ─── Status Transitions ────────────────────────────────────

export async function markEventRead(eventId, userId) {
  const { data, error } = await supabase
    .from("inbox_events")
    .update({ status: "read", read_at: new Date().toISOString() })
    .eq("id", eventId)
    .eq("user_id", userId)
    .eq("status", "unread")
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function markAllRead(userId) {
  const { data, error } = await supabase
    .from("inbox_events")
    .update({ status: "read", read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "unread")
    .select("id");

  if (error) throw error;
  return data || [];
}

export async function resolveEvent(eventId, userId, { resolvedMessage = null } = {}) {
  const update = {
    status: "resolved",
    resolved_at: new Date().toISOString(),
  };
  if (resolvedMessage) update.resolved_message = resolvedMessage;

  const { data, error } = await supabase
    .from("inbox_events")
    .update(update)
    .eq("id", eventId)
    .eq("user_id", userId)
    .eq("status", "actionable")
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function dismissEvent(eventId, userId) {
  const { data, error } = await supabase
    .from("inbox_events")
    .update({ status: "dismissed" })
    .eq("id", eventId)
    .eq("user_id", userId)
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function dismissBatch(eventIds, userId) {
  if (!Array.isArray(eventIds) || !eventIds.length) return [];
  const ids = eventIds.map(Number).filter(Number.isFinite);
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("inbox_events")
    .update({ status: "dismissed" })
    .in("id", ids)
    .eq("user_id", userId)
    .select();

  if (error) throw error;
  return data || [];
}

// ─── Lookup helpers ─────────────────────────────────────────

export async function findByIdempotencyKey(key) {
  const { data, error } = await supabase
    .from("inbox_events")
    .select("*")
    .eq("idempotency_key", key)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findPendingFriendRequest(userId, senderId) {
  const { data, error } = await supabase
    .from("inbox_events")
    .select("*")
    .eq("user_id", userId)
    .eq("actor_id", senderId)
    .eq("event_type", "friend_request_received")
    .eq("status", "actionable")
    .maybeSingle();

  if (error) throw error;
  return data;
}
