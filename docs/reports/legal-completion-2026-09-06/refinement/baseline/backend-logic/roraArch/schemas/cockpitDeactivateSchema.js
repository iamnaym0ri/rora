import { z } from "zod";

export const cockpitDeactivateSchema = z.object({
  subaccountId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
  duration: z.string().max(100).optional(),
  reason: z.string().max(500).optional(),
});
