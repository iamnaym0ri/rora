import { z } from "zod";

export const shareContentSchema = z.object({
  friendId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]).optional(),
  threadId: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional(),
  contentId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  contentType: z.string().min(1).max(50),
  contentPreview: z.string().max(500).optional().nullable(),
  enterVerseUrl: z.string().max(1000).optional().nullable(),
  navTarget: z.record(z.string(), z.unknown()).optional().nullable(),
}).strict().superRefine((value, ctx) => {
  const destinations = [value.friendId, value.threadId].filter((entry) => entry != null);
  if (destinations.length !== 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["friendId"],
      message: "Choose exactly one friend or conversation",
    });
  }
});
