import { z } from "zod";
import { birthDateSchema } from "./birthdaySchema.js";

export const signupCompleteProfileSchema = z.object({
  signupToken: z.string().trim().min(1, "signupToken is required"),
  username: z.string().trim().min(1, "username is required").max(64),
  name: z.string().trim().max(120).optional(),
  birthDate: birthDateSchema,
  backerKey: z.string().trim().max(256).optional(),
  acceptedTerms: z.literal(true),
  acceptedPrivacy: z.literal(true),
});
