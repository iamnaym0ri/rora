/**
 * Account security — sessions and passwords.
 *
 * Two holes this closes, both found by the 2026-08-26 settings audit:
 *
 *   1. There was no way to see or end a session. The "Session" settings card
 *      was a single Log Out button that ended only the session you were using.
 *      Someone else signed into your account could not be removed.
 *
 *   2. There was NO password recovery anywhere in the product, and no way to
 *      change a password either. A user who forgot theirs was locked out
 *      permanently.
 *
 * They share one seam, which is why they live together: changing a password
 * must end every other session, or the change accomplishes nothing against the
 * person you changed it because of.
 *
 * Everything here reuses primitives that already existed — the generic
 * `verification_codes` table (its `purpose` column had exactly one value
 * before this), `emailSender`, `bcrypt`, and the keyed rate limiter.
 */
import bcrypt from "bcrypt";
import crypto from "crypto";

import * as sessionModel from "../models/sessionModel.js";
import { sessionRowKey } from "./protectedSessionStore.js";
import * as identityModel from "../models/identityModel.js";
import * as authModel from "../models/authOnboardingModel.js";
import { projectSessionRow } from "../contracts/sessionDevice.js";
import { validatePassword } from "../contracts/usernamePolicy.js";
import {
  TWO_FACTOR_ENROLL_PURPOSE,
  TWO_FACTOR_LOGIN_PURPOSE,
  TWO_FACTOR_CODE_TTL_MS,
  buildPendingChallenge,
  checkPendingChallenge,
} from "../contracts/twoFactor.js";
import {
  DELETION_REAUTH_PURPOSE,
  DELETION_REAUTH_CODE_TTL_MS,
  requiresEmailReauth,
  buildDeletionChallenge,
  checkDeletionChallenge,
} from "../contracts/accountDeletionReauth.js";
import * as settingsModel from "../models/settingsModel.js";
import { sendVerificationEmail } from "./emailSender.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { detachAllForUser, detachForSessionRefs, revokeSignedOutBindings } from "../../pushArch/pushInstallationModel.js";
import { endAccountOnDevice, revokeAccountLinks, revokeOtherDeviceLinks, securityChangedHere } from "./accountDevices.js";
import { VERIFICATION_CODE_TTL_MS, generateVerificationCode, verificationCodeDigest, verificationCodeMatches } from "../contracts/verificationCode.js";

export const PASSWORD_RESET_PURPOSE = "password_reset";

const BCRYPT_ROUNDS = 10;
const CODE_TTL_MS = VERIFICATION_CODE_TTL_MS;

