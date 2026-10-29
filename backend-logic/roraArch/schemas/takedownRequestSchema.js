import { z } from "zod";

// PS-SAFE-API-012: the public TAKE IT DOWN notice. Field names and bounds are
// the client contract (phase3-round2.md §3); the table enforces the same bounds.
export const TAKEDOWN_GOOD_FAITH_STATEMENT_VERSION = "takedown-good-faith-2026-10-29.1";
export const TAKEDOWN_LIMITS = Object.freeze({ locations: 20, locationChars: 2048, description: 4000, signature: 200, email: 320, phone: 40 });

const trimmed = (min, max) => z.string().trim().min(min).max(max);

export const takedownRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  requesterRole: z.enum(["depicted_person", "authorized_representative"]),
  signatureName: trimmed(2, TAKEDOWN_LIMITS.signature),
  contactEmail: z.string().trim().email().max(TAKEDOWN_LIMITS.email),
  contactPhone: trimmed(3, TAKEDOWN_LIMITS.phone).optional().nullable(),
  contentLocations: z.array(trimmed(1, TAKEDOWN_LIMITS.locationChars)).min(1).max(TAKEDOWN_LIMITS.locations),
  description: trimmed(1, TAKEDOWN_LIMITS.description),
  goodFaithStatementVersion: z.literal(TAKEDOWN_GOOD_FAITH_STATEMENT_VERSION),
  goodFaithConfirmed: z.literal(true),
  // Honeypot: a person never sees or fills it. Anything here is refused.
  website: z.string().max(0).optional(),
}).strict();

export const takedownLookupSchema = z.object({ clientRequestId: z.string().uuid() }).strict();
