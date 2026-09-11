import { z } from "zod";

export const removeSchema = z.object({
  friendUsername: z.string().min(1),
  id: z.union([z.string().min(1), z.number().int().positive()]),
});
