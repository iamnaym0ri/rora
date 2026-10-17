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
  ordinal: z.union([z.literal("0"), z.literal(0)]).transform(() => 0),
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
  ordinal: z.literal(0),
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
