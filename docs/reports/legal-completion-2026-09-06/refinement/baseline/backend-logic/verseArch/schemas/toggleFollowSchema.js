import { z } from "zod";

export const toggleFollowSchema = z.object({
  verseType: z.string().min(1).max(50),
  targetSubAccId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
});
