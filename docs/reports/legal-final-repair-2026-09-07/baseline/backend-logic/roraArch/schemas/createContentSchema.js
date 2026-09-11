import { z } from "zod";

const optionalText = z
  .string()
  .max(5000, "Text content too long")
  .optional()
  .nullable();

const optionalStringArray = z.union([
  z.array(z.string().max(100)),
  z.string().max(3000),
]).optional();

const optionalBoolish = z.union([
  z.boolean(),
  z.enum(["true", "false"]),
]).optional();

export const createContentSchema = z.object({
  postType: z.string().max(50).optional(),
  post_type: z.string().max(50).optional(),
  textContent: optionalText,
  text_content: optionalText,
  caption: optionalText,
  media: z.any().optional(),
  visibility: z
    .enum(["public", "friends", "private"])
    .default("public"),
  hashtags: optionalStringArray,
  mentions: optionalStringArray,
  blocks: z.any().optional(),
  allowLikes: optionalBoolish,
  allowComments: optionalBoolish,
  replyPermission: z
    .enum(["everyone", "friends", "mentioned_only", "nobody"])
    .optional(),
}).transform((value) => ({
  postType: value.postType ?? value.post_type ?? undefined,
  textContent: value.textContent ?? value.text_content ?? undefined,
  caption: value.caption ?? undefined,
  media: value.media,
  visibility: value.visibility,
  hashtags: value.hashtags,
  mentions: value.mentions,
  blocks: value.blocks,
  allowLikes: value.allowLikes,
  allowComments: value.allowComments,
  replyPermission: value.replyPermission,
}));
