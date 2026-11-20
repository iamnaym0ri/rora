/**
 * Conversation notifications (payload v2): the facts a send and a phone's
 * renderer need, each read from the same authority the app itself uses.
 *
 *   - which conversation a DM notification belongs to, and its opaque key;
 *   - how many of its messages are unread (the Messages list's own rule);
 *   - whether a newer push for the same conversation has replaced this one;
 *   - whether this push may sound (the first of a run) or must be quiet;
 *   - the badge total, or "unknown" -- never a fake zero;
 *   - the display details and the avatar object, for the phone to fetch.
 *
 * ─── WHY THE ALERT DECISION IS DERIVED, NOT STORED ─────────────────────────
 *
 * "First message of a run sounds, later ones are quiet" could be a counter.
 * A counter would be wrong after every retry, restart, duplicate or
 * out-of-order send. Instead the run is recomputed from durable rows each
 * time: the conversation's incoming messages after the seat's read mark,
 * chained while each is within ALERT_RUN_GAP_MS of the next. A push sounds
 * only when no other push of that run has reached (or may have reached) this
 * installation. Retries, a second worker and a restart all reach the same
 * answer from the same rows.
 *
 * See docs/mobile/phase8b-notification-contract-v2.md §4–6.
 */
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { MEDIA_CLASS } from "../mediaArch/mediaContract.js";
import { ALERT_RUN_GAP_MS, genericConversationText, newMessagesPhrase } from "./pushContract.js";
import { checked } from "./pushEligibility.js";
import { columnAvailableOr } from "../shared/schemaCapabilities.js";
import { deliveredBetween, orderByDelivery } from "../roraArch/contracts/deliveryOrder.js";

// Unread and alert runs follow DELIVERY order (visible_at, media safety §3.2):
// a message held for screening is nobody's unread, and one released after a
// hold counts from its release. Without the column (old schema) every message
// is delivered at creation, so created_at is the same answer.
async function deliveryColumn(db) {
  return (await columnAvailableOr("main_messages", "visible_at", false, { db })) ? "visible_at" : "created_at";
}

export const DM_EVENT_TYPE = "direct_message_received";
const RUN_SCAN_LIMIT = 200;
const SUPERSEDE_SCAN_LIMIT = 50;
// A newer push for the same conversation replaces this one only when it is
// already on its way: claimed in this batch (a burst) or accepted. A newer one
// still queued or waiting to retry does not, so the first message of a burst
// is never held back waiting for a later one.
const SUPERSEDING_STATES = ["sending", "accepted"];
export const GROUP_FALLBACK_TITLE = "Group conversation";
export const DM_FALLBACK_TITLE = "Direct message";

export function threadIdOf(event) {
  const value = event?.nav_target?.threadId;
  return value == null || String(value) === "" ? null : String(value);
}

/** Postgres timestamps with microseconds, compared exactly. */
function timeMs(value) {
  return Date.parse(value);
}

// ─── Counts ──────────────────────────────────────────────────────────────────

/**
 * Unread incoming messages in one conversation: someone else's message newer
 * than the seat's read mark, the rule the Messages list and the dock count
 * use (`messagingModel.listThreadsFromDb` / `countUnreadThreads`).
 *
 * A closed seat is counted anyway. The send path reopens seats closed before a
 * new message, and eligibility has already refused a message the seat was
 * closed after, so a push only gets here for a conversation that is live.
 */
export async function conversationUnread({ userId, threadId, db = supabase }) {
  const seat = await checked(db.from("main_message_participants").select("last_read_at")
    .eq("thread_id", threadId).eq("user_id", userId).maybeSingle());
  if (!seat) return 0;
  const delivered = await deliveryColumn(db);
  let query = db.from("main_messages").select("id", { count: "exact", head: true })
    .eq("thread_id", threadId).neq("sender_id", userId);
  if (delivered === "visible_at") query = deliveredBetween(query, { table: "main_messages", after: seat.last_read_at || null });
  else if (seat.last_read_at) query = query.gt("created_at", seat.last_read_at);
  const { count, error } = await query;
  if (error) throw error;
  return Number(count || 0);
}

