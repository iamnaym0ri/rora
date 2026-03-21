import { z } from "zod";

export const feedEventSchema = z.object({
  postId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
  eventType: z.string().min(1),
  verseType: z.string().min(1),
  dwellMs: z
    .number()
    .min(0)
    .max(300000)
    .optional(),
});
