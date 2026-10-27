import { MESSAGE_ATTACHMENT_BYTES } from "../../../../main/messages/lib/attachmentRelease.js";
import {
  CHANNEL_HUB_ATTACHMENT_RELEASE,
  CHANNEL_HUB_STAGE_SLOTS,
} from "../../../../main/messages/lib/channelHubAttachmentRelease.js";
// Stable Channel Hub send/retry identity reserved by R1A and implemented by
// the additive R4A reliable-send route. The legacy sender remains unchanged.

export const HUB_SEND_CONTRACT_VERSION = 1;
export const HUB_SEND_STATUS = Object.freeze({
  PENDING: "pending",
  FAILED: "failed",
  SUCCEEDED: "succeeded",
  DISCARDED: "discarded",
});

export const HUB_SEND_RECEIPT_STATUS = Object.freeze({
  CREATED: "created",
  DUPLICATE: "duplicate",
});

export const HUB_ATTACHMENT_STAGE_STATUS = Object.freeze({ VERIFIED: "verified" });

// Attachments per message, and the highest stage slot one send may use: slot
// 0 only while one is released (the server's rule today).
export const HUB_MAX_ATTACHMENTS = Math.max(1, Math.min(5, CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles));
export const HUB_MAX_STAGE_ORDINAL = HUB_MAX_ATTACHMENTS > 1 ? CHANNEL_HUB_STAGE_SLOTS - 1 : 0;
const stageOrdinal = (value) => Number.isSafeInteger(value) && value >= 0 && value <= HUB_MAX_STAGE_ORDINAL;

function positiveId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function uuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(String(value || ""));
}

export function validateHubSendAction(value, { maxAttachments = HUB_MAX_ATTACHMENTS } = {}) {
  const issues = [];
  const attachmentLimit = Math.max(1, Math.min(5, Math.trunc(Number(maxAttachments)) || 1));
  if (value?.version !== HUB_SEND_CONTRACT_VERSION) issues.push("unsupported_version");
  if (!uuid(value?.actionKey)) issues.push("invalid_action_key");
  if (!positiveId(value?.target?.verseId)) issues.push("invalid_verse_id");
  if (!positiveId(value?.target?.roomId)) issues.push("invalid_room_id");
  if (!positiveId(value?.target?.channelId)) issues.push("invalid_channel_id");
  if (typeof value?.body !== "string" || value.body.length > 2000) issues.push("invalid_body");
  if (value?.replyToMessageId != null && !uuid(value.replyToMessageId)) {
    issues.push("invalid_reply_target");
  }
  if (!Array.isArray(value?.attachments) || value.attachments.length > attachmentLimit) {
    issues.push("invalid_attachments");
  } else {
    if (new Set(value.attachments.map((attachment) => attachment?.clientAttachmentId)).size !== value.attachments.length) {
      issues.push("duplicate_attachment_id");
    }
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
  maxAttachments = HUB_MAX_ATTACHMENTS,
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
  const validation = validateHubSendAction(value, { maxAttachments });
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

function exactKeys(value, expected) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  return actual.length === expected.length
    && actual.every((key, index) => key === [...expected].sort()[index]);
}

export function validateHubReliableSendReceipt(value, expectedAction = null) {
  const issues = [];
  const receiptKeys = [
    "version", "actionKey", "status", "messageId", "createdAt",
    "replayed", "retryable", "target",
  ];
  if (Object.hasOwn(value || {}, "attachments")) receiptKeys.push("attachments");
  if (!exactKeys(value, receiptKeys)) issues.push("receipt_shape_invalid");
  if (value?.version !== HUB_SEND_CONTRACT_VERSION) issues.push("unsupported_version");
  if (!uuid(value?.actionKey)) issues.push("invalid_action_key");
  if (!Object.values(HUB_SEND_RECEIPT_STATUS).includes(value?.status)) issues.push("invalid_status");
  if (!uuid(value?.messageId)) issues.push("invalid_message_id");
  if (
    typeof value?.createdAt !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value.createdAt)
    || !Number.isFinite(Date.parse(value.createdAt))
  ) issues.push("invalid_created_at");
  if (value?.retryable !== false) issues.push("success_cannot_be_retryable");
  if (value?.status === HUB_SEND_RECEIPT_STATUS.CREATED && value?.replayed !== false) {
    issues.push("created_replay_mismatch");
  }
  if (value?.status === HUB_SEND_RECEIPT_STATUS.DUPLICATE && value?.replayed !== true) {
    issues.push("duplicate_replay_mismatch");
  }
  if (!exactKeys(value?.target, ["verseId", "roomId", "channelId"])) {
    issues.push("target_shape_invalid");
  }
  if (!positiveId(value?.target?.verseId)) issues.push("invalid_verse_id");
  if (!positiveId(value?.target?.roomId)) issues.push("invalid_room_id");
  if (!positiveId(value?.target?.channelId)) issues.push("invalid_channel_id");
  if (Object.hasOwn(value || {}, "attachments")) {
    if (!Array.isArray(value.attachments) || value.attachments.length > HUB_MAX_ATTACHMENTS) {
      issues.push("invalid_receipt_attachments");
    } else {
      // A message's attachments are bound in send order: ordinal = position.
      for (const [index, attachment] of value.attachments.entries()) {
        if (!exactKeys(attachment, [
          "id", "stageId", "ordinal", "name", "mediaClass", "mimeType", "sizeBytes",
        ])) issues.push("invalid_receipt_attachment_shape");
        if (!uuid(attachment?.id) || !uuid(attachment?.stageId)) issues.push("invalid_receipt_attachment_id");
        if (attachment?.ordinal !== index) issues.push("invalid_receipt_attachment_ordinal");
        if (typeof attachment?.name !== "string" || !attachment.name || attachment.name.length > 255) issues.push("invalid_receipt_attachment_name");
        if (!["image", "document"].includes(attachment?.mediaClass)) issues.push("invalid_receipt_attachment_class");
        if (typeof attachment?.mimeType !== "string" || attachment.mimeType.length > 128) issues.push("invalid_receipt_attachment_type");
        if (!Number.isSafeInteger(attachment?.sizeBytes) || attachment.sizeBytes <= 0) issues.push("invalid_receipt_attachment_size");
      }
    }
  }

  if (expectedAction) {
    if (value?.actionKey !== expectedAction.actionKey) issues.push("action_mismatch");
    if (
      value?.target?.verseId !== expectedAction.target?.verseId
      || value?.target?.roomId !== expectedAction.target?.roomId
      || value?.target?.channelId !== expectedAction.target?.channelId
    ) issues.push("target_mismatch");
  }
  return { ok: issues.length === 0, issues };
}

