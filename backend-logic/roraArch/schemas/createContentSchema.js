import { z } from "zod";

export const createContentSchema = z.object({
  text_content: z
    .string()
    .max(5000, "Text content too long")
    .optional()
    .nullable(),
  media: z.any().optional(),
  visibility: z
    .enum(["public", "friends", "private"])
    .default("public"),
  post_type: z
    .string()
    .max(50)
    .optional(),
  hashtags: z
    .array(z.string().max(100))
    .max(30)
    .optional(),
  mentions: z
    .array(z.string().max(100))
    .max(50)
    .optional(),
});
