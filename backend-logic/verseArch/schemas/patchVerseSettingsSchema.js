import { z } from "zod";

export const patchVerseSettingsSchema = z.object({
  verseType: z.string().min(1).max(50),
  verseId: z.union([z.number(), z.string()]).optional(),
  patch: z.record(z.string(), z.unknown()),
});