/** The counters the badge sums. Imported lazily: they pull in most of Main. */
export const badgeCounters = Object.freeze({
  async countUnreadThreads(userId) {
    return (await import("../roraArch/models/messagingModel.js")).countUnreadThreads(userId);
  },
  // 2.2.19n S4: the badge leaves muted conversations out (the thread list keeps their own unread count).
  async countUnreadAlertMessages(userId) {
    return (await import("../roraArch/models/messagingModel.js")).countUnreadAlertMessages(userId);
  },
  async countUnreadLookInto(userId) {
    return (await import("../roraArch/services/lookIntoService.js")).countUnreadLookInto(userId);
  },
  async getUnreadCount(userId) {
    return (await import("../roraArch/models/inboxModel.js")).getUnreadCount(userId);
  },
});

/**
 * The badge: unread messages (Main conversations + Look Into) plus unread
 * activity in the inbox.
 *
 * A DM is counted once. Its inbox event is a delivery carrier written `read`,
 * so the inbox count never includes it; the conversation count does.
 *
 * Any part failing makes the whole total unknown (`badge: null`). A badge of
 * 0 clears the icon, so a failed read must never be reported as one.
 */
export async function badgeTotal(userId, counters = badgeCounters) {
  try {
    const direct = counters.countUnreadAlertMessages || counters.countUnreadThreads;
    const [mainDirect, lookInto, inbox] = await Promise.all([
      direct(userId),
      counters.countUnreadLookInto(userId),
      counters.getUnreadCount(userId),
    ]);
    const parts = [mainDirect, lookInto, inbox].map(Number);
    if (!parts.every((n) => Number.isSafeInteger(n) && n >= 0)) return { badge: null };
    return { badge: parts[0] + parts[1] + parts[2], messages: parts[0] + parts[1], inbox: parts[2] };
  } catch (error) {
    logger.warn({ context: "push.badge", code: error?.code }, "Badge total unavailable; reporting it as unknown");
    return { badge: null };
  }
}

// ─── Coalescing ──────────────────────────────────────────────────────────────

/** True when `a` is a later message than `b` (time, then message id). */
function laterEvent(a, b) {
  const at = timeMs(a.created_at), bt = timeMs(b.created_at);
  if (at !== bt) return at > bt;
  return Number(a.target_id) > Number(b.target_id);
}

/**
 * Has a newer message's push to this installation, for the same
 * conversation, already been claimed or accepted? Then this one is stale: the
 * newer one carries the current count.
 */
export async function supersededByNewer({ event, installationId, db = supabase }) {
  const threadId = threadIdOf(event);
  if (!threadId) return false;
  const candidates = await checked(db.from("inbox_events").select("id, created_at, target_id")
    .eq("user_id", event.user_id).eq("event_type", DM_EVENT_TYPE)
    .eq("nav_target->>threadId", threadId)
    .gte("created_at", event.created_at)
    .order("created_at", { ascending: false }).limit(SUPERSEDE_SCAN_LIMIT));
  const newer = (candidates || []).filter((row) => String(row.id) !== String(event.id) && laterEvent(row, event));
  if (!newer.length) return false;
  const live = await checked(db.from("push_deliveries").select("id")
    .eq("installation_id", installationId)
    .in("event_id", newer.map((row) => row.id))
    .in("state", SUPERSEDING_STATES).limit(1));
  return Boolean(live?.length);
}

// ─── The alert run ───────────────────────────────────────────────────────────

/**
 * Should this push sound?
 *
 * Returns `{ alert, reason }`. Quiet when this delivery's own earlier attempt
 * may already have reached the phone (it may have sounded then), or when any
 * other push of the same run reached, or may have reached, this installation.
 */
