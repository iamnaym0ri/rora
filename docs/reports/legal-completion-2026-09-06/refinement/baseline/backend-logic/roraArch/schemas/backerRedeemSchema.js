import { z } from "zod";

export const backerRedeemSchema = z.object({
  backerCode: z.string().trim().min(1, "Backer code is required").max(256, "Backer code must be at most 256 characters"),
});
