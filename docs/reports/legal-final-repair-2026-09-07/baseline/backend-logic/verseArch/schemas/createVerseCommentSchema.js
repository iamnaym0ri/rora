import { z } from "zod";

export const createVerseCommentSchema = z.object({
  verseType: z.string().min(1).max(50),
  text: z.string().min(1).max(5000),
  parent_comment_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
});
