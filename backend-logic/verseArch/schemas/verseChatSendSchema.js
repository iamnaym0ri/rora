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
  // PHASE 11UX — Optional first-class channel id (verse_chat_channels.id)
  // for the Channel Hub recipe. When present, the API enforces the
  // channel's write_policy / posting_mode against the requester's role.
  channel_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
});
