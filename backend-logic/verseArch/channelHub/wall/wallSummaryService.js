import { switchboardWallSummarySchema } from "../contracts/switchboardAdapterSchemas.js";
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
import { channelHubWallSummaryModel } from "./wallSummaryModel.js";
import { CHANNEL_HUB_WALL_LIMITS } from "./wallSummaryLimits.js";
import {
  compareWallActivity,
  encodeChannelHubWallCursor,
  isAfterWallCursor,
} from "./wallSummaryCursor.js";
import {
  CHANNEL_HUB_WALL_ERROR_CODES,
  ChannelHubWallSummaryError,
  wallSummaryError,
} from "./wallSummaryErrors.js";

// Config Provider identity = 4 reads (ownership, config, stored projection,
// active recipe instance). The wall model below = 11 fixed reads.
const FIXED_PRODUCTION_QUERY_COUNT = 15;

function capacityError() {
  return wallSummaryError(
    CHANNEL_HUB_WALL_ERROR_CODES.CAPACITY_EXCEEDED,
    503,
    "Wall summary temporarily unavailable",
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
  if (!displayName) return null;
  // Avatar URLs stay omitted in R2: current account projection accepts relative
  // paths, while the locked wall contract requires a proven HTTP(S) URL.
  return { subaccountId, displayName };
}

function mapAuthorityError(error) {
  if (!(error instanceof ChannelHubChatAuthorityError)) return null;
  if (error.code === CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE) {
    return wallSummaryError(
      CHANNEL_HUB_WALL_ERROR_CODES.TARGET_UNAVAILABLE,
      404,
      "Channel Hub target unavailable",
    );
  }
  if (error.code === CHAT_AUTHORITY_CODES.ACCESS_DENIED) {
    return wallSummaryError(
      CHANNEL_HUB_WALL_ERROR_CODES.ACCESS_DENIED,
      403,
      "Channel Hub access denied",
    );
  }
  return wallSummaryError(
    CHANNEL_HUB_WALL_ERROR_CODES.UNAVAILABLE,
    503,
    "Wall summary temporarily unavailable",
  );
}

function activityCoordinate(channel, latest) {
  return isoTimestamp(latest?.created_at || channel?.updated_at || channel?.created_at);
}

function latestProjection(message, moderationState) {
  if (!message) return undefined;
  const createdAt = isoTimestamp(message.created_at);
  if (!createdAt) return undefined;
  const latest = { messageId: String(message.id), createdAt };
  const visibility = String(moderationState?.visibility_state || "visible").toLowerCase();
  const decision = String(moderationState?.decision_state || "").toLowerCase();
  const restricted = visibility !== "visible" || decision === "pending_review";
  if (restricted) return latest;

  const safeText = boundedText(message.content, 500);
  if (safeText) latest.safeText = safeText;
  const author = memberMini(message.sender);
  if (author) latest.author = author;
  return latest;
}

function buildPresenceByLane({
  rows,
  memberships,
  subaccounts,
  verseId,
  cutoffMillis,
}) {
  const validIds = new Set(selectVerseBoundSubaccountIds({
    verseId,
    memberships,
    subaccounts,
  }).map(Number));
  const subaccountById = new Map(
    subaccounts.map((row) => [Number(row.id), row]),
  );
  const byLane = new Map();
  for (const row of rows) {
    const subaccountId = Number(row?.subaccount_id);
    const lastSeenAt = isoTimestamp(row?.last_seen_at);
    if (!validIds.has(subaccountId) || !lastSeenAt || Date.parse(lastSeenAt) < cutoffMillis) continue;
    const lane = String(row?.channel_key || "");
    if (!lane) continue;
    if (!byLane.has(lane)) byLane.set(lane, new Map());
    const current = byLane.get(lane).get(subaccountId);
    if (!current || current.lastSeenAt < lastSeenAt) {
      byLane.get(lane).set(subaccountId, {
        subaccountId,
        lastSeenAt,
        subaccount: subaccountById.get(subaccountId),
      });
    }
  }
  return byLane;
}

function buildPresenceProjection(rows, nowMillis) {
  const ordered = [...(rows?.values() || [])]
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.subaccountId - b.subaccountId);
  const members = ordered
    .map((row) => memberMini(row.subaccount))
    .filter(Boolean)
    .slice(0, CHANNEL_HUB_WALL_LIMITS.MAX_MEMBER_MINIS);
  const projection = { activeCount: ordered.length };
  if (members.length > 0) projection.members = members;
  if (ordered.length > 0) {
    const earliestExpiry = Math.min(...ordered.map(
      (row) => Date.parse(row.lastSeenAt) + CHANNEL_HUB_WALL_LIMITS.PRESENCE_WINDOW_SECONDS * 1000,
    ));
    if (earliestExpiry > nowMillis) projection.expiresAt = new Date(earliestExpiry).toISOString();
  }
  return projection;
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
// PHASE 7.2 §5.3 — and it now returns the REASON beside the state.
//
// Same call, same zero database reads, one more field. The summary spreads what
// comes back, so a fourth restriction added at the write path arrives here
// without this function changing at all.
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


/**
 * The composer fields for one channel.
 *
 * The two additive fields are OMITTED rather than sent as `null`, because the
 * schema declares them optional and a null on the happy path is an invitation
 * to branch on something that is never set. `restrictedUntil` is omitted for a
 * restriction that does not expire, which is the distinction a member acts on.
 */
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

function runtimeRecipeKey(runtime) {
  return boundedText(runtime?.projection?.manifest?.recipe?.key, 120).toLowerCase() || null;
}

export function makeChannelHubWallSummaryService({
  model = channelHubWallSummaryModel,
  getRuntimeProjection = (verseId) => configProvider.getVerseRuntimeProjection(
    verseId,
    { flags: getRolloutFlags() },
  ),
  now = () => new Date(),
} = {}) {
  return async function getChannelHubWallSummary({ verseId, actorUserId, cursor = null, limit }) {
    try {
      const generated = now();
      const generatedAt = generated.toISOString();
      const nowMillis = generated.getTime();

      const verse = await model.getVerse({ verseId });
      if (
        !verse
        || String(verse.status || "").toLowerCase() !== "active"
        || Number(verse.verse_id) !== Number(verseId)
      ) {
        throw wallSummaryError(
          CHANNEL_HUB_WALL_ERROR_CODES.TARGET_UNAVAILABLE,
          404,
          "Channel Hub target unavailable",
        );
      }
      if (verse.is_predefined === true || verse.owner_user_id == null) {
        throw wallSummaryError(
          CHANNEL_HUB_WALL_ERROR_CODES.RECIPE_REQUIRED,
          409,
          "Channel Hub recipe required",
        );
      }

      let runtime;
      try {
        runtime = await getRuntimeProjection(verseId);
      } catch {
        throw wallSummaryError(
          CHANNEL_HUB_WALL_ERROR_CODES.UNAVAILABLE,
          503,
          "Wall summary temporarily unavailable",
        );
      }
      if (runtimeRecipeKey(runtime) !== "channel_hub") {
        throw wallSummaryError(
          CHANNEL_HUB_WALL_ERROR_CODES.RECIPE_REQUIRED,
          409,
          "Channel Hub recipe required",
        );
      }

      const membership = await model.getActiveMembership({ verseId, userId: actorUserId });
      const [roomResult, channelResult] = await Promise.all([
        model.listActiveRooms({ verseId }),
        model.listActiveChannels({ verseId }),
      ]);
      const rooms = assertCompleteBatch(roomResult, CHANNEL_HUB_WALL_LIMITS.MAX_ROOMS);
      const channels = assertCompleteBatch(
        channelResult,
        CHANNEL_HUB_WALL_LIMITS.MAX_CANDIDATE_CHANNELS,
      );
      const privateRoomIds = rooms
        .filter((room) => room.is_private === true)
        .map((room) => Number(room.id));
      const privateMembershipRows = assertCompleteBatch(
        await model.listPrivateRoomMemberships({ userId: actorUserId, roomIds: privateRoomIds }),
        CHANNEL_HUB_WALL_LIMITS.MAX_ROOMS,
      );

      const authority = evaluateChannelHubReadCandidates({
        verse,
        verseId,
        actorUserId,
        membership,
        rooms,
        channels,
        privateRoomMemberIds: privateMembershipRows.map((row) => Number(row.room_id)),
        grantedChannelIds: await loadGrantedChannelIds(model, { verseId, userId: actorUserId }),
      });
      const authorizedChannelIds = authority.readable.map(({ channel }) => Number(channel.id));
      const channelById = new Map(
        authority.readable.map(({ room, channel }) => [Number(channel.id), { room, channel }]),
      );

      const messageRows = assertCompleteBatch(
        await model.listChannelMessages({ channelIds: authorizedChannelIds }),
        CHANNEL_HUB_WALL_LIMITS.MAX_MESSAGE_SCAN,
      );
      const validMessages = messageRows.filter((message) => {
        const target = channelById.get(Number(message?.channel_id));
        return !!target
          && Number(message?.room_id) === Number(target.room.id)
          && Number(message?.sender_subaccount_id) === Number(message?.sender?.id)
          && Number(message?.sender?.verse_id) === Number(verseId)
          && isoTimestamp(message?.created_at) != null;
      });
      const messagesByChannel = new Map();
      for (const message of validMessages) {
        const channelId = Number(message.channel_id);
        if (!messagesByChannel.has(channelId)) messagesByChannel.set(channelId, []);
        messagesByChannel.get(channelId).push(message);
      }

      const candidates = authority.readable.map(({ room, channel }) => {
        const latest = messagesByChannel.get(Number(channel.id))?.[0] || null;
        const activityAt = activityCoordinate(channel, latest);
        if (!activityAt) throw capacityError();
        return { room, channel, id: Number(channel.id), latest, activityAt };
      }).sort(compareWallActivity);

      const orderedPage = candidates
        .filter((candidate) => isAfterWallCursor(candidate, cursor))
        .slice(0, limit + 1);
      const hasMore = orderedPage.length > limit;
      const page = orderedPage.slice(0, limit);
      const pageChannelIds = page.map((entry) => entry.id);
      const pageChannelKeys = page.map(({ room, channel }) => canonicalChatChannelKey({
        verseId,
        room,
        channel,
      }));
      // The node card renders an inline activity stream, so every message it can
      // show must carry its own moderation state — not just the newest one.
      // `messagesByChannel` is already newest-first, so this is the same single
      // moderation read with a wider (still bounded) id set.
      const streamIds = page.flatMap((entry) => (
        (messagesByChannel.get(entry.id) || [])
          .slice(0, CHANNEL_HUB_WALL_LIMITS.MAX_RECENT_MESSAGES)
          .map((message) => message.id)
      )).filter(Boolean);

      const moderationRows = assertCompleteBatch(
        await model.listLatestModerationStates({ messageIds: streamIds }),
        CHANNEL_HUB_WALL_LIMITS.MAX_CANDIDATE_CHANNELS,
      );
      const moderationByMessage = new Map(
        moderationRows.map((row) => [String(row.subject_id), row]),
      );

      const cutoffMillis = nowMillis - CHANNEL_HUB_WALL_LIMITS.PRESENCE_WINDOW_SECONDS * 1000;
      const cutoff = new Date(cutoffMillis).toISOString();
      const [readResult, presenceResult] = await Promise.all([
        model.listReadMarkers({ verseId, userId: actorUserId, channelIds: pageChannelIds }),
        model.listActivePresence({
          verseType: String(verse.template_key),
          channelKeys: pageChannelKeys,
          cutoff,
        }),
      ]);
      const readRows = assertCompleteBatch(readResult, CHANNEL_HUB_WALL_LIMITS.MAX_PAGE_SIZE);
      const presenceRows = assertCompleteBatch(
        presenceResult,
        CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN,
      );
      const presenceSubaccountIds = [...new Set(
        presenceRows.map((row) => Number(row.subaccount_id)).filter(Number.isSafeInteger),
      )];
      const [presenceMembershipResult, subaccountResult] = await Promise.all([
        model.listActiveMembershipsBySubaccount({ verseId, subaccountIds: presenceSubaccountIds }),
        model.listSubaccounts({ verseId, subaccountIds: presenceSubaccountIds }),
      ]);
      const presenceMemberships = assertCompleteBatch(
        presenceMembershipResult,
        CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN,
      );
      const presenceSubaccounts = assertCompleteBatch(
        subaccountResult,
        CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN,
      );
      const presenceByLane = buildPresenceByLane({
        rows: presenceRows,
        memberships: presenceMemberships,
        subaccounts: presenceSubaccounts,
        verseId,
        cutoffMillis,
      });

      const readAtByChannel = new Map(readRows.map((row) => [
        Number(row.channel_id),
        isoTimestamp(row.last_read_at),
      ]));
      const roomOutput = new Map();
      for (let index = 0; index < page.length; index += 1) {
        const entry = page[index];
        const { room, channel } = entry;
        const roomId = Number(room.id);
        if (!roomOutput.has(roomId)) {
          roomOutput.set(roomId, {
            id: roomId,
            name: boundedText(room.name, 120),
            channels: [],
          });
        }
        const channelId = Number(channel.id);
        const marker = readAtByChannel.get(channelId);
        const markerMillis = marker ? Date.parse(marker) : null;
        const actorSubaccountId = Number(membership?.subaccount_id);
        const unreadCount = Math.min(
          (messagesByChannel.get(channelId) || []).filter((message) => (
            Number(message.sender_subaccount_id) !== actorSubaccountId
            && (markerMillis == null || Date.parse(message.created_at) > markerMillis)
          )).length,
          CHANNEL_HUB_WALL_LIMITS.MAX_UNREAD_COUNT,
        );
        const laneKey = pageChannelKeys[index];
        const summary = {
          access: "readable",
          id: channelId,
          roomId,
          slug: boundedText(channel.slug, 120),
          name: boundedText(channel.name, 120),
          kind: boundedText(channel.kind, 48),
          readPolicy: String(channel.read_policy),
          ...posting(channel, authority),
          unreadCount,
          presence: buildPresenceProjection(presenceByLane.get(laneKey), nowMillis),
          activityAt: entry.activityAt,
        };
        const topic = boundedText(channel.topic, 500);
        if (topic) summary.topic = topic;
        const latest = latestProjection(
          entry.latest,
          entry.latest ? moderationByMessage.get(String(entry.latest.id)) : null,
        );
        if (latest) summary.latest = latest;
        // Oldest-first so the node card can render it as a chat stream that
        // grows downward. Each entry passes the same restriction rules as
        // `latest`, so a moderated message stays authorless and content-free.
        const recent = (messagesByChannel.get(channelId) || [])
          .slice(0, CHANNEL_HUB_WALL_LIMITS.MAX_RECENT_MESSAGES)
          .map((message) => latestProjection(
            message,
            moderationByMessage.get(String(message.id)),
          ))
          .filter(Boolean)
          .reverse();
        if (recent.length > 0) summary.recent = recent;
        roomOutput.get(roomId).channels.push(summary);
      }

      const last = page[page.length - 1] || null;
      const response = {
        version: 1,
        kind: "wall",
        verseId,
        generatedAt,
        cursor: cursor ? encodeChannelHubWallCursor(cursor) : null,
        nextCursor: hasMore && last
          ? encodeChannelHubWallCursor({
              verseId,
              activityAt: last.activityAt,
              channelId: last.id,
            })
          : null,
        rooms: [...roomOutput.values()],
      };
      const parsed = switchboardWallSummarySchema.safeParse(response);
      if (!parsed.success) {
        throw wallSummaryError(
          CHANNEL_HUB_WALL_ERROR_CODES.CONTRACT_INVALID,
          503,
          "Wall summary temporarily unavailable",
        );
      }

      return {
        summary: parsed.data,
        meta: {
          queryCount: FIXED_PRODUCTION_QUERY_COUNT,
          pageSize: page.length,
          omittedCount: authority.omitted.length,
        },
      };
    } catch (error) {
      if (error instanceof ChannelHubWallSummaryError) throw error;
      const mapped = mapAuthorityError(error);
      if (mapped) throw mapped;
      throw wallSummaryError(
        CHANNEL_HUB_WALL_ERROR_CODES.UNAVAILABLE,
        503,
        "Wall summary temporarily unavailable",
      );
    }
  };
}

export const getChannelHubWallSummary = makeChannelHubWallSummaryService();

export const __test = Object.freeze({
  FIXED_PRODUCTION_QUERY_COUNT,
  assertCompleteBatch,
  buildPresenceByLane,
  buildPresenceProjection,
  latestProjection,
  memberMini,
});
