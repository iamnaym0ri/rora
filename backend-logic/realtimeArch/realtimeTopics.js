// RORA REALTIME GATEWAY — TOPIC AUTHORIZATION
// ============================================================================
// The transport does not decide business authority. This module maps each
// semantic topic to the authority that ALREADY owns it, and calls that — it
// re-derives nothing.
//
//   messages.thread      → main_message_participants, via the messaging model's
//   messages.typing        own `getThreadForUser` (null ⇒ not a participant);
//                          typing (List 01 S2) is authorized exactly as the thread
//   lookinto.thread      → dm_members ∩ the caller's own active subaccounts
//   verse.chat/presence  → resolveChannelHubChatAuthority (read / presence)
//   verse.config         → getInvalidationCapability (owner + capability + flag)
//   verse.feed,          → the chat authority's Verse-level membership test:
//   verse.stats
//                          an active Verse, and its owner or an active member
//                          with a canonical role (fetchVerseById,
//                          fetchActiveMembership, normalizeChannelHubRole)
//   inbox / unread /
//   profile.activity /
//   posts.publication    → row ownership: these topics ARE the caller
//
// Two properties this file exists to guarantee:
//
// 1. THERE IS NO `subscribe(table, filter)`. A client names a semantic topic
//    whose parameters are identities it already holds. It cannot express a
//    column, a predicate or a schema.
//
// 2. AUTHORIZATION IS NOT A ONE-TIME GATE. `authorizeTopic` is called when a
//    subscription is created AND again on a recurring sweep for the life of the
//    connection, so a revoked membership, a closed thread or a withdrawn
//    capability ends delivery within one sweep instead of when the tab closes.
//    That is the realtime equivalent of the Media Gateway's rule that a private
//    byte route re-runs its authority on every request.
//
// Every refusal is `forbidden`. "You may not" and "it does not exist" are the
// same answer, so a topic cannot be used to enumerate threads, Verses or rooms.

import { logger } from "../shared/logger.js";
import { SUB_ERROR, TOPIC, parseTopic } from "./realtimeContract.js";

// Domain authorities. Imported lazily inside each authorizer so that importing
// the gateway does not drag the entire Verse service graph into a script that
// only wants the contract.
async function messagingModel() { return import("../roraArch/models/messagingModel.js"); }
async function verseModel() { return import("../verseArch/verseModel.js"); }
async function configCore() { return (await import("../verseArch/configCore/configCoreService.js")).configCoreService; }
async function db() { return (await import("../shared/db.js")).supabase; }
async function chatAuthorityRules() { return import("../verseArch/services/channelHubChatAuthority.js"); }
async function chatAuthority() {
  const [{ createChannelHubChatAuthority }, model] = await Promise.all([
    import("../verseArch/services/channelHubChatAuthority.js"),
    verseModel(),
  ]);
  return createChannelHubChatAuthority({ model });
}

function allow() { return { ok: true }; }
function deny(code = SUB_ERROR.FORBIDDEN) { return { ok: false, code }; }

// ─── Scope keys ──────────────────────────────────────────────────────────────
// A Verse chat/presence topic names a room or a channel. The prefix is part of
// the grammar so the authorizer never has to guess which coordinate it was
// handed — guessing is how a room id ends up being checked as a channel id.
const SCOPE_RE = /^(room|chan)-([0-9]{1,19})$/;

function parseScopeKey(value) {
  const match = SCOPE_RE.exec(String(value || ""));
  if (!match) return null;
  return match[1] === "room"
    ? { roomId: Number(match[2]), channelId: null }
    : { roomId: null, channelId: Number(match[2]) };
}

export function verseChatScopeKey({ roomId = null, channelId = null } = {}) {
  if (channelId != null && Number.isFinite(Number(channelId))) return `chan-${Number(channelId)}`;
  if (roomId != null && Number.isFinite(Number(roomId))) return `room-${Number(roomId)}`;
  return null;
}

// ─── Per-flow authorizers ────────────────────────────────────────────────────

