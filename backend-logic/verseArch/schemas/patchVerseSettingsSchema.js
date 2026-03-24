import { z } from "zod";

export const patchVerseSettingsSchema = z.object({
  verseType: z.string().min(1).max(50),
  patch: z.record(z.string(), z.unknown()),
});
