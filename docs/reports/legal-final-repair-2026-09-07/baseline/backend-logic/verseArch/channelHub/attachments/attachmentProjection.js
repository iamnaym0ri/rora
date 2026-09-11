import { attachmentModel } from "./attachmentModel.js";

const MESSAGE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTACHMENT_VISIBLE = new Set(["full", "full_audit", "own_content"]);

export async function attachSafeChannelHubAttachmentDescriptors(messages, { model = attachmentModel } = {}) {
  const eligible = (messages || []).filter((message) => (
    MESSAGE_ID_RE.test(String(message?.id || ""))
    && ATTACHMENT_VISIBLE.has(message?._moderation?.viewerVisibility)
    && message?._removed !== true
  ));
  if (eligible.length === 0) return messages;
  const bindings = await model.listMessageAttachments(eligible.map((message) => message.id));
  const byMessage = new Map();
  for (const binding of bindings) {
    const descriptor = {
      id: binding.attachmentId,
      name: binding.displayName,
      mediaClass: binding.mediaClass,
      mimeType: binding.mimeType,
      sizeBytes: binding.sizeBytes,
      access: { available: true },
    };
    const list = byMessage.get(String(binding.messageId)) || [];
    list.push(descriptor);
    byMessage.set(String(binding.messageId), list);
  }
  return (messages || []).map((message) => {
    const attachments = byMessage.get(String(message?.id));
    return attachments ? { ...message, attachments } : message;
  });
}

export const __test = Object.freeze({ ATTACHMENT_VISIBLE, MESSAGE_ID_RE });
