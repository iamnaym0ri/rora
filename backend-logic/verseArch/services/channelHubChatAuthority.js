// Channel Hub chat authority boundary.
//
// This module is deliberately dependency-injected: production supplies the
// existing verseModel, while contract tests supply an in-memory model.  The
// resolver performs no writes and returns only rows that have been bound to one
// request Verse.  Callers must authorize here before reading or mutating chat
// state.

export const CHAT_AUTHORITY_CODES = Object.freeze({
  INVALID_COORDINATE: "CHAT_COORDINATE_INVALID",
  TARGET_UNAVAILABLE: "CHAT_TARGET_UNAVAILABLE",
  ACCESS_DENIED: "CHAT_ACCESS_DENIED",
  AUTHORITY_UNAVAILABLE: "CHAT_AUTHORITY_UNAVAILABLE",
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

export function normalizeChannelHubRole({ membershipRole, isOwner }) {
  if (isOwner === true) return "owner";
  const role = String(membershipRole || "").trim().toLowerCase();
  if (role === "mod" || role === "moderator") return "mod";
  if (role === "member") return "member";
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

export function channelPolicyAllows({ policy, role, postingMode = null, action = "read" }) {
  if (!role) return false;
  if (role === "owner") return true;
  const effective = action === "write" && String(postingMode || "").trim().toLowerCase() === "announcements"
    ? "owner"
    : String(policy || "").trim().toLowerCase();
  if (effective === "members") return role === "member" || role === "mod";
  if (effective === "mod") return role === "mod";
  if (effective === "owner") return false;
  return false;
}

function targetUnavailable() {
  return fail(CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE, 404, "Chat target unavailable");
}

function accessDenied() {
  return fail(CHAT_AUTHORITY_CODES.ACCESS_DENIED, 403, "Chat access denied");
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
    const policyAllowed = privateAllowed && channelPolicyAllows({
      action: "read",
      policy: channel?.read_policy,
      role,
    });
    if (policyAllowed) readable.push({ room, channel });
    else omitted.push({ channelId, roomId });
  }

  return { verse, membership, role, isOwner, readable, omitted };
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
      if (channel && normalizedAction !== "access_request") {
        const isWrite = normalizedAction === "write";
        const allowed = channelPolicyAllows({
          action: isWrite ? "write" : "read",
          policy: isWrite ? channel.write_policy : channel.read_policy,
          postingMode: channel.posting_mode,
          role,
        });
        if (!allowed) accessDenied();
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

      return {
        verse,
        verseId,
        room,
        channel,
        membership,
        role,
        isOwner,
        senderSubaccount,
        replyTarget,
      };
    } catch (error) {
      if (error instanceof ChannelHubChatAuthorityError) throw error;
      throw new ChannelHubChatAuthorityError(
        CHAT_AUTHORITY_CODES.AUTHORITY_UNAVAILABLE,
        503,
        "Chat authority unavailable"
      );
    }
  };
}