/**
 * Self-scoped topics.
 *
 * `inbox`, `messages.unread`, `profile.activity` and (2.2.19k)
 * `posts.publication` carry no parameter at all,
 * which is the point: the topic IS the caller. There is no id to forge and no
 * cross-user variant to request, so the only check is that somebody is signed
 * in — and the fan-out side keys delivery on the connection's own user id.
 *
 * This is a deliberate strengthening. The browser currently subscribes to the
 * three activity tables with NO server-side filter, relying entirely on RLS to
 * scope rows. The gateway never fans another account's event to this topic.
 */
function authorizeSelf(userId) {
  return userId ? allow() : deny();
}

/**
 * A Main message thread.
 *
 * `getThreadForUser` opens with the participant lookup and returns null when the
 * caller is not in `main_message_participants`, so it is the domain's own
 * predicate rather than a copy of it. `limit: 1` keeps the authorization cost
 * to the membership row plus one message.
 */
async function authorizeMessagesThread(userId, [threadId]) {
  const model = await messagingModel();
  const thread = await model.getThreadForUser(userId, threadId, { limit: 1 });
  return thread ? allow() : deny();
}

/**
 * A Look Into / Verse DM thread.
 *
 * The HTTP read resolves the caller's ACTING subaccount inside a specific Verse
 * and then checks thread membership, because it needs that identity to project
 * the sender. A subscription needs only the read question — "may this account
 * see this thread" — and the precise answer to that is: does this user own an
 * active subaccount that is a member of the thread.
 *
 * Asked that way it needs no Verse coordinate at all, which removes the
 * self-verse `verseId` ambiguity from the topic grammar entirely. The member
 * list still comes from the domain (`getDmThreadMemberSubAccIds`); the second
 * query only asks which of those subaccounts belong to the caller.
 */
async function authorizeLookIntoThread(userId, [threadId]) {
  const [model, client] = await Promise.all([verseModel(), db()]);
  const memberSubAccountIds = await model.getDmThreadMemberSubAccIds({ threadId });
  if (!memberSubAccountIds?.length) return deny();

  const { data, error } = await client
    .from("verse_sub_accounts")
    .select("id")
    .in("id", memberSubAccountIds)
    .eq("user_id", userId)
    .is("deactivated_at", null)
    .limit(1);
  if (error) throw error;
  return data?.length ? allow() : deny();
}

/**
 * Owner config invalidation.
 *
 * The capability endpoint is the authority: it is owner-gated, flag-gated and
 * fails closed. Asking it rather than re-deriving ownership keeps the one
 * security property this flow has ever had — that the signal is content-free and
 * only an owner can be told it happened.
 */
async function authorizeVerseConfig(userId, [verseId]) {
  const service = await configCore();
  try {
    const capability = await service.getInvalidationCapability({ verseId, actorUserId: userId });
    return capability?.enabled === true ? allow() : deny();
  } catch (error) {
    // requireOwner throws for a non-owner. That is a verdict, not an outage, and
    // it must not be reported as `unavailable` — which a client would retry.
    if (error?.code === "invalidation_unavailable") return deny(SUB_ERROR.UNAVAILABLE);
    return deny();
  }
}

/**
 * Verse chat and Verse presence.
 *
 * `resolveChannelHubChatAuthority` is the single chokepoint every HTTP chat read
 * already goes through: Verse active, room/channel cross-binding, active
 * membership, role, private-room membership (404-not-403 on purpose), and the
 * read/presence policy. It throws a typed error on refusal.
 *
 * This is a large security gain rather than a port. The browser currently
 * subscribes to `verse_chat_presence` with no filter at all, guarded only by an
 * RLS policy that admits anyone holding ANY subaccount of the same verse type.
 */
