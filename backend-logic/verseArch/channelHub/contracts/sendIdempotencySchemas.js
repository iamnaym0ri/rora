import { z } from "zod";

// R1A reserved this shape; R4A now consumes it at the additive reliable-send
// route while preserving the original request vocabulary.
export const CHANNEL_HUB_SEND_CONTRACT_VERSION = 1;

export const CHANNEL_HUB_SEND_RECEIPT_STATUS = Object.freeze({
  CREATED: "created",
  DUPLICATE: "duplicate",
  FAILED: "failed",
});

export const CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE = Object.freeze({
  INVALID: "CHANNEL_HUB_SEND_INVALID",
  ATTACHMENT_UNAVAILABLE: "CHANNEL_HUB_ATTACHMENT_UNAVAILABLE",
  AUTHORITY_UNAVAILABLE: "CHANNEL_HUB_SEND_AUTHORITY_UNAVAILABLE",
  IDEMPOTENCY_CONFLICT: "CHANNEL_HUB_IDEMPOTENCY_CONFLICT",
  TEMPORARY_FAILURE: "CHANNEL_HUB_SEND_TEMPORARY_FAILURE",
  // VERSE-B6S2 W-2: a send with 2–5 attachments reached an API whose database
  // doesn't have the multi-attachment migration yet. Nothing was written.
  MULTI_ATTACHMENT_UNAVAILABLE: "CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE",
  // PLATFORM-SWEEP 25 (review R4): this send was committed and its message was later deleted. Definite: never resend.
  COMMITTED_UNAVAILABLE: "CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE",
});

// VERSE-B6S2 W-2 (owner, 24 Oct: "Up to 5 in one message").
export const CHANNEL_HUB_MAX_ATTACHMENTS = 5;

const positiveId = z.number().int().positive().safe();

const attachmentSchema = z.object({
  clientAttachmentId: z.string().uuid(),
  name: z.string().max(255),
  mediaType: z.string().max(128),
}).strict();

export const channelHubSendIdempotencyRequestSchema = z.object({
  version: z.literal(CHANNEL_HUB_SEND_CONTRACT_VERSION),
  actionKey: z.string().uuid(),
  target: z.object({
    verseId: positiveId,
    roomId: positiveId,
    channelId: positiveId,
  }).strict(),
  body: z.string().max(2000),
  replyToMessageId: z.string().uuid().nullable(),
  attachments: z.array(attachmentSchema).max(CHANNEL_HUB_MAX_ATTACHMENTS),
}).strict().refine(
  (value) => value.body.trim().length > 0 || value.attachments.length > 0,
  { message: "A send requires text or an attachment" }
).refine(
  (value) => new Set(value.attachments.map((attachment) => attachment.clientAttachmentId)).size === value.attachments.length,
  { message: "Each attachment is a different staged file" }
);

export const channelHubSendIdempotencyReceiptSchema = z.object({
  version: z.literal(CHANNEL_HUB_SEND_CONTRACT_VERSION),
  actionKey: z.string().uuid(),
  status: z.enum(Object.values(CHANNEL_HUB_SEND_RECEIPT_STATUS)),
  messageId: z.string().uuid().nullable(),
  retryable: z.boolean(),
}).strict().superRefine((value, ctx) => {
  if (
    [
      CHANNEL_HUB_SEND_RECEIPT_STATUS.CREATED,
      CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE,
    ].includes(value.status)
    && value.messageId == null
  ) {
    ctx.addIssue({ code: "custom", message: "Successful or duplicate receipt requires messageId" });
  }
  if (value.status === CHANNEL_HUB_SEND_RECEIPT_STATUS.FAILED && value.messageId != null) {
    ctx.addIssue({ code: "custom", message: "Failed receipt cannot claim a messageId" });
  }
  if (value.status !== CHANNEL_HUB_SEND_RECEIPT_STATUS.FAILED && value.retryable) {
    ctx.addIssue({ code: "custom", message: "Created/duplicate receipt cannot be retryable" });
  }
});

// R4A final wire receipt. The earlier receipt schema above remains importable
// for the locked R1 fixture vocabulary; the production reliable-send lane adds
// the exact reconciliation target, authoritative timestamp, and explicit replay
// bit required to reconcile into the existing selected-stage source.
export const channelHubReliableSendReceiptSchema = z.object({
  version: z.literal(CHANNEL_HUB_SEND_CONTRACT_VERSION),
  actionKey: z.string().uuid(),
  status: z.enum([
    CHANNEL_HUB_SEND_RECEIPT_STATUS.CREATED,
    CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE,
  ]),
  messageId: z.string().uuid(),
  createdAt: z.string().datetime({ offset: true }),
  replayed: z.boolean(),
  retryable: z.literal(false),
  target: z.object({
    verseId: positiveId,
    roomId: positiveId,
    channelId: positiveId,
  }).strict(),
  attachments: z.array(z.object({
    id: z.string().uuid(),
    stageId: z.string().uuid(),
    // The position in the message (0–4), in the order the sender arranged them.
    ordinal: z.number().int().min(0).max(CHANNEL_HUB_MAX_ATTACHMENTS - 1),
    name: z.string().min(1).max(255),
    mediaClass: z.enum(["image", "document"]),
    mimeType: z.string().max(128),
    sizeBytes: z.number().int().positive(),
  }).strict()).max(CHANNEL_HUB_MAX_ATTACHMENTS).optional(),
}).strict().superRefine((value, ctx) => {
  const replayMatches = value.status === CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE
    ? value.replayed === true
    : value.replayed === false;
  if (!replayMatches) {
    ctx.addIssue({ code: "custom", message: "Receipt status and replay truth disagree" });
  }
});