export async function alertDecision({ delivery, event, installationId, db = supabase }) {
  if (delivery?.outcome_uncertain) return { alert: false, reason: "own_attempt_uncertain" };
  const threadId = threadIdOf(event);
  const userId = Number(event.user_id);
  const seat = await checked(db.from("main_message_participants").select("last_read_at")
    .eq("thread_id", threadId).eq("user_id", userId).maybeSingle());

  // The DM inbox event's created_at is the message's delivery time. Reading
  // the conversation ends the run: nothing at or before the read mark belongs to it.
  const delivered = await deliveryColumn(db);
  let query = db.from("main_messages").select(delivered === "visible_at" ? "id, created_at, visible_at" : "id, created_at")
    .eq("thread_id", threadId).neq("sender_id", userId);
  query = delivered === "visible_at"
    ? orderByDelivery(deliveredBetween(query, { table: "main_messages", after: seat?.last_read_at || null, upTo: event.created_at }), { ascending: false })
    : (() => {
      let legacy = query.lte("created_at", event.created_at)
        .order("created_at", { ascending: false }).order("id", { ascending: false });
      if (seat?.last_read_at) legacy = legacy.gt("created_at", seat.last_read_at);
      return legacy;
    })();
  const messages = await checked(query.limit(RUN_SCAN_LIMIT));

  const run = [];
  let previous = timeMs(event.created_at);
  for (const message of messages || []) {
    if (String(message.id) === String(event.target_id)) continue;
    const at = timeMs(message.visible_at || message.created_at);
    if (previous - at >= ALERT_RUN_GAP_MS) break;
    run.push(String(message.id));
    previous = at;
  }
  if (!run.length) return { alert: true, reason: "first_of_run" };

  const runEvents = await checked(db.from("inbox_events").select("id")
    .eq("user_id", userId).eq("event_type", DM_EVENT_TYPE).in("target_id", run));
  if (!runEvents?.length) return { alert: true, reason: "first_of_run" };
  const deliveries = await checked(db.from("push_deliveries").select("id, state, outcome_uncertain")
    .eq("installation_id", installationId)
    .in("event_id", runEvents.map((row) => row.id))
    .neq("id", delivery.id)
    .limit(RUN_SCAN_LIMIT * 2));
  const reached = (deliveries || []).some((row) => row.state === "accepted" || row.outcome_uncertain === true);
  return reached ? { alert: false, reason: "run_already_alerted" } : { alert: true, reason: "first_of_run" };
}

// ─── Display details ─────────────────────────────────────────────────────────

/** The counterpart in a DM, or null. */
async function counterpartOf({ threadId, userId, db }) {
  const seats = await checked(db.from("main_message_participants").select("user_id")
    .eq("thread_id", threadId).neq("user_id", userId).limit(2));
  const otherId = Number(seats?.[0]?.user_id);
  if (!Number.isSafeInteger(otherId) || otherId <= 0) return null;
  const account = await checked(db.from("rora").select("id, username, name").eq("id", otherId).maybeSingle());
  if (!account) return null;
  const profile = await checked(db.from("user_profiles").select("profile_picture").eq("user_id", otherId).maybeSingle());
  return { id: otherId, username: account.username || null, name: account.name || null, picture: profile?.profile_picture || null };
}

// Imported lazily, like the badge counters: the dispatcher loads this module
// and never needs the media gateway's authority.
export const avatarAuthority = Object.freeze({
  async classifyMediaValue(value) {
    return (await import("../mediaArch/mediaProjection.js")).classifyMediaValue(value);
  },
  async authorizeOwnedMedia(args) {
    return (await import("../mediaArch/ownedMedia.js")).authorizeOwnedMedia(args);
  },
  async restrictionForObject(args) {
    return (await import("../mediaArch/mediaRestrictions.js")).restrictionForObject(args);
  },
  async viewerMayHaveRestrictedMedia(userId, restriction) {
    return (await import("../mediaArch/ownedMedia.js")).viewerMayHaveRestrictedMedia(userId, restriction);
  },
});

/**
 * The storage object behind a profile picture, if this viewer may receive it.
 *
 * Only Rora-hosted objects qualify, authorized for the viewer by the same media
 * authority the gateway uses (private stays private, restricted stays
 * restricted). A default, provider or external picture is never fetched or
 * proxied: the phone shows its bundled icon instead.
 */
