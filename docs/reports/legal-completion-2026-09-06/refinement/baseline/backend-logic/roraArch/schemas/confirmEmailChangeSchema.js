import { z } from "zod";

export const confirmEmailChangeSchema = z.object({
  email: z.string().email().max(254),
  code: z.string().length(6).regex(/^\d{6}$/),
});
