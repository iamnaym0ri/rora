import { configProvider } from "../../configCore/configProvider.js";
import { getRolloutFlags } from "../../configCore/rolloutFlags.js";
import {
  ChannelHubChatAuthorityError,
  CHAT_AUTHORITY_CODES,
  resolveChannelPostingRestriction,
  evaluateChannelHubReadCandidates,
  selectVerseBoundSubaccountIds,
} from "../../services/channelHubChatAuthority.js";
import { canonicalChatChannelKey } from "../../services/channelHubChatLane.js";
import { CHANNEL_HUB_DOCK_LIMITS } from "./dockLimits.js";
import {
  CHANNEL_HUB_DOCK_ERROR_CODES,
  ChannelHubDockError,
  dockError,
} from "./dockErrors.js";
import { channelHubDockModel } from "./dockModel.js";
import { channelHubDockProjectionSchema } from "./dockSchemas.js";

// Config Provider identity = 4 reads. The dock model = 13 fixed reads.
// The count does not vary with empty/one/max activity, presence, or attachment
// rows. The attachment RPC is invoked with a non-matching sentinel when empty.
const FIXED_PRODUCTION_QUERY_COUNT = 17;

function capacityError() {
  return dockError(
    CHANNEL_HUB_DOCK_ERROR_CODES.CAPACITY_EXCEEDED,
    503,
    "Live dock temporarily unavailable",
  );
}

function assertCompleteBatch(result, max) {
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  const count = Number(result?.count);
  if (!Number.isSafeInteger(count) || count < 0 || count > max || rows.length !== count) {
    throw capacityError();
  }
  return rows;
}

function isoTimestamp(value) {
  const millis = Date.parse(String(value || ""));
  return Number.isFinite(millis) ? new Date(millis).toISOString() : null;
}

function boundedText(value, max) {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : "";
}

function profileData(row) {
  return row?.profiledata && typeof row.profiledata === "object" && !Array.isArray(row.profiledata)
    ? row.profiledata
    : {};
}

function memberMini(row) {
  const subaccountId = Number(row?.id);
  if (!Number.isSafeInteger(subaccountId) || subaccountId <= 0) return null;
  const profile = profileData(row);
  const displayName = boundedText(
    profile.displayName || profile.display_name || profile.username,
    96,
  );
  return displayName ? { subaccountId, displayName } : null;
}

function runtimeRecipeKey(runtime) {
  return boundedText(runtime?.projection?.manifest?.recipe?.key, 120).toLowerCase() || null;
}

function mapAuthorityError(error) {
  if (!(error instanceof ChannelHubChatAuthorityError)) return null;
  if (error.code === CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE) {
    return dockError(
      CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE,
      404,
      "Live dock target unavailable",
    );
  }
  if (error.code === CHAT_AUTHORITY_CODES.ACCESS_DENIED) {
    return dockError(
      CHANNEL_HUB_DOCK_ERROR_CODES.ACCESS_DENIED,
      403,
      "Live dock access denied",
    );
  }
  return dockError(
    CHANNEL_HUB_DOCK_ERROR_CODES.UNAVAILABLE,
    503,
    "Live dock temporarily unavailable",
  );
}

// PHASE 7.1 §7.2 — asks the AUTHORITY, not the policy helper.
//
// Phase 6 §I1: this function used to call `channelPolicyAllows` directly, so it
// saw the channel's policy and the actor's role and nothing else. A muted member
// got `enabled`, typed, sent, and received a 403. The mute, the role-scoped chat
// restriction and slow mode are all invisible to a policy check; they are all
// visible to `resolveChannelPostingState`, which mirrors the write path.
//
// Every argument is already loaded by the caller's authority evaluation, so this
// is the same number of database reads it was before: zero.
// PHASE 7.2 §5.3 — and it now returns the REASON beside the state. See the
// identical note in `wallSummaryService`: same call, same zero reads, one more
// field, and a fourth restriction added at the write path arrives here for free.
function buildPostingState(channel, role, { membership = null, isOwner = false, verse = null, granted = false } = {}) {
  return resolveChannelPostingRestriction({ channel, role, isOwner, membership, verse, granted });
}
// VERSE-B6 C6-CH-GRANT: the member's owner grants in this Verse, when the
// model can read them (production does; isolated test models may not).
async function loadGrantedChannelIds(model, { verseId, userId }) {
  return typeof model.listActiveChannelGrants === "function"
    ? model.listActiveChannelGrants({ verseId, userId })
    : [];
}


