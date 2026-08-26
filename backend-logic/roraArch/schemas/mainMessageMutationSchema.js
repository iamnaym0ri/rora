import { z } from "zod";

const threadId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/),
]);

export const mainMessageEditSchema = z.object({
  threadId,
  body: z.string().trim().min(1).max(4000),
}).strict();

export const mainMessageDeleteSchema = z.object({
  threadId,
}).strict();

export const mainMessageForwardSchema = z.object({
  sourceThreadId: threadId,
  messageId: threadId,
  targetThreadId: threadId.optional(),
  targetUserId: threadId.optional(),
}).strict().superRefine((value, ctx) => {
  const destinations = [value.targetThreadId, value.targetUserId].filter((entry) => entry != null);
  if (destinations.length !== 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetThreadId"],
      message: "Choose exactly one forwarding destination",
    });
  }
});
