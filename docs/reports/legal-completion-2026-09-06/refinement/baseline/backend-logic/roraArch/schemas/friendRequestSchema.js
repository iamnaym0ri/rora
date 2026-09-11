import { z } from "zod";

const friendTargetSchema = z.union([
  z.number().int().positive(),
  z.string().min(1),
]);

export const friendRequestSchema = z.object({
  targetUserId: friendTargetSchema.optional(),
  friendU: z.string().min(1).optional(),
}).superRefine((value, ctx) => {
  if (value.targetUserId == null && !String(value.friendU || "").trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetUserId"],
      message: "targetUserId or friendU is required",
    });
  }
});
