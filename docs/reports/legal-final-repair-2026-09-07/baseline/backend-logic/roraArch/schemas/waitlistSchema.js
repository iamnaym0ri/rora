import { z } from "zod";

export const waitlistSchema = z.object({
  email: z
    .string()
    .email("Invalid email address"),
  name: z
    .string()
    .max(100)
    .optional(),
  instagram_handle: z
    .string()
    .max(50)
    .optional(),
  reason: z
    .string()
    .max(500)
    .optional(),
});
