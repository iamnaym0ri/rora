import { z } from "zod";

export const reportSchema = z.object({
  subject_type: z.enum([
    "post",
    "comment",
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
});
