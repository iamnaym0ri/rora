import { z } from "zod";

export const appealSchema = z.object({
  subject_type: z.enum([
    "post",
    "comment",
    "main_dm_message",
    "verse_dm_message",
    "verse_chat_message",
    "user_profile",
    "verse_profile",
  ]),
  subject_id: z.string().min(1),
  appellant_statement: z
    .string()
    .min(20, "Statement must be at least 20 characters")
    .max(2000, "Statement too long"),
  subaccount_id: z
    .number()
    .int()
    .positive()
    .optional(),
});
