import { z } from "zod";

export const respondFollowRequestSchema = z.object({
  verseType: z.string().min(1).max(50),
  requesterSubAccId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  decision: z.enum(["accept", "deny"]),
});
