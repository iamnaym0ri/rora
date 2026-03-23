import { z } from "zod";

export const requestEmailChangeSchema = z.object({
  email: z.string().email().max(254),
});
