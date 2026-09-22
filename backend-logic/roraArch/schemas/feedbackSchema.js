import { z } from "zod";

export const feedbackSchema = z.object({
  category: z
    .string()
    .min(1)
    .max(50),
  subject: z
    .string()
    .min(1)
    .max(200, "Subject too long"),
  body: z
    .string()
    .min(1)
    .max(5000, "Body too long"),
  verse_type: z
    .string()
    .optional(),
  // Track A / A2c — the Verse this feedback is about. Optional; the global
  // support path sends nothing. Declared because `z.object` strips unknown
  // keys, so an undeclared field would vanish before the handler.
  // Accepted here only as a shape; the SERVER then proves the submitter can
  // actually reach that Verse (`feedbackVerseContext.js`).
  verse_id: z
    .union([z.number().int().positive(), z.string().regex(/^\d+$/)])
    .optional(),
  origin_architecture: z
    .enum(["main", "verse"])
    .optional(),
});
