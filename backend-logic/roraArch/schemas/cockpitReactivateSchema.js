import { z } from "zod";

export const cockpitReactivateSchema = z.object({
  subaccountId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
});
