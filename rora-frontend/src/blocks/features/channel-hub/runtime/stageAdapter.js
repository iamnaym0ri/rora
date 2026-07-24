import { mapCommittedAttachment } from "./send/composerPresentationAdapter.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// A canonical committed Channel Hub attachment: the backend read projection
// (`attachSafeChannelHubAttachmentDescriptors`) rides on the message as a safe
// descriptor with a UUID id and an available-access flag. It carries no URL,
// object key, bucket, or hash — access is a separate deliberate call (R4B §9.4).
function committedAttachmentOf(raw) {
  const list = Array.isArray(raw?.attachments) ? raw.attachments : [];
  const descriptor = list.find(
    (a) => UUID_RE.test(String(a?.id || "")) && a?.access?.available === true,
  );
  return descriptor ? mapCommittedAttachment(descriptor) : null;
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

export function mapChatRuntimeToStage(runtime, { verseId, roomId, channelId } = {}) {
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
    const safeText = boundedText(raw?.content, 2000);
    if (safeText) mapped.safeText = safeText;
    const subaccountId = positiveId(raw?.senderSubAccId);
    const displayName = boundedText(raw?.displayName, 96);
    if (subaccountId && displayName) mapped.author = { subaccountId, displayName };
    // R4B §9.4: surface the sanctioned committed-attachment descriptor only.
    // Legacy/media chat URLs are never projected here — access is a deliberate
    // authorized call against the committed descriptor's stable id.
    const attachment = committedAttachmentOf(raw);
    if (attachment) mapped.attachment = attachment;
    messages.push(mapped);
  }

  return {
    version: 1,
    kind: "stage",
    verseId: verse,
    roomId: room,
    channelId: channel,
    messages,
    controls: [],
    nextCursor: null,
    messageState: runtime?.status === "error"
      ? "error"
      : runtime?.status === "ready"
        ? "ready"
        : "loading",
  };
}

export const __test = Object.freeze({ boundedText, isoTimestamp, messageId, positiveId });