async function authorizeVerseChatScope(userId, [verseId, scopeKey], action) {
  const scope = parseScopeKey(scopeKey);
  if (!scope) return deny(SUB_ERROR.INVALID_TOPIC);
  const resolve = await chatAuthority();
  try {
    await resolve({
      requestVerseId: verseId,
      actorUserId: userId,
      roomId: scope.roomId,
      channelId: scope.channelId,
      action,
      requireChannel: scope.channelId != null,
    });
    return allow();
  } catch (error) {
    // AUTHORITY_UNAVAILABLE is an infrastructure failure, not a verdict. It is
    // reported separately so a client can retry rather than give up, and so a
    // database blip is never recorded as a refusal in the counters.
    if (error?.code === "AUTHORITY_UNAVAILABLE") return deny(SUB_ERROR.UNAVAILABLE);
    return deny();
  }
}

/**
 * A Verse's feed doorbell (2.2.19k, client contract S5).
 *
 * The audience is the Verse's members: the same Verse-level test the chat
 * chokepoint (`resolveChannelHubChatAuthority`) applies before any room or
 * channel is considered — the Verse is active, and the caller is its owner or
 * holds an active membership whose role resolves to a canonical one. Nothing
 * room- or channel-specific applies, because a feed is the Verse's, not a
 * room's. The doorbell names only a post id; the feed read the client then
 * makes applies every visibility and moderation filter itself.
 */
// The fields the rule reads. The sweep re-checks every subscription each minute, and a Verse row is ~12 KB
// (list 04: 8 `verse.stats` topics on the Joined feed were ~100 KB a minute per phone with the whole row).
// 2.2.19y: plus the two that tell a built-in Verse and its template (for `verse.stats`' seat rule below).
const VERSE_AUTHORITY_COLUMNS = "verse_id, owner_user_id, status, is_predefined, template_key";
const SEAT_COLUMNS = "id, user_id, verse_id, versetype, deactivated_at, purged_at";

async function authorizeVerseFeed(userId, [verseId], { predefinedSeat = false } = {}) {
  if (!/^[1-9][0-9]{0,17}$/.test(String(verseId))) return deny();
  const id = Number(verseId);
  const [model, rules] = await Promise.all([verseModel(), chatAuthorityRules()]);
  const verse = await model.fetchVerseById(id, { columns: VERSE_AUTHORITY_COLUMNS });
  if (!verse || !rules.isActiveChannelHubRow(verse) || Number(verse.verse_id) !== id) return deny();
  if (Number(verse.owner_user_id) === Number(userId)) return allow();
  const membership = await model.fetchActiveMembership(id, userId);
  if (membership && Number(membership.verse_id) === id && Number(membership.user_id) === Number(userId)
    && rules.normalizeChannelHubRole({ membershipRole: membership.role, isOwner: false })) return allow();
  if (predefinedSeat && verse.is_predefined === true && await holdsPredefinedSeat(userId, verse)) return allow();
  return deny();
}

/**
 * 2.2.19y: a built-in (predefined) Verse's posts reach the Joined feed of whoever holds an active persona of its
 * template, unscoped or scoped to it: the read rule's seat (`viewerSeatPersona`), the test that admits its posts to
 * that feed. Many of those seats predate memberships, so `verse.stats` on a built-in Verse admits that seat too.
 */
async function holdsPredefinedSeat(userId, verse) {
  const [client, { viewerSeatPersona }] = await Promise.all([db(), import("../roraArch/contracts/versePostReadRule.js")]);
  const { data, error } = await client.from("verse_sub_accounts").select(SEAT_COLUMNS)
    .eq("user_id", Number(userId)).is("deactivated_at", null).is("purged_at", null).limit(200);
  if (error) throw error;
  return viewerSeatPersona(verse, userId, null, data || []) != null;
}

