import { z } from "zod";

const jsonOrObject = (schema) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);

const mediaMetaSchema = z.array(z.object({}).passthrough()).optional();

export const versePostUpdateSchema = z.object({
  meta: jsonOrObject(
    z.object({
      postId: z.coerce.number().int().positive(),
      verseType: z.string().trim().min(1),
      verseId: z.string().trim().min(1).optional(),
      caption: z.string().max(2000).optional(),
      hashtags: z.union([z.array(z.string().max(50)), z.string()]).optional(),
      visibility: z.enum(["public", "private", "followers"]).optional(),
      primaryAesthetic: z.union([z.string().trim().min(1), z.number().int().positive()]).optional(),
      vibeTags: z.array(z.string().max(50)).max(24).optional(),
      allowComments: z.boolean().optional(),
      allowRemix: z.boolean().optional(),
      contentWarning: z.boolean().optional(),
      style: z.object({}).passthrough().optional(),
      coverIndex: z.coerce.number().int().min(0).optional(),
      mediaMeta: mediaMetaSchema,
      seed: z.unknown().optional(),
    }).passthrough()
  ),
});
