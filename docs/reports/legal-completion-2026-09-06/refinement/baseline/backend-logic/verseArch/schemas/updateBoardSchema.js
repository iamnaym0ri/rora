import { z } from "zod";

export const updateBoardSchema = z.object({
  verseType: z.string().min(1).max(50),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  isPrivate: z.union([
    z.boolean(),
    z.enum(["true", "false"]),
  ]).optional(),
  clearCoverImage: z.enum(["true", "false"]).optional(),
});
