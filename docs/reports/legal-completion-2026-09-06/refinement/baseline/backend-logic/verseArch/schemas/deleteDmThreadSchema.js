import { z } from "zod";

export const deleteDmThreadSchema = z.object({
  verseType: z.string().min(1).max(50),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(80),
  ]),
});
