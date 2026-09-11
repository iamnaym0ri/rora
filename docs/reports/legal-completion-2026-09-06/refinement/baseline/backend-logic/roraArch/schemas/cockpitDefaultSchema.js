import { z } from "zod";

export const cockpitDefaultSchema = z.object({
  subaccountId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]),
});
