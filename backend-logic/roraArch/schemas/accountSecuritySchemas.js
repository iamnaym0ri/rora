import { z } from "zod";

// Passwords are length-checked here only to reject obvious junk before it
// reaches bcrypt. The real policy lives in `contracts/usernamePolicy.js` and is
// enforced in the service, so there is one place to change it.
const password = z.string().min(1).max(200);
const sixDigitCode = z.string().trim().length(6).regex(/^\d{6}$/, "Code must be 6 digits");
const email = z.string().trim().toLowerCase().email().max(320);
const lifecycleReason = z.enum([
  "taking_a_break",
  "not_useful",
  "privacy",
  "too_many_notifications",
  "community_issues",
  "technical_problems",
  "other",
]);

export const changePasswordSchema = z.object({
  currentPassword: password,
  newPassword: password,
});

export const requestPasswordResetSchema = z.object({
  email,
});

export const confirmPasswordResetSchema = z.object({
  email,
  code: sixDigitCode,
  newPassword: password,
});

export const twoFactorCodeSchema = z.object({
  code: sixDigitCode,
});

export const disableTwoFactorSchema = z.object({
  password,
});

// Exactly one proof of ownership, and which one is valid is decided against
// the account row in the service, never here: an account with a password must
// still present that password. This schema only refuses a request that carries
// no proof at all.
export const requestDeletionSchema = z.object({
  password: password.optional(),
  reauthCode: sixDigitCode.optional(),
  reason: lifecycleReason,
  additionalInfo: z.string().trim().max(2000).optional().default(""),
  force: z.boolean().optional().default(false),
}).refine(
  (value) => Boolean(value.password) || Boolean(value.reauthCode),
  { message: "Your password is required.", path: ["password"] },
);

export const requestDeactivationSchema = z.object({
  password,
  reason: lifecycleReason,
  additionalInfo: z.string().trim().max(2000).optional().default(""),
  durationDays: z.number().int().min(1).max(90).optional().default(7),
  force: z.boolean().optional().default(false),
});

export const transferVerseSchema = z.object({
  heirUserId: z.number().int().positive(),
}).strict();

export const transferVersesSchema = z.object({
  heirUserId: z.number().int().positive(),
  verseIds: z.array(z.number().int().positive()).min(1).max(100)
    .refine((ids) => new Set(ids).size === ids.length, "Verse ids must be unique."),
}).strict();
