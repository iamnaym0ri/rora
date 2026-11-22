/**
 * Recipe-native communication adapters for Main → Messages → Look Into.
 *
 * This module discovers reply targets only. Conversation reads and writes stay
 * on the recipe's existing endpoints, so Channel Hub policy/mute checks and the
 * Reader/Showcase work-discussion authorities remain the source of truth.
 */

import { supabase } from "../../shared/db.js";
import { isPlaceholderPicture } from "../contracts/profileDefaults.js";
import { logger } from "../../shared/logger.js";
import { filterVerseChatMessages } from "../../moderationArch/moderationHooks.js";
import {
  evaluateChannelHubReadCandidates,
  resolveChannelPostingRestriction,
} from "../../verseArch/services/channelHubChatAuthority.js";
import { channelHubWallSummaryModel } from "../../verseArch/channelHub/wall/wallSummaryModel.js";
import {
  listReaderDiscussion,
} from "../../verseArch/recipes/readerRuntimeService.js";
import { projectReaderMetadata } from "../../verseArch/recipes/readerMetadata.js";
import {
  listShowcaseDiscussion,
} from "../../verseArch/recipes/showcaseRuntimeService.js";
import { projectShowcaseMetadata } from "../../verseArch/recipes/showcaseMetadata.js";
import {
  buildCommunicationTargetId,
  LOOK_INTO_MEDIUM,
} from "../contracts/lookIntoCommunicationContract.js";

const MAX_TARGETS_PER_VERSE = 24;
const MAX_PARTICIPATION_SCAN = 1_000;
const MAX_DISCUSSION_CANDIDATES = 24;

