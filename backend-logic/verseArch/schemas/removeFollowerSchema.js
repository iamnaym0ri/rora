import { z } from "zod";

// Release 2.2.18 (owner item 19): POST /verses/users/followers/remove. The viewer removes one of their own followers.
export const removeFollowerSchema = z.object({
  verseType: z.string().min(1).max(50),
  verseId: z.union([z.number().int().positive(), z.string().min(1).max(40)]).nullish(),
  targetSubAccId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
});
