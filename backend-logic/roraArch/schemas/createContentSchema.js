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
  // PS-FUNC-API-066 (composer-stage-2026-11-01.1): media staged on attach, { operationId, items }. Strictly validated
  // by shared/composerStagedMedia.js; re-emitted below so the keyed fingerprint covers it.
  stagedMedia: z.any().optional(),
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
  // The author's content warning. Multipart sends every field as a string, so
  // this accepts the same shapes `readContentWarning` normalises rather than
  // demanding a real boolean the form cannot produce.
  contentWarning: optionalBoolish,
}).transform((value) => ({
  postType: value.postType ?? value.post_type ?? undefined,
  textContent: value.textContent ?? value.text_content ?? undefined,
  caption: value.caption ?? undefined,
  media: value.media,
  stagedMedia: value.stagedMedia,
  visibility: value.visibility,
  hashtags: value.hashtags,
  mentions: value.mentions,
  blocks: value.blocks,
  allowLikes: value.allowLikes,
  allowComments: value.allowComments,
  replyPermission: value.replyPermission,
  // MUST be re-emitted here. The transform whitelists its output, and
  // `validate` then replaces `req.body` with it — so a field missing from this
  // list is stripped before the handler, and before `requestOperation`
  // fingerprints the request. A warning that never reaches the fingerprint is a
  // warning an author could toggle on a retry without breaking request
  // identity, which is exactly what the reliable-action contract forbids.
  contentWarning: value.contentWarning,
}));
