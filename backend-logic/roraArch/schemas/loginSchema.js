import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string()
    .min(1, "Username or email is required")
    .max(254, "Identifier too long"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password too long"),
  oauthLinkToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  // PS-AGE-LEGAL-901: an optional self-declared US state (two letters), used
  // only when Cloudflare's region header is absent; the header wins.
  region: z.string().trim().regex(/^[A-Za-z]{2}$/).optional(),
});
