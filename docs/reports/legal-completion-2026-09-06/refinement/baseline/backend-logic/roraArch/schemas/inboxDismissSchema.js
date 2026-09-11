import { z } from "zod";

export const inboxDismissSchema = z.object({
  eventId: z.union([z.string().min(1), z.number().int().positive()]),
});