/** The composer fields. Optional members are omitted, never nulled — see the wall service. */
function posting(channel, authority) {
  const state = buildPostingState(channel, authority.role, {
    membership: authority.membership,
    isOwner: authority.isOwner,
    verse: authority.verse,
    // VERSE-B6 C6-CH-GRANT: the owner's grant for this member and channel.
    granted: authority.grantedChannels?.has(Number(channel?.id)) === true,
  });
  return {
    postingState: state.postingState,
    ...(state.restriction ? { postingRestriction: state.restriction } : {}),
    ...(state.restrictedUntil ? { postingRestrictedUntil: state.restrictedUntil } : {}),
  };
}

function buildPresence({
  rows,
  memberships,
  subaccounts,
  verseId,
  nowMillis,
}) {
  const validIds = new Set(selectVerseBoundSubaccountIds({
    verseId,
    memberships,
    subaccounts,
  }).map(Number));
  const subaccountById = new Map(subaccounts.map((row) => [Number(row.id), row]));
  const latestById = new Map();
  for (const row of rows) {
    const subaccountId = Number(row?.subaccount_id);
    const lastSeenAt = isoTimestamp(row?.last_seen_at);
    if (!validIds.has(subaccountId) || !lastSeenAt) continue;
    const current = latestById.get(subaccountId);
    if (!current || current.lastSeenAt < lastSeenAt) {
      latestById.set(subaccountId, { subaccountId, lastSeenAt });
    }
  }
  const ordered = [...latestById.values()].sort(
    (left, right) => right.lastSeenAt.localeCompare(left.lastSeenAt)
      || left.subaccountId - right.subaccountId,
  );
  const members = ordered
    .map((row) => memberMini(subaccountById.get(row.subaccountId)))
    .filter(Boolean)
    .slice(0, CHANNEL_HUB_DOCK_LIMITS.MAX_MEMBER_MINIS);
  const output = { activeCount: ordered.length };
  if (members.length) output.members = members;
  if (ordered.length) {
    const earliestExpiry = Math.min(...ordered.map(
      (row) => Date.parse(row.lastSeenAt)
        + CHANNEL_HUB_DOCK_LIMITS.PRESENCE_WINDOW_SECONDS * 1000,
    ));
    if (earliestExpiry > nowMillis) output.expiresAt = new Date(earliestExpiry).toISOString();
  }
  return output;
}

function safeAttachment(binding) {
  const id = String(binding?.attachmentId || "");
  const name = boundedText(binding?.displayName, 240);
  const mediaClass = String(binding?.mediaClass || "").toLowerCase();
  const mimeType = boundedText(binding?.mimeType, 128);
  const sizeBytes = Number(binding?.sizeBytes);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    || !name
    || !new Set(["image", "document"]).has(mediaClass)
    || !mimeType
    || !Number.isSafeInteger(sizeBytes)
    || sizeBytes < 0
    || sizeBytes > 250_000_000
  ) return null;
  return {
    id,
    name,
    mediaClass,
    mimeType,
    sizeBytes,
    access: { available: true },
  };
}