function requireUserId(req, res) {
  const userId = Number(req.session?.user?.id ?? req.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return userId;
}

// ─── Sessions ────────────────────────────────────────────────────────

export async function listSessions(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  try {
    const rows = await sessionModel.listSessionsForUser(userId);
    return res.status(200).json({
      sessions: rows.map((row) => projectSessionRow(row, req.sessionID)),
      currentSessionId: req.sessionID,
    });
  } catch (error) {
    logger.error({ err: error, userId, context: "listSessions" }, "Failed to list sessions");
    return res.status(500).json({ message: "Failed to load your sessions." });
  }
}

/** The account-switch device a stored session was established on (2.2.19k S3), or null. Never throws. */
async function sessionDeviceOf(userId, sid) {
  try {
    const rows = await sessionModel.listSessionsForUser(userId);
    const row = (rows || []).find((candidate) => candidate.sid === sid || candidate.sid === sessionRowKey(sid));
    const deviceId = row?.sess?.accountDeviceId;
    return typeof deviceId === "string" && deviceId ? deviceId : null;
  } catch (error) {
    logger.warn({ code: error?.code || null, context: "revokeSession.device" }, "The ended session's device could not be read; its link is not ended here");
    return null;
  }
}

export async function revokeSession(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const sid = String(req.params?.sessionId || "").trim();
  if (!sid) return res.status(400).json({ message: "Session id is required." });

  // Ending the session you are using is Log Out, and it has its own route that
  // also clears the cookie. Doing it here would leave the browser holding a
  // cookie for a session that no longer exists.
  // The list shows the STORED key (a hash of the id for sealed rows), so the
  // client may name the current session by either representation.
  if (sid === req.sessionID || sid === sessionRowKey(req.sessionID)) {
    return res.status(400).json({
      message: "That is the session you are using. Use Log Out to end it.",
      code: "cannot_revoke_current",
    });
  }

  try {
    // 2.2.19k S3: the device that session was on (recorded in the session at
    // sign-in or switch), read before the row goes. Ending the session must
    // also end that device's link to this account, or the device could switch
    // straight back into it.
    const endedDevice = await sessionDeviceOf(userId, sid);
    // The phone that session registered stops being notified in the same
    // transaction as the delete; the detach below is the follow-up pass.
    const removed = await sessionModel.deleteSessionForUser(userId, sid, {
      revoke: (client) => revokeSignedOutBindings(client, { userId, sessionRefs: [sid, sessionRowKey(sid)], reason: "session_revoked" }),
    });
    if (!removed) {
      return res.status(404).json({ message: "That session no longer exists.", code: "session_not_found" });
    }
    // The phone that session registered, if any, stops being notified: its
    // push binding outlives the session, so it is detached here (revision
    // bump, which also revokes its display credential). The installation row
    // names its registering session; a browser session registered nothing and
    // detaches nothing (contract r5 §8).
    await detachForSessionRefs({ userId, sessionRefs: [sid, sessionRowKey(sid)], reason: "session_revoked" }).catch((error) => {
      logger.warn({ err: error, userId, context: "revokeSession.push" }, "Session revoked but its push device could not be detached");
    });
    if (endedDevice) await endAccountOnDevice({ deviceId: endedDevice, userId, reason: "session_revoked" });
    logger.info({ userId, context: "revokeSession" }, "Session revoked by owner");
    return res.status(200).json({ message: "Session ended.", revoked: 1 });
  } catch (error) {
    logger.error({ err: error, userId, context: "revokeSession" }, "Failed to revoke session");
    return res.status(500).json({ message: "Failed to end that session." });
  }
}

export async function revokeOtherSessions(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  try {
    const revoked = await sessionModel.deleteOtherSessionsForUser(userId, [req.sessionID], {
      revoke: (client) => revokeSignedOutBindings(client, { userId, all: true, reason: "sessions_revoked" }),
    });
    // Ending a session does not stop a phone being notified: the push binding
    // outlives it. Detach every device, so the one this owner is revoking
    // cannot keep showing their notifications. They re-register on next use.
    await detachAllForUser(userId, "sessions_revoked").catch((error) => {
      logger.warn({ err: error, userId, context: "revokeOtherSessions.push" }, "Sessions revoked but push devices could not be detached");
    });
    // 2.2.19k S3: "log out of all" also ends this account's links on every
    // other device, so none of them can switch back into it without signing in.
    await revokeOtherDeviceLinks(req, userId, "sessions_revoked");
    logger.info({ userId, revoked, context: "revokeOtherSessions" }, "Other sessions revoked by owner");
    return res.status(200).json({
      message: revoked === 1 ? "1 other session ended." : `${revoked} other sessions ended.`,
      revoked,
    });
  } catch (error) {
    logger.error({ err: error, userId, context: "revokeOtherSessions" }, "Failed to revoke sessions");
    return res.status(500).json({ message: "Failed to end your other sessions." });
  }
}

// ─── Password change (signed in) ─────────────────────────────────────

export async function changePassword(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current and new password are required.", code: "missing_fields" });
  }

  const policy = validatePassword(newPassword);
  if (!policy.valid) {
    return res.status(400).json({ message: policy.message, code: policy.code });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: "That is already your password.", code: "same_password" });
  }

  const { allowed } = await rateLimitKeyed({ key: `password_change:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const user = await identityModel.findUserByIdentifier(String(userId));
    if (!user) return res.status(404).json({ message: "Account not found." });

    // An OAuth-only account has no password to compare against. Telling the
    // person that is more useful than a generic "incorrect password".
    if (!user.password) {
      return res.status(400).json({
        message: "This account signs in with Google or Discord and has no password to change.",
        code: "password_login_unavailable",
      });
    }

    const match = await bcrypt.compare(currentPassword, user.password);
    if (!match) {
      return res.status(401).json({ message: "Current password is incorrect.", code: "invalid_credentials" });
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await identityModel.updatePassword(userId, passwordHash);

    // The whole point. A password change that leaves other sessions alive does
    // not remove whoever you changed it because of.
    const revoked = await sessionModel.deleteOtherSessionsForUser(userId, [req.sessionID], {
      revoke: (client) => revokeSignedOutBindings(client, { userId, all: true, reason: "password_changed" }),
    });
    // Same reasoning as revokeOtherSessions: a password change that leaves a
    // push binding alive leaves whoever you changed it because of still being
    // told what arrives.
    await detachAllForUser(userId, "password_changed").catch((error) => {
      logger.warn({ err: error, userId, context: "changePassword.push" }, "Password changed but push devices could not be detached");
    });
    // 2.2.19k S3: every device holding this account (this one too) asks for a
    // fresh sign-in before it can switch to it again.
    await securityChangedHere(req, userId, "password_changed");

    logger.info({ userId, revoked, context: "changePassword" }, "Password changed; other sessions revoked");
    return res.status(200).json({ message: "Password updated.", revokedSessions: revoked });
  } catch (error) {
    logger.error({ err: error, userId, context: "changePassword" }, "Failed to change password");
    return res.status(500).json({ message: "Failed to change your password." });
  }
}

// ─── Password reset (signed out) ─────────────────────────────────────

/**
 * Step 1 — request a code.
 *
 * Always answers the same way whether or not the address has an account.
 * Anything else turns this endpoint into an account-existence oracle. (The
 * login route DOES distinguish, which is a separate pre-existing decision; a
 * reset form is the more attractive target because it needs no password.)
 */
export async function requestPasswordReset(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const genericResponse = {
    message: "If that email has an account, a reset code is on its way.",
  };

  if (!email) {
    return res.status(400).json({ message: "Email is required.", code: "missing_fields" });
  }

  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const { allowed } = await rateLimitKeyed({
    key: `password_reset_request:${email}:${ip}`,
    windowSec: 900,
    limit: 5,
  });
  if (!allowed) {
    return res.status(429).json({ message: "Too many requests. Try again later.", code: "rate_limited" });
  }

  try {
    const user = await identityModel.findUser(email);

    // No account, or an OAuth-only account with no password to reset. Both
    // answer identically to the caller; only the log differs.
    if (!user || !user.password) {
      logger.info({ context: "requestPasswordReset", outcome: "no_eligible_account" }, "Password reset requested");
      return res.status(200).json(genericResponse);
    }

    const code = generateVerificationCode();
    await authModel.expireActiveVerificationCodes(email, PASSWORD_RESET_PURPOSE);
    await authModel.createVerificationCode({
      email,
      purpose: PASSWORD_RESET_PURPOSE,
      codeHash: verificationCodeDigest({ purpose: PASSWORD_RESET_PURPOSE, email, code }),
      expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    });

    await sendVerificationEmail({ to: email, code, purpose: PASSWORD_RESET_PURPOSE });
    logger.info({ userId: user.id, context: "requestPasswordReset" }, "Password reset code sent");
    return res.status(200).json(genericResponse);
  } catch (error) {
    logger.error({ err: error, context: "requestPasswordReset" }, "Failed to send password reset code");
    // Still generic — a 500 that only fires for real accounts is the same
    // oracle by another route.
    return res.status(200).json(genericResponse);
  }
}

/**
 * Step 2 — submit the code and the new password.
 */
export async function confirmPasswordReset(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  const newPassword = String(req.body?.newPassword || "");

  if (!email || !code || code.length !== 6 || !newPassword) {
    return res.status(400).json({ message: "Email, 6-digit code and new password are required.", code: "missing_fields" });
  }

  const policy = validatePassword(newPassword);
  if (!policy.valid) {
    return res.status(400).json({ message: policy.message, code: policy.code });
  }

  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const { allowed } = await rateLimitKeyed({
    key: `password_reset_confirm:${email}:${ip}`,
    windowSec: 900,
    limit: 10,
  });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const activeCode = await authModel.getActiveVerificationCode(email, PASSWORD_RESET_PURPOSE);
    if (!activeCode) {
      return res.status(400).json({ message: "No active reset code. Request a new one.", code: "code_expired" });
    }
    if (new Date(activeCode.expires_at) < new Date()) {
      return res.status(400).json({ message: "Reset code expired. Request a new one.", code: "code_expired" });
    }

    const updated = await authModel.incrementAndGetVerification(activeCode.id);
    if (updated.attempts > (updated.max_attempts || 8)) {
      return res.status(429).json({ message: "Too many failed attempts. Request a new code.", code: "rate_limited" });
    }

    if (!verificationCodeMatches({ purpose: PASSWORD_RESET_PURPOSE, email, code, digest: activeCode.code_hash }).ok) {
      return res.status(400).json({ message: "Invalid reset code.", code: "invalid_code" });
    }

    const user = await identityModel.findUser(email);
    if (!user || !user.password) {
      // The code was valid but the account changed underneath it.
      return res.status(400).json({ message: "This account cannot reset a password.", code: "password_login_unavailable" });
    }

    await authModel.consumeVerificationCode(activeCode.id);

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await identityModel.updatePassword(user.id, passwordHash);

    // A reset is always a recovery action — end EVERY session, including any
    // the person doing the reset may still hold. They sign in fresh.
    const revoked = await sessionModel.deleteOtherSessionsForUser(user.id, [], {
      revoke: (client) => revokeSignedOutBindings(client, { userId: user.id, all: true, reason: "password_reset" }),
    });
    await detachAllForUser(user.id, "password_reset").catch((error) => {
      logger.warn({ err: error, userId: user.id, context: "confirmPasswordReset.push" }, "Password reset but push devices could not be detached");
    });
    // 2.2.19k S3: a reset is a recovery: no device may switch into the account
    // until it is signed in again.
    await revokeAccountLinks(user.id, "password_reset");

    logger.info({ userId: user.id, revoked, context: "confirmPasswordReset" }, "Password reset; all sessions revoked");
    return res.status(200).json({ message: "Password reset. Sign in with your new password." });
  } catch (error) {
    logger.error({ err: error, context: "confirmPasswordReset" }, "Failed to reset password");
    return res.status(500).json({ message: "Failed to reset your password." });
  }
}


// ─── Two-factor authentication ───────────────────────────────────────

/**
 * Shared code check. Consumes on success so a code is single-use.
 *
 * @returns {Promise<{ ok: boolean, status: number, body: object }>}
 */
async function consumeCodeOrFail(email, purpose, code) {
  const active = await authModel.getActiveVerificationCode(email, purpose);
  if (!active) {
    return { ok: false, status: 400, body: { message: "No active code. Request a new one.", code: "code_expired" } };
  }
  if (new Date(active.expires_at) < new Date()) {
    return { ok: false, status: 400, body: { message: "Code expired. Request a new one.", code: "code_expired" } };
  }

  const updated = await authModel.incrementAndGetVerification(active.id);
  if (updated.attempts > (updated.max_attempts || 8)) {
    return { ok: false, status: 429, body: { message: "Too many failed attempts. Request a new code.", code: "rate_limited" } };
  }
  if (!verificationCodeMatches({ purpose, email, code, digest: active.code_hash }).ok) {
    return { ok: false, status: 400, body: { message: "Invalid code.", code: "invalid_code" } };
  }

  await authModel.consumeVerificationCode(active.id);
  return { ok: true, status: 200, body: null };
}

async function issueCode(email, purpose, ttlMs = TWO_FACTOR_CODE_TTL_MS) {
  const code = generateVerificationCode();
  await authModel.expireActiveVerificationCodes(email, purpose);
  await authModel.createVerificationCode({
    email,
    purpose,
    codeHash: verificationCodeDigest({ purpose, email, code }),
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  });
  await sendVerificationEmail({ to: email, code, purpose });
}

/** Write the flag. It is serviceOwned, so this is the ONLY way it changes. */
async function setTwoFactorFlag(userId, enabled) {
  await settingsModel.updateSettingsDocument(userId, (settings) => ({
    ...settings,
    account: { ...(settings.account || {}), twoFactorEnabled: enabled === true },
  }));
}

/**
 * Step 1 of enrolment — prove the address actually reaches them.
 *
 * Turning on a second factor you cannot receive is a self-lockout, so the code
 * goes out BEFORE the flag flips, not after.
 */
export async function startTwoFactorEnrollment(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const email = String(req.session?.user?.email || req.user?.email || "").trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ message: "Your account has no email address.", code: "no_email" });
  }

  const { allowed } = await rateLimitKeyed({ key: `2fa_enroll:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many requests. Try again later.", code: "rate_limited" });
  }

  try {
    await issueCode(email, TWO_FACTOR_ENROLL_PURPOSE);
    return res.status(200).json({ message: "Verification code sent to your email." });
  } catch (error) {
    logger.error({ err: error, userId, context: "startTwoFactorEnrollment" }, "Failed to send 2FA enrolment code");
    return res.status(500).json({ message: "Could not send a verification code." });
  }
}

