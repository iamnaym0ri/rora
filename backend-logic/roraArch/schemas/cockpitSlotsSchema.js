import { z } from "zod";

export const cockpitSlotsSchema = z.object({
  slotMap: z.array(
    z.object({
      subaccountId: z.union([
        z.number().int().positive(),
        z.string().min(1).max(40),
      ]),
      slot: z.number().int().min(0).max(20),
    })
  ).min(1).max(20),
});
