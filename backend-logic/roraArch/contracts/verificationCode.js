// EMAIL VERIFICATION CODES — one definition for the four flows that use them
// (signup, password reset, email change, two-factor).
//
// A six-digit code has 900,000 possible values. An unkeyed hash of it is a
// lookup table waiting to happen: a reader of `email_verification_codes` could
// recover every live code offline in seconds. The digest stored now is a
// KEYED verifier (see shared/protectedData.js): HMAC under the verifier key
// family, bound to the purpose and the address the code was sent to, so the
// same code issued to two people is two different digests and none of them
// can be searched without the key. Expiry, attempt limits and single use are
// still what makes a live code safe to hold for ten minutes — this closes the
// offline path, not the online one.
//
// Legacy rows (an unkeyed hex SHA-256) are still recognised so a code issued
// seconds before a deployment keeps working through the ten-minute window.
// They are never written again; `verificationCodeMatches` says which kind it saw.

import { randomInt } from "node:crypto";
import { createHash } from "node:crypto";
import { constantTimeEqual, verifierDigest, verifierMatches } from "../../shared/protectedData.js";

export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const VERIFICATION_CODE_PURPOSES = Object.freeze(["signup", "password_reset", "email_change", "two_factor_enroll", "two_factor_login"]);
const VERIFIER_PURPOSE = "email_code";
const LEGACY_HEX = /^[0-9a-f]{64}$/;

export function generateVerificationCode() {
  return String(randomInt(100000, 999999));
}

function contextFor(purpose, email) {
  const address = String(email ?? "").normalize("NFKC").trim().toLowerCase();
  const kind = String(purpose ?? "").trim();
  if (!address || !kind) throw Object.assign(new Error("A verification code needs a purpose and an address."), { code: "verification_context_invalid" });
  return `${kind}:${address}`;
}

/** The digest to store for a freshly issued code. */
export function verificationCodeDigest({ purpose, email, code }) {
  return verifierDigest({ purpose: VERIFIER_PURPOSE, context: contextFor(purpose, email), secret: String(code ?? "").trim() });
}

/**
 * Constant-time check of a presented code against the stored digest.
 * Returns `{ ok, legacy }` — `legacy` marks an unkeyed pre-migration row.
 */
export function verificationCodeMatches({ purpose, email, code, digest }) {
  const presented = String(code ?? "").trim();
  const stored = String(digest ?? "");
  if (!/^\d{6}$/.test(presented) || !stored) return { ok: false, legacy: false };
  if (LEGACY_HEX.test(stored)) {
    const legacyDigest = createHash("sha256").update(presented).digest("hex");
    return { ok: constantTimeEqual(legacyDigest, stored), legacy: true };
  }
  return { ok: verifierMatches({ purpose: VERIFIER_PURPOSE, context: contextFor(purpose, email), secret: presented, digest: stored }), legacy: false };
}