/** Step 2 of enrolment — the code proves delivery, so the flag can flip. */
export async function confirmTwoFactorEnrollment(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const code = String(req.body?.code || "").trim();
  const email = String(req.session?.user?.email || req.user?.email || "").trim().toLowerCase();
  if (!code || code.length !== 6 || !email) {
    return res.status(400).json({ message: "A 6-digit code is required.", code: "missing_fields" });
  }

  const { allowed } = await rateLimitKeyed({ key: `2fa_confirm:${userId}`, windowSec: 900, limit: 10 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const result = await consumeCodeOrFail(email, TWO_FACTOR_ENROLL_PURPOSE, code);
    if (!result.ok) return res.status(result.status).json(result.body);

    await setTwoFactorFlag(userId, true);
    // 2.2.19k S3: a link made without the second factor no longer switches
    // into the account, on any device (this one too): a fresh sign-in first.
    await securityChangedHere(req, userId, "two_factor_changed");
    logger.info({ userId, context: "twoFactor" }, "Two-factor enabled");
    return res.status(200).json({ message: "Two-factor authentication is on.", twoFactorEnabled: true });
  } catch (error) {
    logger.error({ err: error, userId, context: "confirmTwoFactorEnrollment" }, "Failed to enable 2FA");
    return res.status(500).json({ message: "Could not turn on two-factor authentication." });
  }
}

/**
 * Turning it OFF requires the password.
 *
 * Without that, someone sitting at an unlocked, already-signed-in browser could
 * remove the factor that was meant to stop exactly that.
 */
export async function disableTwoFactor(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const password = String(req.body?.password || "");
  if (!password) {
    return res.status(400).json({ message: "Your password is required.", code: "missing_fields" });
  }

  const { allowed } = await rateLimitKeyed({ key: `2fa_disable:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const user = await identityModel.findUserByIdentifier(String(userId));
    if (!user?.password) {
      return res.status(400).json({ message: "This account has no password.", code: "password_login_unavailable" });
    }
    if (!(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Password is incorrect.", code: "invalid_credentials" });
    }

    await setTwoFactorFlag(userId, false);
    // 2.2.19k S3: the stamp covers the two-factor state either way: every
    // device holding this account (this one too) signs in to it again first.
    await securityChangedHere(req, userId, "two_factor_changed");
    logger.info({ userId, context: "twoFactor" }, "Two-factor disabled");
    return res.status(200).json({ message: "Two-factor authentication is off.", twoFactorEnabled: false });
  } catch (error) {
    logger.error({ err: error, userId, context: "disableTwoFactor" }, "Failed to disable 2FA");
    return res.status(500).json({ message: "Could not turn off two-factor authentication." });
  }
}

/**
 * Called by `login` once the password is correct and 2FA is on.
 *
 * Stores the pending challenge in the session and emails the code. NO session
 * user is set — the caller is not signed in until `verifyTwoFactorLogin`.
 */
export async function beginTwoFactorChallenge(req, { userId, email }) {
  // A sealed address that did not resolve must stop the sign-in here: a code
  // "sent" to an empty address is a lockout that reports success.
  if (!String(email || "").trim()) {
    throw Object.assign(new Error("The account has no reachable address for a sign-in code."), { code: "two_factor_address_unavailable" });
  }
  req.session.pendingTwoFactor = buildPendingChallenge({ userId, email });
  await issueCode(String(email).trim().toLowerCase(), TWO_FACTOR_LOGIN_PURPOSE);
}

/**
 * Step 2 of login. The user id comes from the SESSION, never from the client.
 */
export async function verifyTwoFactorLogin(req, res) {
  const code = String(req.body?.code || "").trim();
  if (!code || code.length !== 6) {
    return res.status(400).json({ message: "A 6-digit code is required.", code: "missing_fields" });
  }

  const pending = req.session?.pendingTwoFactor;
  const challenge = checkPendingChallenge(pending);
  if (!challenge.valid) {
    return res.status(401).json({
      message: challenge.reason === "challenge_expired"
        ? "That sign-in attempt expired. Log in again."
        : "No sign-in attempt is in progress. Log in again.",
      code: challenge.reason,
    });
  }

  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const { allowed } = await rateLimitKeyed({ key: `2fa_login:${pending.userId}:${ip}`, windowSec: 900, limit: 10 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later.", code: "rate_limited" });
  }

  try {
    const result = await consumeCodeOrFail(pending.email, TWO_FACTOR_LOGIN_PURPOSE, code);
    if (!result.ok) return res.status(result.status).json(result.body);

    // Hand back to identity to build and establish the real session. Keeping
    // session construction in ONE place stops this path drifting from `login`.
    // PS-AGE-LEGAL-901: decided again at the second step (the visitor may
    // differ). A 16-17 account with no known state declares it before any
    // session exists (POST /rora/main/auth/region).
    const { beginRegionConfirmation, signInRegionDecision } = await import("./regionGateService.js");
    const regionDecision = await signInRegionDecision(req, pending.userId);
    if (regionDecision.outcome === "refused" || regionDecision.outcome === "unavailable") return res.status(regionDecision.status).json(regionDecision.body);
    if (regionDecision.outcome === "region_required") {
      await beginRegionConfirmation(req, pending.userId, "two_factor");
      return res.status(428).json(regionDecision.body);
    }
    const { establishSessionForUserId } = await import("./identityService.js");
    const sessionUser = await establishSessionForUserId(req, pending.userId);
    if (!sessionUser) {
      return res.status(404).json({ message: "Account not found.", code: "account_not_found" });
    }

    logger.info({ userId: pending.userId, context: "twoFactor" }, "Two-factor login completed");
    return res.status(200).json({
      message: "Login Successful", user: sessionUser, successful: true,
      ...(req.oauthLinkedProvider ? { linkedProvider: req.oauthLinkedProvider } : {}),
      ...(req.accountDeviceLink ? { deviceLink: req.accountDeviceLink } : {}), // 2.2.19n S3
    });
  } catch (error) {
    if (error?.oauthLinkError) return res.status(error.status).json({ message: error.message, code: error.code });
    logger.error({ err: error, context: "verifyTwoFactorLogin" }, "Two-factor login failed");
    return res.status(500).json({ message: "Could not complete sign-in." });
  }
}


// ─── Deletion re-authentication (accounts with no password) ──────────

/**
 * Step 1 — send a one-time code so an OAuth-only account can prove ownership.
 *
 * Refused for an account that HAS a password: that account already has a
 * stronger proof, and offering a weaker second route would be a downgrade
 * rather than a missing capability. See `contracts/accountDeletionReauth.js`.
 */
export async function startDeletionReauth(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const email = String(req.session?.user?.email || req.user?.email || "").trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ message: "Your account has no email address.", code: "no_email" });
  }

  const { allowed } = await rateLimitKeyed({ key: `account_delete_reauth:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many requests. Try again later.", code: "rate_limited" });
  }

  try {
    const user = await identityModel.findUserByIdentifier(String(userId));
    if (!user) {
      return res.status(401).json({ message: "Please sign in again.", code: "session_user_missing" });
    }
    if (!requiresEmailReauth(user)) {
      return res.status(400).json({
        message: "Confirm your password to continue.",
        code: "password_required",
      });
    }

    // The code goes out BEFORE the challenge is recorded for the same reason
    // 2FA enrolment does it in that order: a challenge whose code never
    // arrived is a dead end that reports success.
    await issueCode(email, DELETION_REAUTH_PURPOSE, DELETION_REAUTH_CODE_TTL_MS);
    req.session.pendingDeletionReauth = buildDeletionChallenge({ userId, email });
    await new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));

    logger.info({ userId, context: "accountDeletion" }, "Deletion re-authentication code sent");
    return res.status(200).json({ message: "We sent a confirmation code to your email." });
  } catch (error) {
    logger.error({ err: error, userId, context: "startDeletionReauth" }, "Failed to send deletion code");
    return res.status(500).json({ message: "Could not send a confirmation code." });
  }
}

