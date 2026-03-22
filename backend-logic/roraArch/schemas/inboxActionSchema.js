import { z } from "zod";

export const inboxActionSchema = z.object({
  eventId: z.union([z.string().min(1), z.number().int().positive()]),
  action: z.string().min(1),
});
