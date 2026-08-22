import { z } from "zod";

// Owner-only append to the existing Verse audit stream. The note is bounded
// and the target identity is derived from the path's membership server-side.
export const verseMemberNoteSchema = z.object({
  note: z.string().trim().min(1).max(280),
}).strict();

