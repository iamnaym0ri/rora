import { z } from "zod";
import { birthDateSchema } from "./birthdaySchema.js";
import { storeAgeSignalSchema } from "../contracts/storeAgeSignal.js";

export const signupCompleteProfileSchema = z.object({
  signupToken: z.string().trim().min(1, "signupToken is required"),
  username: z.string().trim().min(1, "username is required").max(64),
  name: z.string().trim().max(120).optional(),
  birthDate: birthDateSchema,
  backerKey: z.string().trim().max(256).optional(),
  shownLegal: z.object({
    idempotencyKey: z.string().uuid(),
    terms: z.object({ id: z.string().max(160), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
    privacy: z.object({ id: z.string().max(160), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  }),
  acceptedTerms: z.literal(true),
  acceptedPrivacy: z.literal(true),
  // PS-AGE-API-031: the store age signal, when the device has one.
  ageSignal: storeAgeSignalSchema.optional(),
  // PS-AGE-LEGAL-901: the self-declared US state (two letters), sent only
  // after a 428 region_required; Cloudflare's region header wins when present.
  region: z.string().trim().regex(/^[A-Za-z]{2}$/, "region must be a two-letter US state code").transform((v) => v.toUpperCase()).optional(),
});
