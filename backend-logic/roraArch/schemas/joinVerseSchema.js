import { z } from "zod";

export const joinVerseSchema = z.object({
  verseType: z.string().min(1).max(50),
});
