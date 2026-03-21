import { z } from "zod";

export const versePostCreateSchema = z.object({
  caption: z
    .string()
    .max(2000, "Caption too long")
    .optional(),
  tags: z
    .array(z.string().max(50))
    .max(10)
    .optional(),
  verseType: z.string().min(1),
  aestheticId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional(),
  visibility: z
    .enum(["public", "private", "followers"])
    .default("public"),
});