const AUTHORIZERS = Object.freeze({
  [TOPIC.INBOX]: (userId) => authorizeSelf(userId),
  [TOPIC.MESSAGES_UNREAD]: (userId) => authorizeSelf(userId),
  [TOPIC.PROFILE_ACTIVITY]: (userId) => authorizeSelf(userId),
  [TOPIC.MESSAGES_THREAD]: authorizeMessagesThread,
  [TOPIC.MESSAGES_TYPING]: authorizeMessagesThread,
  [TOPIC.LOOKINTO_THREAD]: authorizeLookIntoThread,
  [TOPIC.VERSE_CONFIG]: authorizeVerseConfig,
  [TOPIC.VERSE_CHAT]: (userId, params) => authorizeVerseChatScope(userId, params, "read"),
  [TOPIC.VERSE_PRESENCE]: (userId, params) => authorizeVerseChatScope(userId, params, "presence"),
  [TOPIC.POSTS_PUBLICATION]: (userId) => authorizeSelf(userId),
  [TOPIC.VERSE_FEED]: authorizeVerseFeed,
  // List 02 S1: whoever may read the Verse's posts, which is the feed's audience. 2.2.19y: on a built-in Verse, also
  // whoever holds its seat (`holdsPredefinedSeat`); a user Verse's rule is the feed doorbell's, unchanged.
  [TOPIC.VERSE_STATS]: (userId, params) => authorizeVerseFeed(userId, params, { predefinedSeat: true }),
  // List 03 part 2: self-scoped; the hub delivers only events addressed to this account.
  [TOPIC.CALLS_INCOMING]: (userId) => authorizeSelf(userId),
  [TOPIC.HELD_TEXT]: (userId) => authorizeSelf(userId),
});

/**
 * May this user subscribe to this topic, right now?
 *
 * Never throws. An unexpected failure inside a domain authority is reported as
 * `unavailable`, never as permission — a database outage must not silently open
 * a subscription, and it must not be recorded as a refusal either.
 */
export async function authorizeTopic({ userId, topic }) {
  const parsed = parseTopic(topic);
  if (!parsed) return { ok: false, code: SUB_ERROR.INVALID_TOPIC };
  if (!userId) return { ok: false, code: SUB_ERROR.FORBIDDEN };

  const authorizer = authorizerFor(parsed.flow);
  if (!authorizer) return { ok: false, code: SUB_ERROR.INVALID_TOPIC };

  try {
    const verdict = await authorizer(userId, parsed.params);
    return verdict?.ok ? { ok: true, parsed } : { ok: false, code: verdict?.code || SUB_ERROR.FORBIDDEN };
  } catch (error) {
    logger.warn({ err: error, flow: parsed.flow }, "[realtime] topic authorization failed");
    return { ok: false, code: SUB_ERROR.UNAVAILABLE };
  }
}

/**
 * Is a topic self-scoped — i.e. does delivery depend on the subscriber's own
 * identity rather than on a shared coordinate?
 *
 * The fan-out side needs this: an `inbox` event is addressed to one account, so
 * it must never be delivered to every connection that happens to hold the
 * string "inbox".
 */
export function isSelfScopedTopic(topic) {
  const parsed = parseTopic(topic);
  if (!parsed) return false;
  return parsed.flow === TOPIC.INBOX
    || parsed.flow === TOPIC.MESSAGES_UNREAD
    || parsed.flow === TOPIC.PROFILE_ACTIVITY
    || parsed.flow === TOPIC.POSTS_PUBLICATION
    || parsed.flow === TOPIC.CALLS_INCOMING
    || parsed.flow === TOPIC.HELD_TEXT;
}

// Test seam, matching the `__deps` convention used elsewhere in this codebase.
// It exists for ONE case that cannot be produced from real data safely: proving
// that an authority OUTAGE is not mistaken for a revocation. Everything else —
// including real revocation — is tested by changing real rows.
const authorizerOverrides = new Map();

function authorizerFor(flow) {
  return authorizerOverrides.get(flow) || AUTHORIZERS[flow] || null;
}

export const __test = Object.freeze({
  parseScopeKey,
  AUTHORIZERS,
  setAuthorizerOverride(flow, fn) {
    if (fn) authorizerOverrides.set(flow, fn);
    else authorizerOverrides.delete(flow);
  },
  clearAuthorizerOverrides() { authorizerOverrides.clear(); },
});
