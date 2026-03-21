import { z } from "zod";

export const friendRequestSchema = z.object({
  targetUserId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
});
