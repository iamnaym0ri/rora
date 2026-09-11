import { z } from "zod";

export const signupVerifyEmailSchema = z.object({
  signupToken: z.string().trim().min(1, "signupToken is required"),
  code: z.string().trim().regex(/^\d{6}$/, "Verification code must be six digits"),
});
