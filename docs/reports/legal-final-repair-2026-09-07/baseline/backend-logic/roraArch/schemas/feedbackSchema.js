import { z } from "zod";

export const feedbackSchema = z.object({
  category: z
    .string()
    .min(1)
    .max(50),
  subject: z
    .string()
    .min(1)
    .max(200, "Subject too long"),
  body: z
    .string()
    .min(1)
    .max(5000, "Body too long"),
  verse_type: z
    .string()
    .optional(),
  origin_architecture: z
    .enum(["main", "verse"])
    .optional(),
});
