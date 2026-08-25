import { normalizeAttachmentRows } from "./messageNormalize.js";

export const LOOK_INTO_MEDIUM = Object.freeze({
  DIRECT_MESSAGE: "direct_message",
  CHANNEL: "channel",
  WORK_DISCUSSION: "work_discussion",
});

export function isNativeLookIntoTarget(target) {
  return [LOOK_INTO_MEDIUM.CHANNEL, LOOK_INTO_MEDIUM.WORK_DISCUSSION]
    .includes(String(target?.surfaceKind || ""));
}

function channelSender(row) {
  const profile = row?.sender?.profiledata && typeof row.sender.profiledata === "object"
    ? row.sender.profiledata
    : {};
  return {
    senderSubaccountId: Number(row?.sender_subaccount_id || row?.sender?.id || 0),
    senderDisplayName: String(
      profile.displayName || profile.display_name || profile.username || "Unknown",
    ),
    senderPfp: typeof profile.pfp === "string" ? profile.pfp : null,
  };
}

export function normalizeChannelConversation(rows = []) {
  return (rows || []).map((row) => ({
    id: String(row?.id || ""),
    messageId: String(row?.id || ""),
    threadId: row?.channel_id ? `channel:${row.channel_id}` : null,
    ...channelSender(row),
    text: String(row?.content || ""),
    attachments: normalizeAttachmentRows([
      ...(Array.isArray(row?.attachments) ? row.attachments.map((attachment) => ({
        ...attachment,
        attachmentId: attachment?.attachmentId || attachment?.id || null,
      })) : []),
      ...(row?.media_url ? [{ url: row.media_url, type: row.media_type || "file" }] : []),
    ]),
    replyToMessageId: row?.reply_to_message_id || null,
    createdAt: row?.created_at || null,
    depth: 0,
    nativeKind: "channel_message",
  })).filter((row) => row.id);
}

export function flattenWorkDiscussion(threads = []) {
  const rows = [];
  for (const root of threads || []) {
    if (!root?.id) continue;
    rows.push({
      id: String(root.id),
      messageId: String(root.id),
      senderSubaccountId: Number(root?.author?.subaccountId || 0),
      senderDisplayName: root?.author?.displayName || "Unknown",
      senderPfp: typeof root?.author?.avatar === "string"
        ? root.author.avatar
        : (root?.author?.avatar?.src || null),
      text: String(root?.text || ""),
      attachments: [],
      replyToMessageId: null,
      createdAt: root?.createdAt || null,
      depth: 0,
      rootId: String(root.id),
      nativeKind: "discussion_comment",
    });
    for (const reply of root?.replies || []) {
      if (!reply?.id) continue;
      rows.push({
        id: String(reply.id),
        messageId: String(reply.id),
        senderSubaccountId: Number(reply?.author?.subaccountId || 0),
        senderDisplayName: reply?.author?.displayName || "Unknown",
        senderPfp: typeof reply?.author?.avatar === "string"
          ? reply.author.avatar
          : (reply?.author?.avatar?.src || null),
        text: String(reply?.text || ""),
        attachments: [],
        replyToMessageId: String(reply?.parentId || root.id),
        createdAt: reply?.createdAt || null,
        depth: 1,
        rootId: String(root.id),
        nativeKind: "discussion_reply",
      });
    }
  }
  return rows;
}

function encoded(value) {
  return encodeURIComponent(String(value));
}

export async function loadNativeLookIntoConversation(client, target) {
  if (target?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL) {
    const response = await client.get("/verses/chat/messages", {
      params: {
        verseType: target.verseKey,
        verseId: target.verseId,
        channelKey: target.channelKey,
        room_id: target.roomId,
        channel_id: target.channelId,
        limit: 100,
      },
    });
    return {
      messages: normalizeChannelConversation(response.data?.messages || []),
      selfSubaccountId: target.selfSubaccountId || target.subaccountId || null,
      pagination: { hasMore: false, nextCursor: null },
    };
  }

  if (target?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) {
    const recipePath = target.recipeKey === "reader" ? "reader" : "showcase";
    const response = await client.get(
      `/verses/${encoded(target.verseId)}/${recipePath}/works/${encoded(target.workId)}/discussion`,
      { params: { limit: 20 } },
    );
    return {
      messages: flattenWorkDiscussion(response.data?.threads || []),
      selfSubaccountId: target.selfSubaccountId || target.subaccountId || null,
      pagination: { hasMore: !!response.data?.nextCursor, nextCursor: response.data?.nextCursor || null },
      capabilities: response.data?.capabilities || null,
    };
  }

  throw new Error("Unsupported Look Into communication medium");
}

export async function sendNativeLookIntoReply(client, target, {
  text,
  files = [],
  gif = null,
  reply = null,
  onUploadProgress,
} = {}) {
  if (target?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL) {
    const form = new FormData();
    form.append("verseType", String(target.verseKey));
    form.append("verseId", String(target.verseId));
    form.append("channelKey", String(target.channelKey));
    form.append("room_id", String(target.roomId));
    form.append("channel_id", String(target.channelId));
    if (String(text || "").trim()) form.append("content", String(text).trim());
    if (reply?.messageId) form.append("replyToId", String(reply.messageId));
    if (gif?.url) {
      form.append("mediaUrl", String(gif.url));
      form.append("mediaType", "gif");
    }
    for (const draft of files || []) form.append("attachments", draft.file, draft.name);
    return client.post("/verses/chat/send", form, { onUploadProgress });
  }

  if (target?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) {
    const recipePath = target.recipeKey === "reader" ? "reader" : "showcase";
    const parentId = reply?.rootId || reply?.messageId || null;
    return client.post(
      `/verses/${encoded(target.verseId)}/${recipePath}/works/${encoded(target.workId)}/discussion`,
      {
        text: String(text || "").trim(),
        ...(parentId ? { parentId: String(parentId) } : {}),
      },
    );
  }

  throw new Error("Unsupported Look Into communication medium");
}

export async function markNativeLookIntoRead(client, target) {
  if (target?.surfaceKind !== LOOK_INTO_MEDIUM.CHANNEL) return null;
  return client.post(
    `/verses/${encoded(target.verseId)}/channels/${encoded(target.channelId)}/read`,
    {},
  );
}
