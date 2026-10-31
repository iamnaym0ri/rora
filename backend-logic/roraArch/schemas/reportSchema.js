import { z } from "zod";

export const reportSchema = z.object({
  subject_type: z.enum([
    "post",
    "comment",
    // Rora's own curated feed content. Moderators could always act on one of
    // these; until Phase 7.5 no user could report one, because it was missing
    // from this list AND from the database CHECK behind it.
    "seed_asset",
    "main_dm_message",
    "verse_dm_message",
    "verse_chat_message",
    "user_profile",
    "verse_profile",
  ]),
  subject_id: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]),
  origin_architecture: z.enum(["main", "verse"]),
  verse_type: z.string().max(50).optional().nullable(),
  reason_code: z.string().min(1).max(50),
  details: z.string().max(2000).optional().nullable(),
  // The reporter's Verse subaccount, when the report was filed from inside a
  // Verse. The client has always sent it and the controller has always read
  // it into `reporterSubaccountId`, but it was never declared here — and
  // `validate()` replaces `req.body` with the parsed result, so Zod stripped
  // it on the way through and `content_reports.reporter_subaccount_id` was
  // always null. Declaring it restores the behaviour the controller and the
  // repository were already written for; nothing about the request or the
  // response shape changes.
  subaccount_id: z.union([
    z.number().int().positive(),
    z.string().min(1).max(64),
  ]).optional().nullable(),
  // CS-2 / 16-6b (PS-AGE-API-907): a report filed from inside a call names the call session. The database attaches
  // the call's details only when it proves both people were in that call (migration PLATFORM_SWEEP 17).
  call_session_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^[1-9][0-9]{0,17}$/),
  ]).optional().nullable(),
});