export function parseHubReliableSendReceipt(value, expectedAction = null) {
  const validation = validateHubReliableSendReceipt(value, expectedAction);
  if (!validation.ok) {
    const error = new Error("Invalid reliable send receipt");
    error.code = "send_receipt_invalid";
    error.issues = validation.issues;
    throw error;
  }
  const parsed = {
    version: value.version,
    actionKey: value.actionKey,
    status: value.status,
    messageId: value.messageId,
    createdAt: value.createdAt,
    replayed: value.replayed,
    retryable: false,
    target: { ...value.target },
  };
  if (Array.isArray(value.attachments)) {
    parsed.attachments = value.attachments.map((attachment) => ({ ...attachment }));
  }
  return parsed;
}

export function validateHubAttachmentStageReceipt(value, expected = null) {
  const issues = [];
  if (!exactKeys(value, [
    "version", "stageId", "actionKey", "target", "ordinal", "attachment",
    "status", "expiresAt", "replayed",
  ])) issues.push("stage_receipt_shape_invalid");
  if (value?.version !== HUB_SEND_CONTRACT_VERSION) issues.push("unsupported_version");
  if (!uuid(value?.stageId) || !uuid(value?.actionKey)) issues.push("invalid_stage_identity");
  if (!exactKeys(value?.target, ["verseId", "roomId", "channelId"])) issues.push("target_shape_invalid");
  if (!positiveId(value?.target?.verseId) || !positiveId(value?.target?.roomId) || !positiveId(value?.target?.channelId)) issues.push("invalid_target");
  if (!stageOrdinal(value?.ordinal)) issues.push("invalid_ordinal");
  if (!exactKeys(value?.attachment, ["name", "mediaClass", "mimeType", "sizeBytes"])) issues.push("attachment_shape_invalid");
  if (typeof value?.attachment?.name !== "string" || !value.attachment.name || value.attachment.name.length > 255) issues.push("invalid_attachment_name");
  if (!["image", "document"].includes(value?.attachment?.mediaClass)) issues.push("invalid_attachment_class");
  if (typeof value?.attachment?.mimeType !== "string" || value.attachment.mimeType.length > 128) issues.push("invalid_attachment_type");
  if (!Number.isSafeInteger(value?.attachment?.sizeBytes) || value.attachment.sizeBytes <= 0 || value.attachment.sizeBytes > MESSAGE_ATTACHMENT_BYTES) issues.push("invalid_attachment_size");
  if (value?.status !== HUB_ATTACHMENT_STAGE_STATUS.VERIFIED) issues.push("invalid_stage_status");
  if (typeof value?.expiresAt !== "string" || !Number.isFinite(Date.parse(value.expiresAt))) issues.push("invalid_expiry");
  if (typeof value?.replayed !== "boolean") issues.push("invalid_replay_truth");
  if (expected) {
    if (value?.actionKey !== expected.actionKey) issues.push("action_mismatch");
    if (value?.target?.verseId !== expected.verseId || value?.target?.roomId !== expected.roomId || value?.target?.channelId !== expected.channelId) issues.push("target_mismatch");
    if (Object.hasOwn(expected, "ordinal") && value?.ordinal !== expected.ordinal) issues.push("ordinal_mismatch");
  }
  return { ok: issues.length === 0, issues };
}

export function parseHubAttachmentStageReceipt(value, expected = null) {
  const validation = validateHubAttachmentStageReceipt(value, expected);
  if (!validation.ok) {
    const error = new Error("Invalid attachment stage receipt");
    error.code = "attachment_stage_receipt_invalid";
    error.issues = validation.issues;
    throw error;
  }
  return {
    version: value.version,
    stageId: value.stageId,
    actionKey: value.actionKey,
    target: { ...value.target },
    ordinal: value.ordinal,
    attachment: { ...value.attachment },
    status: value.status,
    expiresAt: value.expiresAt,
    replayed: value.replayed,
  };
}
