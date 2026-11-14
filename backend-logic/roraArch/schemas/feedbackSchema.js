import { z } from "zod";

// Release 2.2.19 (owner item 20): each field says what is wrong with it; the form shows the message as it is
// (moderationController: validate(feedbackSchema, { fieldMessages: true })).
export const feedbackSchema = z.object({
  category: z
    .string({ error: "Choose a category." })
    .min(1, "Choose a category.")
    .max(50, "Choose a category from the list."),
  subject: z
    .string({ error: "Add a subject." })
    .min(1, "Add a subject.")
    .max(200, "Keep the subject to 200 characters or fewer."),
  body: z
    .string({ error: "Write your feedback." })
    .min(1, "Write your feedback.")
    .max(5000, "Keep your feedback to 5,000 characters or fewer."),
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
