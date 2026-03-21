import { z } from "zod";

export const replyVerseDmSchema = z.object({
  verseKey: z.string().min(1).max(50),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(100),
  ]),
  content: z.string().max(5000).optional().nullable(),
  mediaUrl: z.string().max(2000).optional().nullable(),
  mediaType: z.string().max(50).optional().nullable(),
});
