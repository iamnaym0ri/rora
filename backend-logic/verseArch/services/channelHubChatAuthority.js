import { assertRecipeCompatibility, RecipeCompatibilityError } from "../shared/recipeCompatibilityGate.js";
// Channel Hub chat authority boundary.
//
// This module is deliberately dependency-injected: production supplies the
// existing verseModel, while contract tests supply an in-memory model.  The
// resolver performs no writes and returns only rows that have been bound to one
// request Verse.  Callers must authorize here before reading or mutating chat
// state.

import { VERSE_CAPABILITY, VERSE_ROLE, can, resolveRoleAlias, resolveVerseActor } from "../authority/verseAuthority.js";

export const CHAT_AUTHORITY_CODES = Object.freeze({
  INVALID_COORDINATE: "CHAT_COORDINATE_INVALID",
  TARGET_UNAVAILABLE: "CHAT_TARGET_UNAVAILABLE",
  ACCESS_DENIED: "CHAT_ACCESS_DENIED",
  AUTHORITY_UNAVAILABLE: "CHAT_AUTHORITY_UNAVAILABLE",
  // H11 — a member whose mute has not expired. Distinct from ACCESS_DENIED so
  // the client can say "you're muted until X" rather than "you can't post here",
  // which is a different and permanent-sounding thing.
  MUTED: "CHAT_MUTED",
  // Phase 6 — the actor holds a CUSTOM ROLE whose bundle does not carry
  // `verse.chat.write`. Distinct from ACCESS_DENIED (which is about the
  // coordinate) and from MUTED (which is temporary and lifts itself): this is a
  // standing property of the role the owner put them in, and it lifts only when
  // the owner changes the role or its bundle.
  ROLE_CANNOT_POST: "CHAT_ROLE_CANNOT_POST",
});

export class ChannelHubChatAuthorityError extends Error {
  constructor(code, httpStatus, message) {
    super(message);
    this.name = "ChannelHubChatAuthorityError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function fail(code, httpStatus, message) {
  throw new ChannelHubChatAuthorityError(code, httpStatus, message);
}

export function normalizeChatNumericId(value, { required = true } = {}) {
  if (value == null || value === "") {
    if (!required) return null;
    return fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
  }
  const raw = typeof value === "string" ? value.trim() : value;
  if (typeof raw === "string" && !/^\d+$/.test(raw)) {
    return fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
  }
  const numeric = Number(raw);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) {
    return fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
  }
  return numeric;
}

function normalizeMessageId(value) {
  if (value == null || value === "") return null;
  const normalized = String(value).trim();
  if (!normalized || normalized.length > 128) {
    return fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
  }
  return normalized;
}

// COMMAND PANEL V2 — Phase 1.
//
// This collapse is mirrored, statement for statement, by the DATABASE function
// `assert_channel_hub_attachment_write_authority`, which cannot be changed
// without a migration. It is therefore the FLOOR the whole authority model had
// to agree with, not a layer free to widen: it is the reason `admin`, `cohost`,
// `co_host`, `co-host`, `host` and `steward` resolve to no role anywhere, since
// an active member holding one of those strings cannot write here no matter what
// any other layer says. The output vocabulary — `owner` | `mod` | `member` |
// null — is unchanged and is exactly the shared authority's canonical set, with
// `guest` spelled as `null` for this function's existing callers.
export function normalizeChannelHubRole({ membershipRole, isOwner }) {
  if (isOwner === true) return VERSE_ROLE.OWNER;
  const role = resolveRoleAlias(membershipRole);
  if (role === VERSE_ROLE.MOD) return VERSE_ROLE.MOD;
  if (role === VERSE_ROLE.MEMBER) return VERSE_ROLE.MEMBER;
  return null;
}

