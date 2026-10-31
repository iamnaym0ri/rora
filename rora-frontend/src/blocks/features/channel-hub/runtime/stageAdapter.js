import { mapCommittedAttachment } from "./send/composerPresentationAdapter.js";
import { senderMediaView, MEDIA_REMOVED_MESSAGE } from "../../../../main/messages/lib/admissionState.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AVATAR_RENDITION = "avatar.sq";

function historicalAvatarRef(value) {
  let h1 = 5381;
  let h2 = 52711;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = ((h1 << 5) + h1 + code) >>> 0;
    h2 = ((h2 << 5) + h2 ^ code) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function focalPoint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { x, y } = value;
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1
    ? { x, y }
    : null;
}

function safeHistoricalAvatar(value) {
  if (typeof value !== "string") return null;
  const source = value.trim();
  if (!source || source.length > 2048 || /[\s"'\\]/.test(source)) return null;
  if (source.startsWith("/") && !source.startsWith("//")) {
    return {
      mediaRef: historicalAvatarRef(source),
      rendition: AVATAR_RENDITION,
      src: source,
    };
  }
  try {
    const parsed = new URL(source);
    if (
      parsed.protocol !== "https:"
      || parsed.username
      || parsed.password
      || parsed.search
      || parsed.hash
    ) return null;
  } catch {
    return null;
  }
  return {
    mediaRef: historicalAvatarRef(source),
    rendition: AVATAR_RENDITION,
    src: source,
  };
}

function safeStageAvatar(value, verseId) {
  const historical = safeHistoricalAvatar(value);
  if (historical) return historical;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const resourceId = typeof value.resourceId === "string" ? value.resourceId.trim().toLowerCase() : "";
  if (!UUID_RE.test(resourceId) || value.renditionKey !== AVATAR_RENDITION) return null;
  const point = focalPoint(value.focalPoint);
  return {
    resourceId,
    renditionKey: AVATAR_RENDITION,
    src: `/verses/${verseId}/resources/${resourceId}/renditions/${AVATAR_RENDITION}`,
    ...(point ? { focalPoint: point } : {}),
  };
}

// A canonical committed Channel Hub attachment: the backend read projection
// (`attachSafeChannelHubAttachmentDescriptors`) rides on the message as a safe
// descriptor with a UUID id and an available-access flag. It carries no URL,
// object key, bucket, or hash — access is a separate deliberate call (R4B §9.4).
// A message may carry up to five, in their bound order.
function committedAttachmentsOf(raw) {
  const list = Array.isArray(raw?.attachments) ? raw.attachments : [];
  return list
    .filter((a) => UUID_RE.test(String(a?.id || "")) && a?.access?.available === true)
    .slice(0, 5)
    .map(mapCommittedAttachment)
    .filter(Boolean);
}

function positiveId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function messageId(value) {
  if (Number.isSafeInteger(value) && value > 0) return value;
  const text = String(value ?? "").trim();
  if (/^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) > 0) return Number(text);
  return UUID_RE.test(text) ? text.toLowerCase() : null;
}

function boundedText(value, max) {
  if (typeof value !== "string") return "";
  return value.slice(0, max);
}

function isoTimestamp(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

export function stageSourceKey({ verseId, roomId, channelId } = {}) {
  const verse = positiveId(verseId);
  const room = positiveId(roomId);
  const channel = positiveId(channelId);
  return verse && room && channel ? `${verse}:${room}:${channel}` : null;
}

// Shared by loaded quotes and the active composer reply. Never return the old
// text or attachment name after an owner projection removes its source.
export function stageMessageSnippet(message) {
  if (!message) return "";
  if (!message.author || message.mediaView?.removed) return MEDIA_REMOVED_MESSAGE;
  return message.safeText || (message.attachment
    ? (message.attachment.mediaClass === "image" ? "Photo" : message.attachment.name) : "");
}

export function mapChatRuntimeToStage(runtime, { verseId, roomId, channelId, actorSubaccountId = null } = {}) {
  const verse = positiveId(verseId);
  const room = positiveId(roomId);
  const channel = positiveId(channelId);
  const expectedKey = stageSourceKey({ verseId: verse, roomId: room, channelId: channel });
  if (!expectedKey || runtime?.sourceKey !== expectedKey) return null;

  const messages = [];
  for (const raw of Array.isArray(runtime.messages) ? runtime.messages.slice(-100) : []) {
    const id = messageId(raw?.id);
    const createdAt = isoTimestamp(raw?.createdAt);
    if (id == null || !createdAt) continue;
    const mapped = { id, roomId: room, channelId: channel, createdAt };
    const editedAt = isoTimestamp(raw?.editedAt);
    if (editedAt) mapped.editedAt = editedAt;
    const safeText = boundedText(raw?.content, 2000);
    if (safeText) mapped.safeText = safeText;
    const subaccountId = positiveId(raw?.senderSubAccId);
    const displayName = boundedText(raw?.displayName, 96);
    if (subaccountId && displayName) {
      const avatar = safeStageAvatar(raw?.pfp, verse);
      mapped.author = {
        subaccountId,
        displayName,
        ...(avatar ? { avatar } : {}),
      };
      if (positiveId(actorSubaccountId) === subaccountId) mapped.isOwn = true;
    }
    // Owner-only display booleans, not raw moderation/provider reason strings.
    // This never grants byte access or changes a recipient's projection.
    if (mapped.isOwn && raw?._moderation) mapped.mediaView = senderMediaView(raw);
    if (mapped.mediaView?.removed) {
      delete mapped.safeText;
      messages.push(mapped);
      continue;
    }
    // R4B §9.4: surface the sanctioned committed-attachment descriptor only.
    // Legacy/media chat URLs are never projected here — access is a deliberate
    // authorized call against the committed descriptor's stable id.
    const attachments = committedAttachmentsOf(raw);
    if (attachments.length) mapped.attachment = attachments[0];
    if (attachments.length > 1) mapped.attachments = attachments;
    const replyToId = messageId(raw?.replyToId);
    if (replyToId != null) {
      mapped.replyTo = {
        messageId: replyToId,
        name: boundedText(raw?.replyToName, 96),
        snippet: boundedText(raw?.replyToSnippet, 120),
      };
    }
    messages.push(mapped);
  }
  // A reply names what it answers from the message itself when it is in view.
  const byId = new Map(messages.map((message) => [String(message.id), message]));
  for (const message of messages) {
    const parent = message.replyTo && byId.get(String(message.replyTo.messageId));
    if (!parent) continue;
    message.replyTo = {
      messageId: message.replyTo.messageId,
      name: parent.author?.displayName || message.replyTo.name,
      snippet: stageMessageSnippet(parent).slice(0, 120),
    };
  }

  return {
    version: 1,
    kind: "stage",
    verseId: verse,
    roomId: room,
    channelId: channel,
    messages,
    controls: [],
    nextCursor: runtime.history?.cursor || null,
    history: runtime.history || null,
    messageState: runtime?.status === "error"
      ? "error"
      : runtime?.status === "ready"
        ? "ready"
        : "loading",
  };
}

export const __test = Object.freeze({
  boundedText,
  historicalAvatarRef,
  isoTimestamp,
  messageId,
  positiveId,
  safeStageAvatar,
});
