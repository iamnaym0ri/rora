import { z } from "zod";

export const cockpitBackerBadgeSchema = z.object({
  subaccountId: z.coerce.number().int().positive(),
  showBackerBadge: z.boolean(),
});
