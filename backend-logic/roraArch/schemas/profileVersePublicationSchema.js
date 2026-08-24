import { z } from "zod";

export const profileVersePublicationSchema = z.object({
  audience: z.enum(["inherit", "public", "friends", "self"]).optional(),
  status: z.enum(["published", "archived", "removed"]).optional(),
}).refine((value) => value.audience !== undefined || value.status !== undefined, {
  message: "At least one publication setting is required",
});
