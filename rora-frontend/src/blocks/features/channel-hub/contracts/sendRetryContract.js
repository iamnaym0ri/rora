// R4 reservation: stable Channel Hub send/retry identity. R1A defines the
// contract only; the current route/model does not yet suppress duplicates.

export const HUB_SEND_CONTRACT_VERSION = 1;
export const HUB_SEND_STATUS = Object.freeze({
  PENDING: "pending",
  FAILED: "failed",
  SUCCEEDED: "succeeded",
  DISCARDED: "discarded",
});

function positiveId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function uuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(String(value || ""));
}

export function validateHubSendAction(value) {
  const issues = [];
  if (value?.version !== HUB_SEND_CONTRACT_VERSION) issues.push("unsupported_version");
  if (!uuid(value?.actionKey)) issues.push("invalid_action_key");
  if (!positiveId(value?.target?.verseId)) issues.push("invalid_verse_id");
  if (!positiveId(value?.target?.roomId)) issues.push("invalid_room_id");
  if (!positiveId(value?.target?.channelId)) issues.push("invalid_channel_id");
  if (typeof value?.body !== "string" || value.body.length > 2000) issues.push("invalid_body");
  if (value?.replyToMessageId != null && !uuid(value.replyToMessageId)) {
    issues.push("invalid_reply_target");
  }
  if (!Array.isArray(value?.attachments) || value.attachments.length > 1) {
    issues.push("invalid_attachments");
  } else {
    for (const attachment of value.attachments) {
      if (!uuid(attachment?.clientAttachmentId)) issues.push("invalid_attachment_id");
      if (typeof attachment?.name !== "string" || attachment.name.length > 255) {
        issues.push("invalid_attachment_name");
      }
      if (typeof attachment?.mediaType !== "string" || attachment.mediaType.length > 128) {
        issues.push("invalid_attachment_media_type");
      }
    }
  }
  if (!value?.body?.trim() && value?.attachments?.length === 0) issues.push("empty_send");
  return { ok: issues.length === 0, issues };
}

export function createHubSendAction({
  actionKey,
  verseId,
  roomId,
  channelId,
  body = "",
  replyToMessageId = null,
  attachments = [],
} = {}) {
  const value = {
    version: HUB_SEND_CONTRACT_VERSION,
    actionKey,
    target: {
      verseId: Number(verseId),
      roomId: Number(roomId),
      channelId: Number(channelId),
    },
    body: String(body ?? ""),
    replyToMessageId: replyToMessageId || null,
    attachments: Array.isArray(attachments)
      ? attachments.map((attachment) => ({
          clientAttachmentId: attachment.clientAttachmentId,
          name: String(attachment.name || ""),
          mediaType: String(attachment.mediaType || ""),
        }))
      : attachments,
  };
  const validation = validateHubSendAction(value);
  if (!validation.ok) {
    const error = new Error(`Invalid Channel Hub send action: ${validation.issues.join(", ")}`);
    error.code = "send_action_invalid";
    error.issues = validation.issues;
    throw error;
  }
  return value;
}

export function retryHubSendAction({ action, status } = {}) {
  if (status !== HUB_SEND_STATUS.FAILED) {
    const error = new Error("Only a failed send may be retried");
    error.code = "send_retry_not_allowed";
    throw error;
  }
  const validation = validateHubSendAction(action);
  if (!validation.ok) {
    const error = new Error("The failed send action is invalid");
    error.code = "send_action_invalid";
    throw error;
  }
  // Deliberately return the same semantic action and actionKey. R4 will bind
  // this to authoritative duplicate suppression at the message write boundary.
  return {
    ...action,
    target: { ...action.target },
    attachments: action.attachments.map((attachment) => ({ ...attachment })),
  };
}

export function discardHubSendAction({ action, status } = {}) {
  if (![HUB_SEND_STATUS.PENDING, HUB_SEND_STATUS.FAILED].includes(status)) {
    const error = new Error("Only pending or failed optimistic sends may be discarded");
    error.code = "send_discard_not_allowed";
    throw error;
  }
  const validation = validateHubSendAction(action);
  if (!validation.ok) {
    const error = new Error("The discarded send action is invalid");
    error.code = "send_action_invalid";
    throw error;
  }
  return {
    actionKey: action?.actionKey || null,
    status: HUB_SEND_STATUS.DISCARDED,
  };
}
