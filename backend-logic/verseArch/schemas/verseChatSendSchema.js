import { z } from "zod";

export const verseChatSendSchema = z.object({
  verseType: z.string().min(1),
  channelKey: z.string().min(1),
  content: z
    .string()
    .max(2000, "Message too long"),
  replyToId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional().nullable(),
  mediaUrl: z
    .string()
    .optional()
    .nullable(),
  mediaType: z
    .string()
    .optional()
    .nullable(),
});
