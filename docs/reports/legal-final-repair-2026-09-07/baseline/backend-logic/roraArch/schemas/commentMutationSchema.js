import { z } from "zod";

export const commentEditSchema = z.object({
  text: z.string().trim().min(1).max(2000),
}).strict();

export const commentDeleteSchema = z.object({}).strict();