function buildActivity({
  messages,
  moderationById,
  attachmentByMessage,
  verseId,
  roomId,
  channelId,
}) {
  const safe = [];
  for (const message of messages) {
    const createdAt = isoTimestamp(message?.created_at);
    const sender = message?.sender;
    if (
      !createdAt
      || Number(message?.room_id) !== roomId
      || Number(message?.channel_id) !== channelId
      || Number(message?.sender_subaccount_id) !== Number(sender?.id)
      || Number(sender?.verse_id) !== verseId
    ) continue;
    const messageId = boundedText(message.id, 128);
    if (!messageId) continue;
    const moderation = moderationById.get(String(message.id));
    const restricted = String(moderation?.visibility_state || "visible").toLowerCase() !== "visible"
      || String(moderation?.decision_state || "").toLowerCase() === "pending_review";
    if (restricted) {
      safe.push({ messageId, createdAt, state: "removed" });
      continue;
    }
    const row = { messageId, createdAt, state: "visible" };
    const safeText = boundedText(message.content, 2_000);
    if (safeText) row.safeText = safeText;
    const author = memberMini(sender);
    if (author) row.author = author;
    const attachments = (attachmentByMessage.get(String(message.id)) || [])
      .map(safeAttachment)
      .filter(Boolean)
      .slice(0, CHANNEL_HUB_DOCK_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE);
    if (attachments.length) row.attachments = attachments;
    safe.push(row);
  }
  return safe.reverse();
}

