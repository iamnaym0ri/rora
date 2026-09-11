import { z } from "zod";

export const presenceBatchSchema = z.object({
  userIds: z.array(
    z.union([z.number().int().positive(), z.string().min(1).max(40)])
  ).max(100),
});