// Shared projection fence for message senders, presence identities, and member
// rails. With memberships omitted it returns every subaccount owned by the
// Verse (including historical members). With memberships supplied it also
// requires the membership and subaccount to agree on Verse, user, and id.
export function selectVerseBoundSubaccountIds({ verseId, memberships = null, subaccounts = [] } = {}) {
  const numericVerseId = normalizeChatNumericId(verseId);
  const subaccountById = new Map();
  for (const subaccount of subaccounts || []) {
    const id = normalizeChatNumericId(subaccount?.id, { required: false });
    if (id == null || Number(subaccount?.verse_id) !== numericVerseId) continue;
    subaccountById.set(id, subaccount);
  }
  if (!Array.isArray(memberships)) return Array.from(subaccountById.keys());

  return Array.from(new Set(memberships.flatMap((membership) => {
    if (Number(membership?.verse_id) !== numericVerseId) return [];
    const subaccountId = normalizeChatNumericId(membership?.subaccount_id, { required: false });
    const subaccount = subaccountById.get(subaccountId);
    if (!subaccount || Number(subaccount.user_id) !== Number(membership?.user_id)) return [];
    return [subaccountId];
  })));
}

// VERSE-B6 C6-CH-GRANT: `granted` = the actor holds the owner's active grant
// for this channel (owner Q6). A grant admits its holder to the channel's read
// and write policies, announcements included; it never stands in for a role
// (no role, no access) and lifts nothing else.
export function channelPolicyAllows({ policy, role, postingMode = null, action = "read", granted = false }) {
  if (!role) return false;
  if (role === "owner") return true;
  if (granted === true) return true;
  const effective = action === "write" && String(postingMode || "").trim().toLowerCase() === "announcements"
    ? "owner"
    : String(policy || "").trim().toLowerCase();
  if (effective === "members") return role === "member" || role === "mod";
  if (effective === "mod") return role === "mod";
  if (effective === "owner") return false;
  return false;
}

/**
 * PHASE 7.1 §7.2 — what the COMPOSER should render for one channel.
 *
 * ─── THE DEFECT THIS CLOSES ─────────────────────────────────────────────────
 *
 * Phase 6 §I1, its own highest-value follow-up. `resolveChannelHubChatAuthority`
 * enforces the mute and the custom-role restriction at the write. But
 * `wallSummaryService.buildPostingState` and `dockService.buildPostingState`
 * called `channelPolicyAllows` DIRECTLY — the policy helper, not the authority —
 * so they saw only the channel's policy and the actor's role.
 *
 * A muted member's composer therefore rendered `enabled`. They typed a message,
 * pressed send, and got a 403. The restriction WAS enforced; it was invisible to
 * the person it applied to until they hit it, which is the report's own
 * "a restricted member who does not know they are restricted will conclude the
 * product is broken."
 *
 * ─── WHY ONE FUNCTION COVERS ALL THREE RESTRICTIONS ─────────────────────────
 *
 * The mute, Phase 6's role-scoped chat restriction, and slow mode are three
 * different reasons for one answer: this person cannot post here right now. The
 * write path already collapses them at a single point. This mirrors that point,
 * STATEMENT FOR STATEMENT and in the same order, so the composer and the API can
 * only disagree if someone changes one and not the other — and a fourth
 * restriction added at the write is a one-line addition here rather than a
 * second place to remember.
 *
 * ─── PHASE 7.2 §5.3 — AND NOW IT NAMES WHICH ONE ────────────────────────────
 *
 * 7.1 deliberately returned a bare `read_only` and recorded the follow-up:
 * `switchboardReadableChannelSummarySchema` is `.strict()`, so carrying a reason
 * meant widening the wire contract, the dock contract and the surfaces that read
 * them. It costed the work at four files and one enum. That is what this is.
 *
 * WHY IT IS WORTH IT, in the member's words rather than the schema's: "you can't
 * post here" and "you're muted until 4pm" are different messages. The first is
 * permanent-sounding and unactionable, and a member who reads it concludes the
 * product is broken or that they have been quietly removed. The second expires,
 * and says so. The refusal at the WRITE has always known the difference
 * (`CHAT_MUTED` versus `CHAT_ROLE_CANNOT_POST`); this carries the same
 * distinction to the surface a member sees FIRST.
 *
 * ─── ONE RESOLVER, TWO SHAPES ───────────────────────────────────────────────
 *
 * `resolveChannelPostingState` still exists and still returns the bare token,
 * because two call sites and every existing test read it. It is now a projection
 * of `resolveChannelPostingRestriction` rather than a second implementation —
 * the two cannot disagree about whether someone may post, because only one of
 * them decides.
 *
 * PURE, and no reads: every argument is already loaded by the caller's own
 * authority evaluation, so this costs nothing per channel.
 */
