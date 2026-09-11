import { z } from "zod";

const optionalString = z.string().max(4000).optional();

export const legacyUploadSchema = z
  .object({
    type: z.string().trim().min(1, "type is required").max(64),
    tweet: optionalString,
    caption: optionalString,
    hashtags: optionalString,
    user: z.unknown().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "tweet" && !String(value.tweet || "").trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tweet"],
        message: "tweet is required when type is tweet",
      });
    }
  });