function numericId(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function cleanText(value, max = 500) {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : "";
}

function profileData(row) {
  return row?.profiledata && typeof row.profiledata === "object" && !Array.isArray(row.profiledata)
    ? row.profiledata
    : {};
}

function projectChannelMessage(row) {
  const sender = row?.sender || {};
  const profile = profileData(sender);
  const senderSubaccountId = numericId(row?.sender_subaccount_id);
  if (senderSubaccountId == null || numericId(sender?.id) !== senderSubaccountId) return null;
  return {
    messageId: String(row.id),
    senderSubaccountId,
    senderDisplayName: cleanText(
      profile.displayName || profile.display_name || profile.username || "Unknown",
      96,
    ) || "Unknown",
    senderPfp: typeof profile.pfp === "string" && /^https?:\/\//i.test(profile.pfp) && !isPlaceholderPicture(profile.pfp)
      ? profile.pfp.slice(0, 500)
      : null,
    text: cleanText(row.content, 2_000),
    attachments: row.media_url
      ? [{ type: cleanText(row.media_type, 64) || "file", url: String(row.media_url).slice(0, 1_500) }]
      : [],
    replyToMessageId: row.reply_to_message_id ? String(row.reply_to_message_id) : null,
    createdAt: row.created_at || null,
  };
}

function flattenDiscussion(threads) {
  const rows = [];
  for (const root of threads || []) {
    if (root) rows.push({ ...root, depth: 0 });
    for (const reply of root?.replies || []) {
      if (reply) rows.push({ ...reply, depth: 1 });
    }
  }
  return rows.sort((left, right) => {
    const leftTime = Date.parse(left?.createdAt || "") || 0;
    const rightTime = Date.parse(right?.createdAt || "") || 0;
    if (leftTime !== rightTime) return leftTime - rightTime;
    return Number(left?.id || 0) - Number(right?.id || 0);
  });
}

function discussionPreview(rows) {
  const latest = rows[rows.length - 1] || null;
  return latest
    ? {
        senderName: latest.author?.displayName || "A member",
        body: cleanText(latest.text, 160),
        sentAt: latest.createdAt || null,
      }
    : null;
}

async function listChannelHubTargets({ verse, subaccount, userId }) {
  const verseId = numericId(verse?.verse_id);
  const selfSubaccountId = numericId(subaccount?.id);
  if (verseId == null || selfSubaccountId == null) return [];

  // Participation is explicit: a Channel becomes a Look Into reply target only
  // after this Verse subaccount has sent at least one message there. The scan
  // depends on nothing but the subaccount, so it rides in the first round trip
  // with the authority reads, and a seat that never posted stops here (it
  // produced [] before as well, after two more round trips).
  const [membership, roomResult, channelResult, ownResult] = await Promise.all([
    channelHubWallSummaryModel.getActiveMembership({ verseId, userId }),
    channelHubWallSummaryModel.listActiveRooms({ verseId }),
    channelHubWallSummaryModel.listActiveChannels({ verseId }),
    supabase
      .from("verse_chat_messages")
      .select("channel_id, created_at")
      .eq("sender_subaccount_id", selfSubaccountId)
      .not("channel_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(MAX_PARTICIPATION_SCAN),
  ]);
  if (ownResult.error) throw ownResult.error;
  const ownRows = ownResult.data || [];
  if (!ownRows.length) return [];
  const rooms = roomResult?.rows || [];
  const channels = channelResult?.rows || [];
  const privateRoomIds = rooms.filter((room) => room?.is_private === true).map((room) => Number(room.id));
  // No private rooms means no private-room admissions to read.
  const privateResult = privateRoomIds.length
    ? await channelHubWallSummaryModel.listPrivateRoomMemberships({ userId, roomIds: privateRoomIds })
    : { rows: [] };
  const authority = evaluateChannelHubReadCandidates({
    verse,
    verseId,
    actorUserId: userId,
    membership,
    rooms,
    channels,
    privateRoomMemberIds: (privateResult?.rows || []).map((row) => Number(row.room_id)),
    // VERSE-B6 C6-CH-GRANT: the member's owner grants in this Verse.
    grantedChannelIds: typeof channelHubWallSummaryModel.listActiveChannelGrants === "function"
      ? await channelHubWallSummaryModel.listActiveChannelGrants({ verseId, userId })
      : [],
  });
  const readableById = new Map(authority.readable.map((entry) => [Number(entry.channel.id), entry]));
  if (!readableById.size) return [];

  const participatedChannelIds = [...new Set(ownRows
    .map((row) => numericId(row.channel_id))
    .filter((id) => id != null && readableById.has(id)))]
    .slice(0, MAX_TARGETS_PER_VERSE);
  if (!participatedChannelIds.length) return [];

  const [messageResult, readResult] = await Promise.all([
    channelHubWallSummaryModel.listChannelMessages({ channelIds: participatedChannelIds }),
    channelHubWallSummaryModel.listReadMarkers({ verseId, userId, channelIds: participatedChannelIds }),
  ]);
  const visibleRows = await filterVerseChatMessages(messageResult?.rows || [], userId);
  const messagesByChannel = new Map();
  for (const row of visibleRows) {
    const channelId = numericId(row?.channel_id);
    const bound = readableById.get(channelId);
    if (!bound || numericId(row?.room_id) !== numericId(bound.room?.id)) continue;
    if (numericId(row?.sender?.verse_id) !== verseId) continue;
    const message = projectChannelMessage(row);
    if (!message) continue;
    if (!messagesByChannel.has(channelId)) messagesByChannel.set(channelId, []);
    messagesByChannel.get(channelId).push(message);
  }
  const readAtByChannel = new Map((readResult?.rows || []).map((row) => [
    numericId(row.channel_id),
    Date.parse(row.last_read_at || "") || 0,
  ]));

  return participatedChannelIds.map((channelId) => {
    const { room, channel } = readableById.get(channelId);
    const messages = (messagesByChannel.get(channelId) || [])
      .sort((left, right) => (Date.parse(left.createdAt || "") || 0) - (Date.parse(right.createdAt || "") || 0));
    const latest = messages[messages.length - 1] || null;
    const lastReadAt = readAtByChannel.get(channelId) || 0;
    const unreadCount = messages.filter((message) => (
      message.senderSubaccountId !== selfSubaccountId
      && (Date.parse(message.createdAt || "") || 0) > lastReadAt
    )).length;
    const posting = resolveChannelPostingRestriction({
      channel,
      role: authority.role,
      isOwner: authority.isOwner,
      membership: authority.membership,
      verse: authority.verse,
      granted: authority.grantedChannels?.has(Number(channel.id)) === true,
    });
    return {
      targetId: buildCommunicationTargetId("channel", channelId),
      targetType: "channel",
      surfaceKind: LOOK_INTO_MEDIUM.CHANNEL,
      title: cleanText(channel.name || channel.slug, 120) || "Channel",
      subtitle: cleanText(channel.topic || room.name, 300),
      roomId: Number(room.id),
      roomName: cleanText(room.name, 120),
      channelId,
      channelSlug: cleanText(channel.slug, 120),
      channelKind: cleanText(channel.kind, 48) || "text",
      channelKey: cleanText(channel.slug || channel.name, 120) || `channel-${channelId}`,
      unreadCount,
      lastMessagePreview: latest?.text || (latest?.attachments?.length ? "[attachment]" : ""),
      lastMessageAt: latest?.createdAt || null,
      selfSubaccountId,
      capabilities: {
        canPreview: true,
        canReply: posting.postingState === "enabled",
        canSendMedia: posting.postingState === "enabled",
        canEnterVerse: true,
        canMarkRead: true,
        postingState: posting.postingState,
        postingRestriction: posting.restriction || null,
        postingRestrictedUntil: posting.restrictedUntil || null,
      },
      recent: messages.slice(-3),
    };
  }).sort((left, right) => (
    Number(right.unreadCount || 0) - Number(left.unreadCount || 0)
    || (Date.parse(right.lastMessageAt || "") || 0) - (Date.parse(left.lastMessageAt || "") || 0)
  ));
}

async function listDiscussionCandidates({ verseId, subaccountId, recipeKey }) {
  const { data: ownComments, error: commentError } = await supabase
    .from("rora_comments")
    .select("post_id, created_at")
    .eq("verse_subaccount_id", subaccountId)
    .order("created_at", { ascending: false })
    .limit(MAX_PARTICIPATION_SCAN);
  if (commentError) throw commentError;
  const postIds = [...new Set((ownComments || []).map((row) => numericId(row.post_id)).filter(Boolean))]
    .slice(0, MAX_DISCUSSION_CANDIDATES);
  if (!postIds.length) return [];
  const { data: posts, error: postError } = await supabase
    .from("rora_posts")
    .select("id, verse_id, text_content, media, metadata, visibility, created_at, updated_at")
    .eq("verse_id", String(verseId))
    .in("id", postIds);
  if (postError) throw postError;
  const order = new Map(postIds.map((id, index) => [String(id), index]));
  return (posts || []).filter((post) => {
    if (recipeKey === "reader") {
      return projectReaderMetadata(post.metadata)?.discussionEnabled === true;
    }
    return recipeKey === "showcase_wall" && !!projectShowcaseMetadata(post.metadata);
  }).sort((left, right) => (
    (order.get(String(left.id)) ?? Number.MAX_SAFE_INTEGER)
    - (order.get(String(right.id)) ?? Number.MAX_SAFE_INTEGER)
  ));
}

async function listWorkDiscussionTargets({ verse, subaccount, userId, recipeKey }) {
  const verseId = numericId(verse?.verse_id);
  const selfSubaccountId = numericId(subaccount?.id);
  if (verseId == null || selfSubaccountId == null) return [];
  const candidates = await listDiscussionCandidates({ verseId, subaccountId: selfSubaccountId, recipeKey });
  const settled = await Promise.allSettled(candidates.map(async (post) => {
    const result = recipeKey === "reader"
      ? await listReaderDiscussion({ verseId, userId, workId: post.id, limit: 20 })
      : await listShowcaseDiscussion({ verseId, userId, workId: post.id, limit: 20 });
    const messages = flattenDiscussion(result?.threads || []);
    // `candidates` came from this exact subaccount's persisted comments joined
    // back to a post in this exact Verse. Do not require that old participation
    // to appear in the newest 20-root display page; the canonical list call
    // above separately re-proves that the viewer may still read the Work.
    const preview = discussionPreview(messages);
    const reader = recipeKey === "reader" ? projectReaderMetadata(post.metadata) : null;
    const showcase = recipeKey === "showcase_wall" ? projectShowcaseMetadata(post.metadata) : null;
    const title = cleanText(reader?.title || showcase?.title || post.text_content, 200) || "Untitled work";
    const details = recipeKey === "reader"
      ? {
          recipeFamily: "reader",
          excerpt: cleanText(reader?.excerpt || post.text_content, 600),
          topic: cleanText(reader?.topic || reader?.topicKey, 120),
          sourceLabel: cleanText(reader?.sourceLabel, 120),
        }
      : {
          recipeFamily: "showcase",
          statement: cleanText(showcase?.statement || post.text_content, 1_200),
          medium: cleanText(showcase?.medium, 120),
          year: cleanText(showcase?.year, 20),
          series: cleanText(showcase?.series, 120),
        };
    return {
      targetId: buildCommunicationTargetId("work", post.id),
      targetType: "work_discussion",
      surfaceKind: LOOK_INTO_MEDIUM.WORK_DISCUSSION,
      title,
      subtitle: recipeKey === "reader"
        ? cleanText(reader?.topic || "Reader discussion", 160)
        : cleanText([showcase?.medium, showcase?.year].filter(Boolean).join(" · ") || "Showcase discussion", 160),
      workId: String(post.id),
      unreadCount: 0,
      lastMessagePreview: preview?.body || "",
      lastMessageAt: preview?.sentAt || null,
      selfSubaccountId,
      capabilities: {
        canPreview: true,
        canReply: result?.capabilities?.canReply !== false,
        canSendMedia: false,
        canEnterVerse: true,
        canMarkRead: false,
      },
      native: details,
    };
  }));
  settled.forEach((result, index) => {
    if (result.status !== "rejected") return;
    logger.warn({
      err: result.reason,
      context: "lookInto.listWorkDiscussionTargets",
      verseId,
      recipeKey,
      workId: candidates[index]?.id || null,
    }, "Work discussion target could not be projected");
  });
  return settled
    .filter((result) => result.status === "fulfilled" && result.value)
    .map((result) => result.value)
    .sort((left, right) => (
      (Date.parse(right.lastMessageAt || "") || 0) - (Date.parse(left.lastMessageAt || "") || 0)
    ));
}

export async function listRecipeCommunicationTargets({ profile, verse, subaccount, userId }) {
  if (profile?.medium === LOOK_INTO_MEDIUM.CHANNEL) {
    return listChannelHubTargets({ verse, subaccount, userId });
  }
  if (profile?.medium === LOOK_INTO_MEDIUM.WORK_DISCUSSION) {
    return listWorkDiscussionTargets({
      verse,
      subaccount,
      userId,
      recipeKey: profile.recipeKey,
    });
  }
  return [];
}

export const __test = Object.freeze({
  flattenDiscussion,
  projectChannelMessage,
});
