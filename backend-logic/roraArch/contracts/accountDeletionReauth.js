/**
 * Fresh proof of account ownership for an account that has no password.
 *
 * ─── Why this exists ───────────────────────────────────────────────────────
 *
 * `requestDeletion` proves ownership with the account password. An account
 * created through Google or Discord has no password row, so that check could
 * only ever answer `password_login_unavailable` — an OAuth-only account could
 * not begin deletion at all. That is a real gap in the product and, separately,
 * something Apple requires an app to offer from inside the app.
 *
 * The fix is NOT to let an OAuth-only account delete without proof, and NOT to
 * make them invent a password first. It is to accept a second, equivalent proof
 * that the repository already trusts for account recovery: a one-time code sent
 * to the account's own verified address, through the same
 * `email_verification_codes` table, the same sender and the same keyed rate
 * limiter as password reset and the email second factor.
 *
 * ─── The shape of the proof ────────────────────────────────────────────────
 *
 * Identical in spirit to `twoFactor.js`: the challenge lives in the SESSION,
 * never in the request body. The deletion call reads the user id back out of
 * the session, so a caller cannot present a code alongside somebody else's
 * account id. The challenge also cannot outlive the session that started it.
 *
 * It is deliberately narrow:
 *   - It is only issued for an account with no usable password. An account that
 *     has a password keeps using it; adding an email path for those accounts
 *     would weaken a stronger check, not complete a missing one.
 *   - It authorises exactly one thing: starting the 30-day deletion hold. It is
 *     not a general step-up token and grants nothing else.
 *   - Consuming it does not skip any existing rule. Retention, cancellation,
 *     Verse-continuity and the ownership-transfer precondition are untouched.
 */

export const DELETION_REAUTH_PURPOSE = "account_deletion_reauth";

/** The emailed code's lifetime, matching the other account-security codes. */
export const DELETION_REAUTH_CODE_TTL_MS = 10 * 60 * 1000;
/** The session-side challenge is shorter: it is a step-up, not a login. */
export const DELETION_REAUTH_CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * True when the account cannot prove ownership with a password.
 *
 * A row with no password, an empty password or a non-string password all mean
 * the same thing to `bcrypt.compare`: there is nothing to compare against.
 */
export function requiresEmailReauth(userRow) {
  return !(typeof userRow?.password === "string" && userRow.password.length > 0);
}

/**
 * The pending challenge written into the session when the code goes out.
 */
export function buildDeletionChallenge({ userId, email, now = Date.now() }) {
  return {
    userId: Number(userId),
    email: String(email || "").trim().toLowerCase(),
    expiresAt: new Date(now + DELETION_REAUTH_CHALLENGE_TTL_MS).toISOString(),
  };
}

/**
 * Validate a challenge read back from the session against the caller.
 *
 * `sessionUserId` is the authenticated user on THIS request. A challenge that
 * belongs to another account is refused rather than ignored: it means the
 * session changed underneath the flow, and silently re-binding the proof to the
 * new account is precisely the confusion this guards against.
 *
 * @returns {{ valid: boolean, reason: string|null }}
 */
export function checkDeletionChallenge(pending, sessionUserId, { now = Date.now() } = {}) {
  if (!pending || typeof pending !== "object") {
    return { valid: false, reason: "no_challenge" };
  }
  const userId = Number(pending.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return { valid: false, reason: "no_challenge" };
  }
  if (Number(sessionUserId) !== userId) {
    return { valid: false, reason: "challenge_account_changed" };
  }
  if (!String(pending.email || "").trim()) {
    return { valid: false, reason: "no_challenge" };
  }
  const expiresAt = new Date(pending.expiresAt).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt < now) {
    return { valid: false, reason: "challenge_expired" };
  }
  return { valid: true, reason: null };
}
