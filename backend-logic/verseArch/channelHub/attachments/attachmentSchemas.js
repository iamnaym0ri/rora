import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../../shared/uploadByteLimits.js';
import { z } from "zod";

const positiveIdText = z.union([z.string().regex(/^\d+$/), z.number().int().positive()])
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0);

export const channelHubAttachmentStageRequestSchema = z.object({
  version: z.union([z.literal("1"), z.literal(1)]).transform(() => 1),
  actionKey: z.string().uuid(),
  roomId: positiveIdText,
  channelId: positiveIdText,
  // VERSE-B6S2 W-2: a slot within the send action (0–15), not the message
  // position. The client never reuses a slot within one action, so it needs more
  // slots than attachments. A database without the W-2 migration still refuses
  // a slot above 0 in the allocator.
  ordinal: z.union([z.string().regex(/^\d{1,2}$/), z.number().int()])
    .transform((value) => Number(value))
    .refine((value) => Number.isInteger(value) && value >= 0 && value <= 15, "ordinal must be 0–15"),
}).strict();

// JSON provider staging uses the existing target/action/slot envelope.
export const channelHubProviderGifStageRequestSchema = channelHubAttachmentStageRequestSchema.extend({
  gif: z.object({
    type: z.literal("gif").default("gif"),
    provider: z.literal("giphy"),
    providerId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional(),
    id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional(),
    url: z.string().url().max(2000),
    previewUrl: z.string().max(2000).nullish().transform(value => value ?? null),
    width: z.number().int().positive().nullish().transform(value => value ?? null),
    height: z.number().int().positive().nullish().transform(value => value ?? null),
  }).strict().refine(gif => Boolean(gif.providerId || gif.id) && (!gif.providerId || !gif.id || gif.providerId === gif.id),
    "provider ID required and aliases must agree")
    .transform(gif => ({ type: gif.type, provider: gif.provider, providerId: gif.providerId || gif.id,
      url: gif.url, previewUrl: gif.previewUrl, width: gif.width, height: gif.height })),
}).strict();

export const channelHubAttachmentStageReceiptSchema = z.object({
  version: z.literal(1),
  stageId: z.string().uuid(),
  actionKey: z.string().uuid(),
  target: z.object({
    verseId: z.number().int().positive().safe(),
    roomId: z.number().int().positive().safe(),
    channelId: z.number().int().positive().safe(),
  }).strict(),
  ordinal: z.number().int().min(0).max(15),
  attachment: z.object({
    name: z.string().min(1).max(255),
    mediaClass: z.enum(["image", "document"]),
    mimeType: z.string().max(128),
    sizeBytes: z.number().int().positive().max(MESSAGE_ATTACHMENT_MAX_BYTES),
  }).strict(),
  status: z.literal("verified"),
  expiresAt: z.string().datetime({ offset: true }),
  replayed: z.boolean(),
}).strict();

export const channelHubAttachmentDescriptorSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  mediaClass: z.enum(["image", "document"]),
  mimeType: z.string().max(128),
  sizeBytes: z.number().int().positive(),
  access: z.object({ available: z.literal(true) }).strict(),
}).strict();
