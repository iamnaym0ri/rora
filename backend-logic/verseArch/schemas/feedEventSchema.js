import { z } from "zod";

export const feedEventSchema = z.object({
  postId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
  eventType: z.string().min(1),
  verseType: z.string().min(1),
  // Optional self-verse instance id. When present the handler resolves the
  // viewer subaccount via Mode 2; self-verses share a base versetype, so a
  // versetype-only lookup is ambiguous without it.
  verseId: z.union([z.number().int().positive(), z.string().min(1)]).optional(),
  dwellMs: z
    .number()
    .min(0)
    .max(300000)
    .optional(),
});
