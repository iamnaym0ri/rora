import { z } from "zod";

export const verseDmSendSchema = z.object({
  verseType: z.string().min(1),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
  content: z
    .string()
    .max(5000, "Message too long")
    .optional()
    .nullable(),
  mediaUrl: z
    .string()
    .optional()
    .nullable(),
  mediaType: z
    .string()
    .optional()
    .nullable(),
  replyToMessageId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional().nullable(),
});
