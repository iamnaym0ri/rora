import { z } from "zod";

export const createDmThreadSchema = z.object({
  verseType: z.string().min(1).max(50),
  participantSubAccIds: z.array(
    z.union([z.number().int().positive(), z.string().min(1).max(40)])
  ).optional(),
  title: z.string().max(200).optional().nullable(),
  isGroup: z.boolean().optional(),
});