export const CHANNEL_POSTING_RESTRICTION = Object.freeze({
  /** The channel's own write policy or announcements mode excludes this role. */
  CHANNEL_POLICY: "channel_policy",
  /** A moderator mute that has not expired. Temporary, and it carries its own expiry. */
  MUTED: "muted",
  /** A custom role whose bundle does not carry `verse.chat.write`. Standing, not temporary. */
  ROLE_CANNOT_POST: "role_cannot_post",
});

export function resolveChannelPostingRestriction({ channel, role, isOwner = false, membership = null, verse = null, granted = false, now = Date.now() } = {}) {
  const restricted = (restriction, until = null) => Object.freeze({
    postingState: "read_only",
    restriction,
    // Present ONLY for a restriction that expires. A `null` here is not "we do
    // not know when" — it is "this one does not lift on its own", which is the
    // difference a member needs and the reason it is not a blanket field.
    restrictedUntil: until,
  });
  const allowed = Object.freeze({ postingState: "enabled", restriction: null, restrictedUntil: null });

  // The order is the WRITE PATH'S order, statement for statement. A member who
  // is both muted and in a channel they could never post in is told about the
  // channel, exactly as the API would refuse them for the channel.
  if (!channelPolicyAllows({
    action: "write",
    policy: channel?.write_policy,
    postingMode: channel?.posting_mode,
    role,
    granted,
  })) return restricted(CHANNEL_POSTING_RESTRICTION.CHANNEL_POLICY);

  // Owner is exempt, for the reason the write path gives: `moderateChannelHubMember`
  // refuses to moderate the canonical owner at all, so a muted-owner row can only
  // be drift, and honouring it would let bad data lock an owner out of their own
  // Verse.
  if (isOwner) return allowed;

  const mute = resolveMuteState(membership, now);
  if (mute.muted) return restricted(CHANNEL_POSTING_RESTRICTION.MUTED, mute.until);

  const actor = resolveVerseActor({
    viewerUserId: membership?.user_id ?? null,
    ownerUserId: verse?.owner_user_id ?? null,
    membership,
    customRoles: verse?.governance?.roles ?? null,
  });
  if (!can(actor, VERSE_CAPABILITY.CHAT_WRITE)) {
    return restricted(CHANNEL_POSTING_RESTRICTION.ROLE_CANNOT_POST);
  }

  return allowed;
}

/** The bare token. A projection of the resolver above, never a second decision. */
export function resolveChannelPostingState(input = {}) {
  return resolveChannelPostingRestriction(input).postingState;
}

function targetUnavailable() {
  return fail(CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404, "Chat target unavailable");
}

function accessDenied() {
  return fail(CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403, "Chat access denied");
}

/**
 * H11 — READ the mute that moderation writes.
 *
 * `moderateChannelHubMember` has always written `metadata.muted_until` (plus
 * `muted_by`, `muted_at`, `mute_note`), and NOTHING read it. A moderator muted
 * someone, got a success response and an audit entry, and the member kept
 * posting. A control that records intent without enforcing it is worse than no
 * control, because it reports success — and `channelHubMemberModeration.test.mjs`
 * certified the storage, so the failure had green cover.
 *
 * Expiry is LAZY on purpose: the stored value is an absolute ISO instant, so an
 * elapsed mute simply stops matching. There is no sweeper to schedule, no clock
 * to keep in sync, and an unreachable cleanup job cannot resurrect a mute.
 *
 * An unparseable `muted_until` is treated as NOT muted. The alternative — fail
 * closed — would let one malformed metadata write silence a member permanently
 * with no control anywhere to lift it.
 *
 * @returns {{muted: boolean, until: string|null}}
 */
