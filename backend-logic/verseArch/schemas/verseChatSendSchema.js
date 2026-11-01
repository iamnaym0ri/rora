import { z } from "zod";

// PHASE 11UX hotfix — Channel Hub chat send was dropping messages because
// `verseId` and `room_id` were never declared on this schema. The validate
// middleware replaces `req.body` with `result.data`, so any field absent
// from the schema is silently stripped before `attachVerseRuntimeContext`
// can read body.verseId and before `sendChatMessage` can read body.room_id.
// That collapsed self-verse channel sends back to the predefined-subaccount
// + legacy-chat path, breaking persistence and RLS scoping.
export const verseChatSendSchema = z.object({
  verseType: z.string().min(1),
  // verseId is required for self-verse channel sends (the runtime context
  // reads body.verseId). Optional so legacy predefined chat keeps working.
  verseId: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
  channelKey: z.string().min(1),
  // room_id is required for Channel Hub recipe sends. Optional so legacy
  // (verseType, channelKey) chat keeps working.
  room_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
  content: z
    .string()
    .max(2000, "Message too long")
    .optional()
    .nullable(),
  // CS6-ROOM-RETRY (cs6-room-retry): the failed original a keyed send replaces. Only with Idempotency-Key.
  replacesMessageId: z.string().uuid().optional().nullable(),
  replyToId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional().nullable(),
  mediaUrl: z
    .string()
    .optional()
    .nullable(),
  mediaType: z
    .string()
    .optional()
    .nullable(),
  // PHASE 11UX — Optional first-class channel id (verse_chat_channels.id)
  // for the Channel Hub recipe. When present, the API enforces the
  // channel's write_policy / posting_mode against the requester's role.
  channel_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
  // PS-FUNC-API-066 (composer-stage-2026-11-01.1): the file staged on attach, { operationId, items: [{ slot, source }] }.
  // Validated strictly by shared/composerStagedMedia.js; a keyed send fingerprints it with the rest of the body.
  stagedMedia: z.any().optional(),
});
