import { z } from "zod";

export const shareContentSchema = z.object({
  friendId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  contentId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  contentType: z.string().min(1).max(50),
  contentPreview: z.string().max(500).optional().nullable(),
  navTarget: z.record(z.string(), z.unknown()).optional().nullable(),
});