export function resolveMuteState(membership, now = Date.now()) {
  const metadata = membership && typeof membership.metadata === "object" && membership.metadata
    ? membership.metadata
    : null;
  const raw = metadata?.muted_until;
  if (!raw) return { muted: false, until: null };
  const until = Date.parse(String(raw));
  if (!Number.isFinite(until)) return { muted: false, until: null };
  if (until <= now) return { muted: false, until: null };
  return { muted: true, until: new Date(until).toISOString() };
}

export function isActiveChannelHubRow(row) {
  return String(row?.status || "").trim().toLowerCase() === "active";
}

// Pure batch evaluator for aggregate reads. It deliberately shares the direct
// resolver's role/policy primitives, but accepts already-loaded candidates so
// a wall page never calls the database-backed resolver once per channel.
export function evaluateChannelHubReadCandidates({
  verse,
  verseId,
  actorUserId,
  membership,
  rooms = [],
  channels = [],
  privateRoomMemberIds = [],
  // VERSE-B6 C6-CH-GRANT: channel ids the actor holds an active grant for.
  grantedChannelIds = [],
} = {}) {
  const numericVerseId = normalizeChatNumericId(verseId);
  const numericUserId = normalizeChatNumericId(actorUserId);
  if (!verse || !isActiveChannelHubRow(verse) || Number(verse.verse_id) !== numericVerseId) {
    targetUnavailable();
  }
  if (
    !membership
    || !isActiveChannelHubRow(membership)
    || Number(membership.verse_id) !== numericVerseId
    || Number(membership.user_id) !== numericUserId
  ) accessDenied();

  const isOwner = Number(verse.owner_user_id) === numericUserId;
  const role = normalizeChannelHubRole({ membershipRole: membership.role, isOwner });
  if (!role) accessDenied();

  const admittedPrivateRooms = new Set(
    (privateRoomMemberIds || []).map(Number).filter(Number.isSafeInteger),
  );
  const grantedChannels = new Set(
    (grantedChannelIds || []).map(Number).filter(Number.isSafeInteger),
  );
  const roomById = new Map();
  for (const room of rooms || []) {
    const roomId = normalizeChatNumericId(room?.id, { required: false });
    if (
      roomId == null
      || Number(room?.verse_id) !== numericVerseId
      || !isActiveChannelHubRow(room)
    ) continue;
    roomById.set(roomId, room);
  }

  const readable = [];
  const omitted = [];
  for (const channel of channels || []) {
    const channelId = normalizeChatNumericId(channel?.id, { required: false });
    const roomId = normalizeChatNumericId(channel?.room_id, { required: false });
    const room = roomId == null ? null : roomById.get(roomId);
    const hierarchyValid = channelId != null
      && !!room
      && Number(channel?.verse_id) === numericVerseId
      && isActiveChannelHubRow(channel);
    const privateAllowed = hierarchyValid
      && (room.is_private !== true || isOwner || admittedPrivateRooms.has(roomId));
    const granted = channelId != null && grantedChannels.has(channelId);
    const policyAllowed = privateAllowed && channelPolicyAllows({
      action: "read",
      policy: channel?.read_policy,
      role,
      granted,
    });
    if (policyAllowed) readable.push({ room, channel, granted });
    else omitted.push({ channelId, roomId });
  }

  return { verse, membership, role, isOwner, readable, omitted, grantedChannels };
}

/**
 * Build the single target/actor resolver used by canonical explicit-ID chat
 * reads, writes, presence and read markers.
 */
