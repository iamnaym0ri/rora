import { z } from "zod";

const deletePostIdSchema = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/),
]).transform((value) => Number(value));

export const deleteContentBatchSchema = z.object({
  postIds: z.array(deletePostIdSchema)
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "postIds must be unique",
      path: ["postIds"],
    }),
});
