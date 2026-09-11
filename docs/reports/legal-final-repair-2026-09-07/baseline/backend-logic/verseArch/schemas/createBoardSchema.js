import { z } from "zod";

export const createBoardSchema = z.object({
  verseType: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional().default(""),
  isPrivate: z.union([
    z.boolean(),
    z.enum(["true", "false"]),
  ]).optional(),
});
