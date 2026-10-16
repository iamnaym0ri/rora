import { z } from "zod";
import { messageStagedAttachmentsSchema } from './messageAttachmentSchema.js';

export const sendMessageSchema = z.object({
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
  text: z
    .string()
    .max(4000, "Message too long")
    .optional()
    .nullable(),
  attachments: z.any().optional(),
  gif: z.any().optional(),
  replyToMessageId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional().nullable(),
});

// A separate URL prevents an old backend from silently stripping staged media
// and committing only the text. Keep the legacy schema/route contract intact.
export const sendStagedMessageSchema = sendMessageSchema.extend({
  stagedAttachments: messageStagedAttachmentsSchema,
});