export async function avatarObjectFor({ picture, viewerId, authority = avatarAuthority }) {
  if (!picture) return null;
  const classified = await authority.classifyMediaValue(picture);
  if (classified.class !== MEDIA_CLASS.RORA_STORAGE && classified.class !== MEDIA_CLASS.RORA_MEDIA_REFERENCE) return null;
  const object = await authority.authorizeOwnedMedia({ bucket: classified.bucket, objectKey: classified.objectKey, viewerId });
  if (!object) return null;
  const restriction = await authority.restrictionForObject({ bucket: object.bucket, objectKey: object.object_key });
  if (restriction && !(await authority.viewerMayHaveRestrictedMedia(viewerId, restriction))) return null;
  return { bucket: object.bucket, objectKey: object.object_key };
}

export function titleFor({ thread, counterpart }) {
  if (thread?.kind === "group") return String(thread.title || "").trim() || GROUP_FALLBACK_TITLE;
  // The Messages list's own rule, so the notification and the list agree.
  return String(thread?.title || "").trim() || counterpart?.name || counterpart?.username || DM_FALLBACK_TITLE;
}

export function displayText({ kind, unread, title }) {
  if (!(unread >= 1)) return { text: null, lock: null };
  const phrase = newMessagesPhrase(unread);
  return {
    text: { title, body: kind === "group" ? phrase : `sent you ${phrase}` },
    lock: genericConversationText(unread),
  };
}

export const displayDeps = Object.freeze({
  db: supabase,
  now: () => Date.now(),
  readEvent: async (eventId, db) => (await import("./pushDeliveryModel.js")).readEventForDelivery(eventId, db),
  checkCurrentEvent: async (event, options) => (await import("./pushEligibility.js")).checkCurrentEvent(event, options),
  badgeTotal: (userId) => badgeTotal(userId),
  avatarObjectFor: (args) => avatarObjectFor(args),
});

/**
 * What a phone may show for one conversation notification.
 *
 * `userId` is the credential's account, already checked against the
 * installation's current binding. Answers `{ status, body }`:
 *   200 with the details (`unread: 0` when read elsewhere);
 *   404 `unavailable` for every refusal, without saying which;
 *   503 when an authority read failed (the phone shows the generic version).
 *
 * `withAvatarObject` is for the avatar route, which needs the object itself.
 */
export async function displayDetails({ userId, eventId, withAvatarObject = false }, deps = displayDeps) {
  const unavailable = { status: 404, body: { code: "unavailable" } };
  if (!/^\d{1,18}$/.test(String(eventId ?? ""))) return unavailable;
  try {
    const event = await deps.readEvent(String(eventId), deps.db);
    if (!event || Number(event.user_id) !== Number(userId) || event.event_type !== DM_EVENT_TYPE) return unavailable;
    const threadId = threadIdOf(event);
    if (!threadId) return unavailable;
    const verdict = await deps.checkCurrentEvent(event, { db: deps.db, now: deps.now(), mode: "tap" });
    if (verdict?.retry) return { status: 503, body: { code: "temporarily_unavailable" } };
    if (!verdict?.ok) return unavailable;

    const thread = await checked(deps.db.from("main_message_threads").select("id, kind, title").eq("id", threadId).maybeSingle());
    if (!thread) return unavailable;
    const kind = thread.kind === "group" ? "group" : "dm";
    const unread = await conversationUnread({ userId: Number(userId), threadId, db: deps.db });
    const counterpart = kind === "dm" ? await counterpartOf({ threadId, userId: Number(userId), db: deps.db }) : null;
    const avatarObject = kind === "dm" && unread >= 1 && counterpart?.picture
      ? await deps.avatarObjectFor({ picture: counterpart.picture, viewerId: Number(userId) })
      : null;
    if (withAvatarObject) return { status: 200, body: null, avatarObject };

    const { badge } = await deps.badgeTotal(Number(userId));
    return {
      status: 200,
      body: {
        v: 2,
        kind,
        unread,
        ...displayText({ kind, unread, title: titleFor({ thread, counterpart }) }),
        avatar: Boolean(avatarObject),
        badge: Number.isSafeInteger(badge) ? badge : null,
      },
    };
  } catch (error) {
    logger.warn({ context: "push.display", code: error?.code }, "Display details unavailable; the phone shows the generic notification");
    return { status: 503, body: { code: "temporarily_unavailable" } };
  }
}
