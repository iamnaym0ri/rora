import { z } from "zod";

export const verseJoinRequestSchema = z.object({
  // An optional note to the Verse owner. The DB caps it at 300 characters;
  // the service trims and truncates before insert so a long body is a shorter
  // request rather than a 400.
  message: z.string().max(300).optional().nullable(),
}).partial();
