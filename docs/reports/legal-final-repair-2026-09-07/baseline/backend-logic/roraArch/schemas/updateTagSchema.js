import { z } from "zod";

export const updateTagSchema = z.object({
  id: z.union([z.string().min(1), z.number().int().positive()]),
  state: z.string().min(1),
  idString: z.any().optional(),
});
