import { z } from "zod";

export const externalShareSchema = z.object({
  contentId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  contentType: z.string().min(1).max(50),
  channel: z.string().min(1).max(40).optional().nullable(),
});
