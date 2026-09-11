import { z } from "zod";

export const createInteractionV2Schema = z.object({
  text: z.string().min(1).max(5000),
  parentCommentId: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
});
