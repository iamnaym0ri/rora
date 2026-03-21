import { z } from "zod";

export const addPostToBoardSchema = z.object({
  verseType: z.string().min(1).max(50),
  postId: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/, "postId must be numeric"),
  ]),
});