/**
 * Step 2 — check the submitted code against the session's own challenge.
 *
 * Returns the same `{ ok, status, body }` shape the other code checks use so
 * the deletion handler can answer without knowing how the proof was made. The
 * user id comes from the session; the body only ever supplies the code.
 */
export async function verifyDeletionReauth(req, code) {
  const sessionUserId = Number(req.session?.user?.id || req.user?.id || 0);
  const pending = req.session?.pendingDeletionReauth;
  const challenge = checkDeletionChallenge(pending, sessionUserId);

  if (!challenge.valid) {
    return {
      ok: false,
      status: 400,
      body: {
        message: challenge.reason === "challenge_expired"
          ? "That confirmation expired. Request a new code."
          : "Request a confirmation code before deleting your account.",
        code: challenge.reason,
      },
    };
  }

  const submitted = String(code || "").trim();
  if (submitted.length !== 6) {
    return { ok: false, status: 400, body: { message: "A 6-digit code is required.", code: "missing_fields" } };
  }

  const result = await consumeCodeOrFail(pending.email, DELETION_REAUTH_PURPOSE, submitted);
  if (!result.ok) return result;

  // Single use. The challenge is retired with the code it authorised, so a
  // second deletion attempt has to start over.
  delete req.session.pendingDeletionReauth;
  await new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));
  return { ok: true, status: 200, body: null };
}
