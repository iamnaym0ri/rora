/**
 * Two-factor authentication — email second factor.
 *
 * Email, not TOTP, on purpose. Every primitive it needs already exists and is
 * already trusted for account recovery: the generic `email_verification_codes`
 * table, `emailSender`, and the keyed rate limiter. TOTP would add a
 * dependency, a secret store, and a recovery-code system of its own — a
 * separate piece of work, and one that is only worth more than this if the
 * threat model includes a compromised mailbox. If a mailbox is compromised,
 * password reset is already game over, so email 2FA and email reset fail
 * together rather than giving a false sense of independence.
 *
 * ─── The pending challenge ─────────────────────────────────────────────────
 *
 * A correct password no longer establishes a session. It stores a pending
 * challenge in the SESSION (`req.session.pendingTwoFactor`) and emails a code.
 * The verify step reads that pending state back from the cookie.
 *
 * Holding it server-side in the session matters: the verify endpoint must not
 * take a user id from the client, or anyone could skip straight to it with a
 * guessed code and someone else's email. It also means the challenge cannot
 * outlive the browser that started it.
 */

export const TWO_FACTOR_ENROLL_PURPOSE = "two_factor_enroll";
export const TWO_FACTOR_LOGIN_PURPOSE = "two_factor_login";

/** Codes are short-lived; a login challenge shorter still than an enrolment. */
export const TWO_FACTOR_CODE_TTL_MS = 10 * 60 * 1000;
export const TWO_FACTOR_CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * Is 2FA on for this settings document?
 *
 * Defaults to OFF for an unreadable or absent document. That is the opposite
 * of the fail-closed posture used elsewhere, and it is deliberate: failing
 * "closed" here would demand a second factor the account may never have
 * enrolled, locking out a user over a transient read error. The password check
 * has already passed by this point, so the account is not unprotected.
 */
export function isTwoFactorEnabled(settings) {
  return settings?.account?.twoFactorEnabled === true;
}

/**
 * The pending challenge written into the session after a correct password.
 */
export function buildPendingChallenge({ userId, email, now = Date.now() }) {
  return {
    userId: Number(userId),
    email: String(email || "").trim().toLowerCase(),
    expiresAt: new Date(now + TWO_FACTOR_CHALLENGE_TTL_MS).toISOString(),
  };
}

/**
 * Validate a pending challenge read back from the session.
 *
 * @returns {{ valid: boolean, reason: string|null }}
 */
export function checkPendingChallenge(pending, { now = Date.now() } = {}) {
  if (!pending || typeof pending !== "object") {
    return { valid: false, reason: "no_challenge" };
  }
  const userId = Number(pending.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return { valid: false, reason: "no_challenge" };
  }
  const expiresAt = new Date(pending.expiresAt).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt < now) {
    return { valid: false, reason: "challenge_expired" };
  }
  return { valid: true, reason: null };
}
