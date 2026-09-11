import { z } from "zod";

export const profileVerseCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
  parentCommentId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional().nullable(),
});
