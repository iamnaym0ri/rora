import { z } from "zod";

export const joinVerseSchema = z.object({
  verseType: z.string().min(1).max(50),
  // Additive self-Verse identity. Without this field Zod stripped the instance
  // id before the handler, collapsing every self Verse onto its template key.
  verseId: z.coerce.number().int().positive().optional(),
});