export function makeChannelHubDockService({
  model = channelHubDockModel,
  getRuntimeProjection = (verseId) => configProvider.getVerseRuntimeProjection(
    verseId,
    { flags: getRolloutFlags() },
  ),
  now = () => new Date(),
} = {}) {
  return async function getChannelHubDock({
    verseId,
    actorUserId,
    roomId,
    channelId,
  }) {
    try {
      const generated = now();
      const generatedAt = generated.toISOString();
      const nowMillis = generated.getTime();

      const verse = await model.getVerse({ verseId });
      if (
        !verse
        || Number(verse.verse_id) !== verseId
        || String(verse.status || "").toLowerCase() !== "active"
      ) {
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE,
          404,
          "Live dock target unavailable",
        );
      }
      if (verse.is_predefined === true || verse.owner_user_id == null) {
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.RECIPE_REQUIRED,
          409,
          "Channel Hub recipe required",
        );
      }

      let runtime;
      try {
        runtime = await getRuntimeProjection(verseId);
      } catch {
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.UNAVAILABLE,
          503,
          "Live dock temporarily unavailable",
        );
      }
      if (runtimeRecipeKey(runtime) !== "channel_hub") {
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.RECIPE_REQUIRED,
          409,
          "Channel Hub recipe required",
        );
      }

      const membership = await model.getActiveMembership({
        verseId,
        userId: actorUserId,
      });
      const [room, channel, privateResult] = await Promise.all([
        model.getRoom({ verseId, roomId }),
        model.getChannel({ verseId, roomId, channelId }),
        model.listPrivateRoomMemberships({ userId: actorUserId, roomId }),
      ]);
      const privateRows = assertCompleteBatch(privateResult, 1);
      const authority = evaluateChannelHubReadCandidates({
        verse,
        verseId,
        actorUserId,
        membership,
        rooms: room ? [room] : [],
        channels: channel ? [channel] : [],
        privateRoomMemberIds: privateRows.map((row) => Number(row.room_id)),
        grantedChannelIds: await loadGrantedChannelIds(model, { verseId, userId: actorUserId }),
      });
      if (authority.readable.length !== 1) {
        // One non-enumerating result for missing, archived, cross-Verse,
        // private-outsider, hierarchy mismatch, and target-policy denial.
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.TARGET_UNAVAILABLE,
          404,
          "Live dock target unavailable",
        );
      }

      const messages = await model.listRecentMessages({ roomId, channelId });
      if (!Array.isArray(messages) || messages.length > CHANNEL_HUB_DOCK_LIMITS.ACTIVITY_ROWS) {
        throw capacityError();
      }
      const messageIds = messages.map((message) => String(message?.id || "")).filter(Boolean);
      const [moderationResult, readResult] = await Promise.all([
        model.listModerationStates({ messageIds }),
        model.listReadMarkers({ verseId, userId: actorUserId, channelId }),
      ]);
      const moderationRows = assertCompleteBatch(
        moderationResult,
        CHANNEL_HUB_DOCK_LIMITS.ACTIVITY_ROWS,
      );
      const readRows = assertCompleteBatch(readResult, 1);
      const lastReadAt = isoTimestamp(readRows[0]?.last_read_at);

      const cutoff = new Date(
        nowMillis - CHANNEL_HUB_DOCK_LIMITS.PRESENCE_WINDOW_SECONDS * 1000,
      ).toISOString();
      const channelKey = canonicalChatChannelKey({ verseId, room, channel });
      const [unreadCountRaw, presenceResult, attachmentBindings] = await Promise.all([
        model.countUnreadMessages({
          verseId,
          roomId,
          channelId,
          actorSubaccountId: Number(membership?.subaccount_id) || null,
          lastReadAt,
        }),
        model.listActivePresence({
          verseType: String(verse.template_key),
          channelKey,
          cutoff,
        }),
        model.listMessageAttachments({ messageIds }),
      ]);
      const presenceRows = assertCompleteBatch(
        presenceResult,
        CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN,
      );
      if (
        !Array.isArray(attachmentBindings)
        || attachmentBindings.length > CHANNEL_HUB_DOCK_LIMITS.MAX_ATTACHMENT_BINDINGS
      ) {
        throw capacityError();
      }
      const presenceSubaccountIds = [...new Set(
        presenceRows.map((row) => Number(row?.subaccount_id)).filter(Number.isSafeInteger),
      )];
      const [presenceMembershipResult, subaccountResult] = await Promise.all([
        model.listActiveMembershipsBySubaccount({
          verseId,
          subaccountIds: presenceSubaccountIds,
        }),
        model.listSubaccounts({ verseId, subaccountIds: presenceSubaccountIds }),
      ]);
      const presenceMemberships = assertCompleteBatch(
        presenceMembershipResult,
        CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN,
      );
      const subaccounts = assertCompleteBatch(
        subaccountResult,
        CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN,
      );

      const moderationById = new Map(
        moderationRows.map((row) => [String(row.subject_id), row]),
      );
      const attachmentByMessage = new Map();
      const requestedMessageIds = new Set(messageIds);
      for (const binding of attachmentBindings) {
        const messageId = String(binding?.messageId || "");
        if (!requestedMessageIds.has(messageId)) continue;
        const rows = attachmentByMessage.get(messageId) || [];
        rows.push(binding);
        attachmentByMessage.set(messageId, rows);
      }

      const response = {
        version: 1,
        kind: "dock",
        verseId,
        roomId,
        channelId,
        generatedAt,
        channel: {
          name: boundedText(channel.name, 120),
          kind: boundedText(channel.kind, 48),
          ...(boundedText(channel.topic, 500)
            ? { topic: boundedText(channel.topic, 500) }
            : {}),
          readPolicy: String(channel.read_policy),
          ...posting(channel, authority),
        },
        unreadCount: Math.min(
          Math.max(0, Number(unreadCountRaw) || 0),
          CHANNEL_HUB_DOCK_LIMITS.MAX_UNREAD_COUNT,
        ),
        presence: buildPresence({
          rows: presenceRows,
          memberships: presenceMemberships,
          subaccounts,
          verseId,
          nowMillis,
        }),
        activity: buildActivity({
          messages,
          moderationById,
          attachmentByMessage,
          verseId,
          roomId,
          channelId,
        }),
      };
      const parsed = channelHubDockProjectionSchema.safeParse(response);
      if (!parsed.success) {
        throw dockError(
          CHANNEL_HUB_DOCK_ERROR_CODES.CONTRACT_INVALID,
          503,
          "Live dock temporarily unavailable",
        );
      }
      return {
        projection: parsed.data,
        meta: {
          queryCount: FIXED_PRODUCTION_QUERY_COUNT,
          activityCount: parsed.data.activity.length,
        },
      };
    } catch (error) {
      if (error instanceof ChannelHubDockError) throw error;
      const mapped = mapAuthorityError(error);
      if (mapped) throw mapped;
      throw dockError(
        CHANNEL_HUB_DOCK_ERROR_CODES.UNAVAILABLE,
        503,
        "Live dock temporarily unavailable",
      );
    }
  };
}

export const getChannelHubDock = makeChannelHubDockService();

export const __test = Object.freeze({
  FIXED_PRODUCTION_QUERY_COUNT,
  assertCompleteBatch,
  buildActivity,
  buildPresence,
  memberMini,
  safeAttachment,
});