export function createChannelHubChatAuthority({ model }) {
  if (!model) throw new TypeError("channel chat authority requires a model");

  return async function resolveChannelHubChatAuthority({
    requestVerseId,
    actorUserId,
    roomId = null,
    channelId = null,
    channelSlug = null,
    action = "read",
    requireChannel = false,
    senderSubaccountId = null,
    replyToMessageId = null,
  } = {}) {
    try {
      const verseId = normalizeChatNumericId(requestVerseId);
      const userId = normalizeChatNumericId(actorUserId);
      const requestedRoomId = normalizeChatNumericId(roomId, { required: false });
      const requestedChannelId = normalizeChatNumericId(channelId, { required: false });
      const requestedSenderId = normalizeChatNumericId(senderSubaccountId, { required: false });
      const replyId = normalizeMessageId(replyToMessageId);
      const normalizedAction = String(action || "read").trim().toLowerCase();
      if (!new Set(["read", "write", "presence", "read_marker", "access_request"]).has(normalizedAction)) {
        fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
      }
      if (requestedRoomId == null && requestedChannelId == null) {
        fail(CHAT_AUTHORITY_CODES.INVALID_COORDINATE, 400, "Invalid chat coordinates");
      }

      const verse = await model.fetchVerseById(verseId);
      if (!verse || !isActiveChannelHubRow(verse)) targetUnavailable();

      let channel = null;
      if (requestedChannelId != null) {
        channel = await model.getVerseChannelById({ channelId: requestedChannelId });
      } else if (requestedRoomId != null && String(channelSlug || "").trim()) {
        channel = await model.getVerseChannelByRoomAndSlug({
          roomId: requestedRoomId,
          slug: String(channelSlug).trim().toLowerCase(),
        });
      }
      if ((requestedChannelId != null || String(channelSlug || "").trim()) && !channel) targetUnavailable();
      if (requireChannel && !channel) targetUnavailable();
      if (channel && !isActiveChannelHubRow(channel)) targetUnavailable();

      const authoritativeRoomId = requestedRoomId ?? normalizeChatNumericId(channel?.room_id);
      const room = await model.getVerseRoomById({ roomId: authoritativeRoomId });
      if (!room || !isActiveChannelHubRow(room)) targetUnavailable();

      if (Number(room.verse_id) !== verseId) targetUnavailable();
      if (channel) {
        if (Number(channel.verse_id) !== verseId) targetUnavailable();
        if (Number(channel.room_id) !== Number(room.id)) targetUnavailable();
        if (requestedChannelId != null && Number(channel.id) !== requestedChannelId) targetUnavailable();
      }

      const membership = await model.fetchActiveMembership(verseId, userId);
      if (!membership || Number(membership.verse_id) !== verseId || Number(membership.user_id) !== userId) {
        accessDenied();
      }
      const isOwner = Number(verse.owner_user_id) === userId;
      const role = normalizeChannelHubRole({ membershipRole: membership.role, isOwner });
      if (!role) accessDenied();

      if (room.is_private === true && !isOwner) {
        const roomMember = await model.isRoomMember({ roomId: room.id, userId });
        // A Verse member who is not admitted to a private room must not be
        // able to distinguish that room from an unavailable coordinate.
        if (!roomMember) targetUnavailable();
      }

      // Access requests intentionally do not require the requester to already
      // satisfy the restricted channel's read policy; every hierarchy,
      // membership, private-room, and subaccount binding still applies.
      let granted = false;
      if (channel && normalizedAction !== "access_request") {
        const isWrite = normalizedAction === "write";
        const policyInput = {
          action: isWrite ? "write" : "read",
          policy: isWrite ? channel.write_policy : channel.read_policy,
          postingMode: channel.posting_mode,
          role,
        };
        let allowed = channelPolicyAllows(policyInput);
        // VERSE-B6 C6-CH-GRANT: read only when the policy alone refuses.
        if (!allowed && role !== "owner" && typeof model.hasActiveChannelGrant === "function") {
          granted = await model.hasActiveChannelGrant({ channelId: channel.id, userId, verseId });
          allowed = channelPolicyAllows({ ...policyInput, granted });
        }
        if (!allowed) accessDenied();
      }

      // H11 — the mute is enforced HERE, at the one place Channel Hub chat is
      // written. `action: "write"` is used at exactly one call site
      // (`verseService.sendChatMessage`), and the legacy branch beside it
      // refuses Channel Hub outright, so this is the complete write surface for
      // the restriction rather than one of several.
      //
      // Reads, presence and read-markers are deliberately untouched: a muted
      // member is silenced, not ejected. Owner is exempt because
      // `moderateChannelHubMember` refuses to moderate the canonical owner at
      // all — a muted-owner row can only be drift, and honouring it would let
      // bad data lock an owner out of their own Verse.
      if (normalizedAction === "write" && !isOwner) {
        const mute = resolveMuteState(membership);
        if (mute.muted) {
          fail(CHAT_AUTHORITY_CODES.MUTED, 403, `You're muted in this Verse until ${mute.until}.`);
        }

        // Phase 6 — a CUSTOM ROLE's bundle is read HERE, for the same reason and
        // in the same place as the mute: this is the one authority every Channel
        // Hub write passes through (`verseService.sendChatMessage`,
        // `reliableSendService` and `attachmentService` all resolve it with
        // `action: "write"`), and both the verse row and the membership row are
        // already loaded, so the check costs no read.
        //
        // Without this, a custom role that OMITS `verse.chat.write` would be
        // storage with no reader — the panel would dim the composer and the API
        // would accept the post. That is the exact defect this phase exists to
        // not repeat.
        //
        // Nothing changes for a built-in role: `owner` is exempt above, and both
        // the `mod` and `member` bundles carry `verse.chat.write`, so every live
        // membership row in the platform answers exactly as it did before.
        const chatActor = resolveVerseActor({
          viewerUserId: userId,
          ownerUserId: verse.owner_user_id ?? null,
          membership,
          customRoles: verse.governance?.roles ?? null,
        });
        if (!can(chatActor, VERSE_CAPABILITY.CHAT_WRITE)) {
          fail(
            CHAT_AUTHORITY_CODES.ROLE_CANNOT_POST,
            403,
            "Your role in this Verse doesn't include posting in chat.",
          );
        }
      }

      let senderSubaccount = null;
      if (["write", "presence", "access_request"].includes(normalizedAction)) {
        if (membership.subaccount_id == null || membership.subaccount_id === "") accessDenied();
        const membershipSubaccountId = normalizeChatNumericId(membership.subaccount_id);
        if (normalizedAction === "write" && requestedSenderId != null && requestedSenderId !== membershipSubaccountId) accessDenied();
        senderSubaccount = await model.fetchSubAccountById({ subAccId: membershipSubaccountId });
        if (!senderSubaccount) accessDenied();
        if (Number(senderSubaccount.id) !== membershipSubaccountId) accessDenied();
        if (Number(senderSubaccount.user_id) !== userId) accessDenied();
        if (senderSubaccount.verse_id == null || Number(senderSubaccount.verse_id) !== verseId) accessDenied();
      }

      let replyTarget = null;
      if (replyId != null) {
        replyTarget = await model.getVerseChatMessageById({ messageId: replyId });
        if (!replyTarget) targetUnavailable();
        if (Number(replyTarget.room_id) !== Number(room.id)) targetUnavailable();
        if (channel) {
          if (Number(replyTarget.channel_id) !== Number(channel.id)) targetUnavailable();
        } else if (replyTarget.channel_id != null) {
          targetUnavailable();
        }
      }

      if (normalizedAction === "write") assertRecipeCompatibility(verse.compiled_payload);
      return {
        verse,
        verseId,
        room,
        channel,
        membership,
        role,
        isOwner,
        granted,
        senderSubaccount,
        replyTarget,
      };
    } catch (error) {
      if (error instanceof ChannelHubChatAuthorityError || error instanceof RecipeCompatibilityError) throw error;
      throw new ChannelHubChatAuthorityError(
        CHAT_AUTHORITY_CODES.AUTHORITY_UNAVAILABLE,
        503,
        "Chat authority unavailable"
      );
    }
  };
}
