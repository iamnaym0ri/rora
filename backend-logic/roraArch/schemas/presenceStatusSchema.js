import { z } from "zod";

export const presenceStatusSchema = z.object({
  status: z.enum(["active", "idle", "inactive", "dnd", "offline"]),
  customStatus: z.string().max(200).optional().nullable(),
});
