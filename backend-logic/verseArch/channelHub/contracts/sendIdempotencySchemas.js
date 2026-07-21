import { z } from "zod";

// R4 reservation only. No current route/model consumes this schema and no
// duplicate-suppression behavior is claimed by R1A.
export const CHANNEL_HUB_SEND_CONTRACT_VERSION = 1;

export const CHANNEL_HUB_SEND_RECEIPT_STATUS = Object.freeze({
  CREATED: "created",
  DUPLICATE: "duplicate",
  FAILED: "failed",
});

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
  attachments: z.array(attachmentSchema).max(1),
}).strict().refine(
  (value) => value.body.trim().length > 0 || value.attachments.length > 0,
  { message: "A send requires text or one attachment" }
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
