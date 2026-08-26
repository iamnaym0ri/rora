import { z } from "zod";

// Passwords are length-checked here only to reject obvious junk before it
// reaches bcrypt. The real policy lives in `contracts/usernamePolicy.js` and is
// enforced in the service, so there is one place to change it.
const password = z.string().min(1).max(200);
const sixDigitCode = z.string().trim().length(6).regex(/^\d{6}$/, "Code must be 6 digits");
const email = z.string().trim().toLowerCase().email().max(320);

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

export const requestDeletionSchema = z.object({
  password,
});

export const transferVerseSchema = z.object({
  heirUserId: z.number().int().positive(),
});
