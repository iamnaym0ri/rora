import { z } from "zod";

// 2.2.18 item 1: verseType is optional here. Installed 2.2.17 apps send it only in the query string, and multer's
// body then holds no verseType, so every board edit (a new cover included) was refused as "Invalid request body".
// updateBoard still answers 400 "verseType is required" when neither the query nor the body carries it.
export const updateBoardSchema = z.object({
  verseType: z.string().min(1).max(50).optional(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  isPrivate: z.union([
    z.boolean(),
    z.enum(["true", "false"]),
  ]).optional(),
  clearCoverImage: z.enum(["true", "false"]).optional(),
});
