import { z } from "zod";

export const inboxDismissBatchSchema = z.object({
  eventIds: z.array(z.union([z.string().min(1), z.number().int().positive()])).min(1),
});
