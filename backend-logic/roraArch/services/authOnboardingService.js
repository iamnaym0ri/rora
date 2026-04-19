/**
 * Auth Onboarding Service — Handles all new auth flows:
 *   - Email/password 3-step signup (start → verify → complete)
 *   - OAuth callback processing (Google/Discord)
 *   - OAuth profile completion (username setup)
 *   - Account linking for logged-in users
 *
 * Reuses: usernamePolicy, sessionUser, newAccountDefaults
 * Preserves: req.session.user as canonical auth contract
 */

import bcrypt from "bcrypt";
import crypto from "crypto";
import * as authModel from "../models/authOnboardingModel.js";
import * as identityModel from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import { buildSessionUser } from "../contracts/sessionUser.js";
import { reserveBackerClaim, finalizeReservation, releaseReservation } from "../contracts/backerClaimCode.js";
import {
  isWaitlistOnly,
  parseSignupUsernameInput,
  validateReservationClaim,
  markReservationClaimed,
  isUsernameActivelyReserved,
  RESERVATION_ERROR,
} from "../contracts/usernameReservation.js";
import { validateUsername, validateEmail, validatePassword } from "../contracts/usernamePolicy.js";
import { buildNewAccountSettings, getProfileEnsureFields } from "../contracts/newAccountDefaults.js";
import { appendQueryParams, resolveFrontendRedirectTarget } from "../contracts/oauthRedirects.js";
import { ensureStarterVerseMemberships } from "./starterVerseService.js";
import { persistLegalAcceptanceForUser } from "./legalConsentService.js";
import { sendVerificationEmail } from "./emailSender.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";

const CONNECTABLE_PROVIDERS = ["google", "discord"];

// ─── Helpers ─────────────────────────────────────────────────────────

function generateCode() {
  // 6-digit numeric code
  return String(crypto.randomInt(100000, 999999));
}

function hashCode(code) {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function normalizeOAuthIntent(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "login" || clean === "signup") return clean;
  return "";
}

function normalizeFlag(value, fallback = false) {
  const clean = String(value ?? "").trim().toLowerCase();
  if (!clean) return fallback;
  if (["1", "true", "yes", "on"].includes(clean)) return true;
  if (["0", "false", "no", "off"].includes(clean)) return false;
  return fallback;
}

function getClientIp(req) {
  return String(req?.ip || req?.headers?.["x-forwarded-for"] || "unknown")
    .split(",")[0]
    .trim() || "unknown";
}

function normalizeNextPath(value) {
  // Only allow same-origin frontend paths. The path is later resolved
  // through resolveFrontendRedirectTarget, which validates absolute URLs
  // against the configured frontend origin and rejects everything else.
  // Here we accept absolute and relative inputs and reject obvious junk.
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (raw.length > 512) return "";
  if (/^\s*javascript:/i.test(raw)) return "";
  if (/^\s*data:/i.test(raw)) return "";
  return raw;
}

function consumeOAuthIntent(req, provider) {
  const queryIntent = normalizeOAuthIntent(req?.query?.intent);
  const queryTrace = String(req?.query?.trace || "").trim();
  const queryDebug = normalizeFlag(req?.query?.oauth_debug, false);
  const queryNext = normalizeNextPath(req?.query?.next);
  if (queryIntent) {
    return {
      intent: queryIntent,
      trace: queryTrace,
      debugRequested: queryDebug,
      next: queryNext,
    };
  }

  const snapshot = req?.session?.oauthIntent;
  if (req?.session && Object.prototype.hasOwnProperty.call(req.session, "oauthIntent")) {
    delete req.session.oauthIntent;
  }
  if (!snapshot || typeof snapshot !== "object") {
    return {
      intent: "",
      trace: queryTrace,
      debugRequested: queryDebug,
      next: queryNext,
    };
  }

  const snapshotProvider = String(snapshot.provider || "").trim().toLowerCase();
  const normalizedProvider = String(provider || "").trim().toLowerCase();
  if (snapshotProvider && normalizedProvider && snapshotProvider !== normalizedProvider) {
    return {
      intent: "",
      trace: String(snapshot.trace || queryTrace || "").trim(),
      debugRequested: snapshot.debugRequested === true || queryDebug,
      next: queryNext,
    };
  }

  const createdAt = Number(snapshot.createdAt || 0);
  const maxAgeMs = Number(snapshot.maxAgeMs || 15 * 60 * 1000);
  if (Number.isFinite(createdAt) && createdAt > 0 && Number.isFinite(maxAgeMs) && maxAgeMs > 0) {
    if (Date.now() - createdAt > maxAgeMs) {
      return {
        intent: "",
        trace: String(snapshot.trace || queryTrace || "").trim(),
        debugRequested: snapshot.debugRequested === true || queryDebug,
        next: queryNext,
      };
    }
  }

  return {
    intent: normalizeOAuthIntent(snapshot.intent),
    trace: String(snapshot.trace || queryTrace || "").trim(),
    debugRequested: snapshot.debugRequested === true || queryDebug,
    next: normalizeNextPath(snapshot.next) || queryNext,
  };
}

function persistSession(req) {
  if (!req?.session || typeof req.session.save !== "function") {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function redirectWithSession(req, res, targetUrl, debugLabel = "") {
  const oauthDebug = String(process.env.OAUTH_DEBUG || process.env.OAUTH_TRIPWIRE_ENABLED || "").trim();
  if (oauthDebug === "true" || oauthDebug === "1") {
    try {
      const targetHost = targetUrl.startsWith("http") ? new URL(targetUrl).host : "(relative)";
      logger.info(
        {
          context: "authOnboarding.redirectWithSession",
          bucket: debugLabel || "unknown",
          redirectTarget: targetHost,
          sessionId: req.sessionID || "none",
          hasUser: Boolean(req.session?.user),
        },
        "OAuth callback redirect prepared"
      );
    } catch { /* non-fatal */ }
  }
  await persistSession(req);
  return res.redirect(targetUrl);
}

function makeOAuthDebugParams(oauthContext = {}, bucket = "") {
  if (!oauthContext?.debugRequested) return {};
  return {
    oauth_trace: String(oauthContext.trace || "").trim() || "missing",
    oauth_bucket: String(bucket || "").trim() || "unknown",
  };
}

function setOAuthTripwireSnapshot(req, payload = {}) {
  if (!req?.session) return;
  req.session.oauthLast = {
    ...payload,
    at: Date.now(),
  };
}

/**
 * Shared logic for creating a user + bootstrapping profile/settings + setting session.
 */
async function createUserAndSetSession(req, {
  username,
  passwordHash,
  name,
  email,
  emailVerified,
  createdVia,
  backerBadgeGrant = null,
}) {
  // Use direct insert when we need to atomically persist backer entitlement.
  const shouldUseDirectInsert = backerBadgeGrant?.is_backer === true;
  let userRow;

  if (shouldUseDirectInsert) {
    userRow = await authModel.insertUser({
      username,
      passwordHash,
      name,
      email,
      emailVerified,
      createdVia,
      backerBadgeGrant,
    });
  } else {
    // Try save_user RPC first (matches existing register flow), fall back to direct insert
    try {
      userRow = await identityModel.saveUser(username, passwordHash, name || null, email);
    } catch (rpcErr) {
      // If RPC doesn't support the new columns, use direct insert
      logger.warn({ err: rpcErr, context: "authOnboarding.createUserAndSetSession" }, "save_user RPC failed, using direct insert");
      userRow = await authModel.insertUser({
        username,
        passwordHash,
        name,
        email,
        emailVerified,
        createdVia,
      });
    }
  }

  // Set auth fields if save_user RPC was used (doesn't set these)
  try {
    await Promise.all([
      authModel.setEmailVerified(userRow.id, emailVerified),
      authModel.setCreatedVia(userRow.id, createdVia),
    ]);
  } catch {
    // Non-fatal — fields may already be set by direct insert
  }

  if (backerBadgeGrant?.is_backer === true) {
    userRow = {
      ...userRow,
      ...backerBadgeGrant,
    };
  }

  // Ensure profile defaults
  try {
    await identityModel.ensureProfileDefaults(userRow.id, getProfileEnsureFields());
  } catch (err) {
    logger.error({ err, context: "authOnboarding.createUserAndSetSession" }, "Profile ensure failed");
  }

  // Persist settings row with defaults
  try {
    const settingsDefaults = buildNewAccountSettings({
      username: userRow.username,
      email: userRow.email,
      name: userRow.name || name || null,
    });
    await settingsModel.upsertSettingsRow(userRow.id, settingsDefaults);
  } catch (err) {
    logger.error({ err, context: "authOnboarding.createUserAndSetSession" }, "Settings bootstrap failed");
  }

  await ensureStarterVerseMemberships(userRow);

  // Build session (with rotation to prevent fixation)
  const profile = await identityModel.findUserProfile(userRow.id).catch(() => ({}));
  const sessionUser = buildSessionUser({ userRow, profileRow: profile || {} });

  await new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
  req.session.user = sessionUser;
  req.session.lastActivity = Date.now();
  await persistSession(req);

  return sessionUser;
}

/**
 * GET /rora/main/auth/connect/status
 * Returns linked-provider truth state from oauth_identities.
 */
export async function getConnectStatus(req, res) {
  const userId = Number(req.user?.id || req.session?.user?.id || 0);
  if (!userId) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    const rows = await Promise.all(
      CONNECTABLE_PROVIDERS.map((provider) =>
        authModel.findOAuthIdentityByUserId(userId, provider)
      )
    );

    const providers = {};
    for (let index = 0; index < CONNECTABLE_PROVIDERS.length; index += 1) {
      const provider = CONNECTABLE_PROVIDERS[index];
      const row = rows[index] || null;
      providers[provider] = {
        connected: Boolean(row),
        connectedAt: row?.created_at || null,
        email: row?.email || null,
      };
    }

    return res.status(200).json({ providers });
  } catch (err) {
    logger.error({ err, context: "authOnboarding.getConnectStatus" }, "Failed to load connected account status");
    return res.status(500).json({ message: "Failed to load connected account status." });
  }
}

// ═════════════════════════════════════════════════════════════════════
// 2.1  Email/Password Signup — 3-step flow
// ═════════════════════════════════════════════════════════════════════

/**
 * POST /rora/main/auth/signup/start
 * Body: { email, password }
 */
export async function signupStart(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required.", code: "missing_fields" });
  }

  if (await isWaitlistOnly()) {
    return res.status(403).json({
      message: "New signups are paused. Join the waitlist to be notified when Rora reopens.",
      code: "signup_waitlist_only",
    });
  }

  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) {
    return res.status(400).json({ message: emailCheck.message, code: emailCheck.code });
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.valid) {
    return res.status(400).json({ message: passwordCheck.message, code: passwordCheck.code });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const clientIp = getClientIp(req);

  // Rate limit
  const signupRL = await rateLimitKeyed({ key: `signup:${normalizedEmail}`, windowSec: 15 * 60, limit: 5 });
  if (!signupRL.allowed) {
    return res.status(429).json({ message: "Too many signup attempts. Try again later.", code: "rate_limited" });
  }
  const signupIpRL = await rateLimitKeyed({ key: `signup_ip:${clientIp}`, windowSec: 15 * 60, limit: 10 });
  if (!signupIpRL.allowed) {
    return res.status(429).json({ message: "Too many signup attempts. Try again later.", code: "rate_limited" });
  }

  // Check if email already exists
  const existing = await identityModel.findUserByEmail(normalizedEmail);
  if (existing) {
    return res.status(409).json({
      message: "An account already exists with this email. Please log in.",
      code: "email_taken",
    });
  }

  try {
    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create pending signup
    const pending = await authModel.createPendingSignup({
      flow: "password",
      email: normalizedEmail,
      passwordHash,
    });

    // Generate and store verification code
    const code = generateCode();
    const codeHash = hashCode(code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min

    // Expire old codes for this email+purpose
    await authModel.expireActiveVerificationCodes(normalizedEmail, "signup");

    // Store new code
    await authModel.createVerificationCode({
      email: normalizedEmail,
      purpose: "signup",
      codeHash,
      expiresAt,
    });

    // Send email (never returns code in response)
    await sendVerificationEmail({ to: normalizedEmail, code, purpose: "signup" });

    return res.status(200).json({
      signupToken: pending.token,
      message: "Verification code sent",
    });
  } catch (err) {
    if (err.code === "email_sender_not_configured") {
      return res.status(503).json({ message: err.message, code: err.code });
    }
    if (err.code === "email_sender_forbidden") {
      const status = [401, 403].includes(Number(err.status)) ? Number(err.status) : 403;
      return res.status(status).json({
        message: err.message,
        code: err.code,
      });
    }
    if (err.code === "email_sender_rate_limited") {
      const status = Number(err.status) === 429 ? 429 : 429;
      return res.status(status).json({
        message: err.message,
        code: err.code,
      });
    }
    if (err.code === "email_sender_failed") {
      return res.status(502).json({
        message: err.message,
        code: err.code,
      });
    }
    logger.error({ err, context: "authOnboarding.signupStart" }, "Signup start failed");
    return res.status(500).json({ message: "Internal server error." });
  }
}

/**
 * POST /rora/main/auth/signup/verify-email
 * Body: { signupToken, code }
 */
export async function signupVerifyEmail(req, res) {
  const { signupToken, code } = req.body;

  if (!signupToken || !code) {
    return res.status(400).json({ message: "Token and code are required.", code: "missing_fields" });
  }

  const clientIp = getClientIp(req);

  // Rate limit
  const verifyRL = await rateLimitKeyed({ key: `verify:${signupToken}`, windowSec: 15 * 60, limit: 10 });
  if (!verifyRL.allowed) {
    return res.status(429).json({ message: "Too many verification attempts.", code: "rate_limited" });
  }
  const verifyIpRL = await rateLimitKeyed({ key: `verify_ip:${clientIp}`, windowSec: 15 * 60, limit: 30 });
  if (!verifyIpRL.allowed) {
    return res.status(429).json({ message: "Too many verification attempts.", code: "rate_limited" });
  }

  try {
    // Load pending signup
    const pending = await authModel.getPendingSignup(signupToken);
    if (!pending) {
      return res.status(404).json({ message: "Signup session not found or expired.", code: "token_not_found" });
    }

    if (new Date(pending.expires_at) < new Date()) {
      return res.status(410).json({ message: "Signup session has expired. Please start over.", code: "token_expired" });
    }

    // Load active verification code
    const verificationRow = await authModel.getActiveVerificationCode(pending.email, "signup");
    if (!verificationRow) {
      return res.status(410).json({ message: "Verification code has expired. Please request a new one.", code: "code_expired" });
    }

    // Increment attempts
    const updated = await authModel.incrementAndGetVerification(verificationRow.id);

    if (updated.attempts > updated.max_attempts) {
      return res.status(429).json({
        message: "Too many failed attempts. Please request a new code.",
        code: "code_invalid_locked",
      });
    }

    // Compare hash
    const inputHash = hashCode(String(code).trim());
    if (inputHash !== verificationRow.code_hash) {
      return res.status(400).json({
        message: "Invalid verification code.",
        code: "code_invalid",
        attemptsRemaining: Math.max(0, updated.max_attempts - updated.attempts),
      });
    }

    // Success — consume code, mark pending as email_verified
    await authModel.consumeVerificationCode(verificationRow.id);
    await authModel.updatePendingSignup(signupToken, { email_verified: true });

    return res.status(200).json({ message: "Email verified" });
  } catch (err) {
    logger.error({ err, context: "authOnboarding.signupVerifyEmail" }, "Signup email verification failed");
    return res.status(500).json({ message: "Internal server error." });
  }
}

/**
 * POST /rora/main/auth/signup/complete-profile
 * Body: { signupToken, username, name?, acceptedTerms, acceptedPrivacy }
 */
export async function signupCompleteProfile(req, res) {
  const { signupToken, username, name, backerKey, acceptedTerms, acceptedPrivacy } = req.body;

  if (!signupToken || !username) {
    return res.status(400).json({ message: "Token and username are required.", code: "missing_fields" });
  }
  if (acceptedTerms !== true || acceptedPrivacy !== true) {
    return res.status(400).json({
      message: "You must accept the Terms of Service and Privacy Policy.",
      code: "legal_not_accepted",
    });
  }

  if (await isWaitlistOnly()) {
    return res.status(403).json({
      message: "New signups are paused. Join the waitlist to be notified when Rora reopens.",
      code: "signup_waitlist_only",
    });
  }

  try {
    // Load pending signup
    const pending = await authModel.getPendingSignup(signupToken);
    if (!pending) {
      return res.status(404).json({ message: "Signup session not found.", code: "token_not_found" });
    }

    if (new Date(pending.expires_at) < new Date()) {
      return res.status(410).json({ message: "Signup session has expired.", code: "token_expired" });
    }

    if (!pending.email_verified) {
      return res.status(400).json({ message: "Email has not been verified.", code: "email_not_verified" });
    }

    // Parse `username` for optional `username/CLAIMCODE` reservation attempt.
    // We split on the LAST slash so usernames themselves never carry a slash
    // into validateUsername.
    const parsed = parseSignupUsernameInput(username);
    let finalUsername = parsed.username;
    let reservationRow = null;

    if (parsed.hasClaim) {
      const claimResult = await validateReservationClaim({
        username: parsed.username,
        claimCode: parsed.claimCode,
      });
      if (!claimResult.ok) {
        const status = claimResult.code === RESERVATION_ERROR.LOOKUP_FAILED ? 503 : 400;
        return res.status(status).json({ message: claimResult.message, code: claimResult.code });
      }
      finalUsername = claimResult.canonicalUsername;
      reservationRow = claimResult.reservation;
    } else {
      // Validate the literal username the user submitted
      const usernameCheck = validateUsername(parsed.username);
      if (!usernameCheck.valid) {
        return res.status(400).json({ message: usernameCheck.message, code: usernameCheck.code });
      }

      // Block reserved usernames from being grabbed without the claim code
      const reservationCheck = await isUsernameActivelyReserved(parsed.username);
      if (!reservationCheck.ok) {
        return res.status(503).json({
          message: "Username availability check is temporarily unavailable. Please try again.",
          code: RESERVATION_ERROR.LOOKUP_FAILED,
        });
      }
      if (reservationCheck.reserved) {
        return res.status(409).json({
          message: "This username is reserved. If you have a claim code, enter it as `username/CLAIMCODE`.",
          code: RESERVATION_ERROR.UNAVAILABLE,
        });
      }
    }

    // Check username availability against real accounts
    const existingUser = await identityModel.findUserByUsername(finalUsername);
    if (existingUser) {
      return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
    }

    const backerClaim = await reserveBackerClaim(backerKey, signupToken);
    if (!backerClaim.ok) {
      const isServiceError = backerClaim.code === "backer_key_unavailable" || backerClaim.code === "claim_code_unavailable";
      return res.status(isServiceError ? 503 : 400).json({
        message: backerClaim.message,
        code: backerClaim.code,
      });
    }

    // Create user
    let sessionUser;
    try {
      sessionUser = await createUserAndSetSession(req, {
        username: finalUsername,
        passwordHash: pending.password_hash,
        name: name || pending.name || null,
        email: pending.email,
        emailVerified: true,
        createdVia: "password",
        backerBadgeGrant: backerClaim.grantValues,
      });
    } catch (createErr) {
      // Release reservation if user creation fails
      if (backerClaim.provided) {
        await releaseReservation(signupToken);
      }
      throw createErr;
    }

    // Finalize claim code reservation after successful user creation
    if (backerClaim.provided && backerClaim.claimRow) {
      await finalizeReservation(signupToken, sessionUser.id);
    }

    // Mark username reservation claimed after successful user creation.
    // Non-fatal: the user exists either way; cleanup can re-sync later.
    if (reservationRow) {
      try {
        await markReservationClaimed(reservationRow.id, sessionUser.id);
      } catch (err) {
        logger.error(
          { err, reservationId: reservationRow.id, userId: sessionUser.id, context: "authOnboarding.signupCompleteProfile.markClaimed" },
          "Failed to mark reservation claimed after signup",
        );
      }
    }

    try {
      await persistLegalAcceptanceForUser(sessionUser.id, sessionUser);
    } catch (err) {
      logger.error({ err, context: "authOnboarding.signupCompleteProfile" }, "Legal acceptance persistence failed");
    }

    // Clean up pending signup
    await authModel.deletePendingSignup(signupToken);

    return res.status(201).json({
      message: "Account created",
      user: sessionUser,
    });
  } catch (err) {
    // Handle duplicate constraint errors
    const errMsg = String(err?.message || "").toLowerCase();
    const errCode = String(err?.code || "");

    if (errCode === "23505" || errMsg.includes("unique") || errMsg.includes("duplicate")) {
      if (errMsg.includes("username")) {
        return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
      }
      if (errMsg.includes("email")) {
        return res.status(409).json({ message: "An account already exists with this email.", code: "email_taken" });
      }
      return res.status(409).json({ message: "Account already exists.", code: "duplicate" });
    }

    if (Number(err?.status) === 409 && String(err?.code || "") === "backer_badge_cap_reached") {
      return res.status(409).json({ message: err.message, code: err.code });
    }

    logger.error({ err, context: "authOnboarding.signupCompleteProfile" }, "Signup profile completion failed");
    return res.status(500).json({ message: "Internal server error." });
  }
}

// ═════════════════════════════════════════════════════════════════════
// 2.2  OAuth Callbacks (Google + Discord)
// ═════════════════════════════════════════════════════════════════════

/**
 * Process an OAuth callback result. Called after Passport authenticates.
 * This is the shared logic for both Google and Discord callbacks.
 *
 * @param {Request} req
 * @param {Response} res
 * @param {{ provider, providerUserId, email, emailVerified, name, avatar }} profile
 */
export async function handleOAuthCallback(req, res, profile) {
  const { provider, providerUserId, email, emailVerified, name } = profile;
  const oauthContext = consumeOAuthIntent(req, provider);
  const intent = oauthContext.intent;
  const trace = String(oauthContext.trace || "").trim() || "missing";

  // If the OAuth flow was started from a public share landing page, the
  // intent snapshot carries a `next` path. We resolve it through the same
  // frontend-origin guard the default success URL uses, so untrusted hosts
  // cannot ride post-auth redirects. The `next` value reaches the SPA two
  // ways: (1) the existing-identity-login branch redirects directly to it,
  // and (2) the new-signup branch carries it forward as a query param so
  // the OAuth complete-profile screen can finish the redirect after the
  // user picks a username.
  const nextSafeUrl = oauthContext.next
    ? resolveFrontendRedirectTarget(oauthContext.next, "/app")
    : "";

  const successUrl = nextSafeUrl
    || resolveFrontendRedirectTarget(process.env.OAUTH_REDIRECT_SUCCESS_URL, "/app");
  const completeUrl = resolveFrontendRedirectTarget(
    process.env.OAUTH_REDIRECT_COMPLETE_URL,
    "/register/complete"
  );
  const errorUrl = resolveFrontendRedirectTarget(
    process.env.OAUTH_REDIRECT_ERROR_URL,
    "/login"
  );

  try {
    logger.info({
      context: "authOnboarding.handleOAuthCallback",
      trace,
      provider,
      intent: intent || "none",
      emailPresent: Boolean(email),
      debugRequested: oauthContext.debugRequested === true,
    }, "Processing OAuth callback");

    // 1. Check if OAuth identity already exists -> login
    const existingIdentity = await authModel.findOAuthIdentity(provider, providerUserId);
    if (existingIdentity) {
      // Load user and set session
      const userRow = await identityModel.findUserByIdentifier(existingIdentity.user_id);
      if (userRow) {
        const userProfile = await identityModel.findUserProfile(userRow.id).catch(() => ({}));
        const sessionUser = buildSessionUser({ userRow, profileRow: userProfile || {} });
        await new Promise((resolve, reject) => {
          req.session.regenerate((err) => {
            if (err) return reject(err);
            resolve();
          });
        });
        req.session.user = sessionUser;
        req.session.lastActivity = Date.now();
        await authModel.updateLastLogin(userRow.id);
        setOAuthTripwireSnapshot(req, {
          trace,
          provider,
          intent,
          bucket: "existing_identity_login",
          matchedBy: "oauth_identity",
          userId: userRow.id,
        });
        return redirectWithSession(req, res, appendQueryParams(successUrl, makeOAuthDebugParams(oauthContext, "existing_identity_login")), "existing_identity_login");
      }
    }

    // 2. Email matches existing account — do NOT auto-link (prevents pre-registration attack)
    if (email) {
      const existingUser = await identityModel.findUserByEmail(email.trim().toLowerCase());
      if (existingUser) {
        setOAuthTripwireSnapshot(req, {
          trace,
          provider,
          intent,
          bucket: "email_match_needs_manual_link",
          matchedBy: "email",
          userId: existingUser.id,
        });
        return redirectWithSession(req, res, appendQueryParams(errorUrl, {
          error: "oauth_email_match_needs_link",
          provider,
          ...makeOAuthDebugParams(oauthContext, "email_match_needs_manual_link"),
        }), "email_match_needs_manual_link");
      }
    }

    if (intent === "login") {
      setOAuthTripwireSnapshot(req, {
        trace,
        provider,
        intent,
        bucket: "login_intent_not_linked",
        matchedBy: "none",
      });
      return redirectWithSession(req, res, appendQueryParams(errorUrl, {
        error: "oauth_not_linked",
        provider,
        ...makeOAuthDebugParams(oauthContext, "login_intent_not_linked"),
      }), "login_intent_not_linked");
    }

    // 3. New user -> create pending signup, redirect to username setup.
    // In waitlist_only mode, bounce them to the login screen with a dedicated
    // error code instead of spinning up a pending OAuth signup they can't
    // complete.
    if (await isWaitlistOnly()) {
      setOAuthTripwireSnapshot(req, {
        trace,
        provider,
        intent,
        bucket: "waitlist_only_blocked",
        matchedBy: "none",
      });
      return redirectWithSession(req, res, appendQueryParams(errorUrl, {
        error: "signup_waitlist_only",
        provider,
        ...makeOAuthDebugParams(oauthContext, "waitlist_only_blocked"),
      }), "waitlist_only_blocked");
    }

    const pending = await authModel.createPendingSignup({
      flow: "oauth",
      email: email || `${providerUserId}@${provider}.oauth`,
      provider,
      providerUserId,
      providerEmailVerified: !!emailVerified,
      emailVerified: !!emailVerified,
      name: name || null,
    });

    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      intent,
      bucket: "pending_signup_created",
      matchedBy: "none",
      pendingTokenPrefix: String(pending.token || "").slice(0, 8),
    });

    return res.redirect(appendQueryParams(completeUrl, {
      token: pending.token,
      via: provider,
      // Carry the share-driven post-auth target through username setup, so
      // the OAuth complete-profile screen can finish the redirect once the
      // new account is created.
      ...(oauthContext.next ? { next: oauthContext.next } : {}),
      ...makeOAuthDebugParams(oauthContext, "pending_signup_created"),
    }));
  } catch (err) {
    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      intent,
      bucket: "callback_error",
      matchedBy: "none",
      error: String(err?.message || "unknown_error"),
    });
    logger.error({ err, context: `authOnboarding.oauthCallback.${provider}`, trace }, "OAuth callback failed");
    return res.redirect(appendQueryParams(errorUrl, {
      error: "oauth_failed",
      ...makeOAuthDebugParams(oauthContext, "callback_error"),
    }));
  }
}

/**
 * POST /rora/main/auth/oauth/complete-profile
 * Body: { signupToken, username, name?, acceptedTerms, acceptedPrivacy }
 */
export async function oauthCompleteProfile(req, res) {
  const { signupToken, username, name, backerKey, acceptedTerms, acceptedPrivacy, next } = req.body;

  if (!signupToken || !username) {
    return res.status(400).json({ message: "Token and username are required.", code: "missing_fields" });
  }
  if (acceptedTerms !== true || acceptedPrivacy !== true) {
    return res.status(400).json({
      message: "You must accept the Terms of Service and Privacy Policy.",
      code: "legal_not_accepted",
    });
  }

  if (await isWaitlistOnly()) {
    return res.status(403).json({
      message: "New signups are paused. Join the waitlist to be notified when Rora reopens.",
      code: "signup_waitlist_only",
    });
  }

  try {
    const pending = await authModel.getPendingSignup(signupToken);
    if (!pending || pending.flow !== "oauth") {
      return res.status(404).json({ message: "OAuth signup session not found.", code: "token_not_found" });
    }

    if (new Date(pending.expires_at) < new Date()) {
      return res.status(410).json({ message: "Signup session has expired.", code: "token_expired" });
    }

    // Parse `username/CLAIMCODE` reservation attempt (same rules as password signup).
    const parsed = parseSignupUsernameInput(username);
    let finalUsername = parsed.username;
    let reservationRow = null;

    if (parsed.hasClaim) {
      const claimResult = await validateReservationClaim({
        username: parsed.username,
        claimCode: parsed.claimCode,
      });
      if (!claimResult.ok) {
        const status = claimResult.code === RESERVATION_ERROR.LOOKUP_FAILED ? 503 : 400;
        return res.status(status).json({ message: claimResult.message, code: claimResult.code });
      }
      finalUsername = claimResult.canonicalUsername;
      reservationRow = claimResult.reservation;
    } else {
      const usernameCheck = validateUsername(parsed.username);
      if (!usernameCheck.valid) {
        return res.status(400).json({ message: usernameCheck.message, code: usernameCheck.code });
      }

      const reservationCheck = await isUsernameActivelyReserved(parsed.username);
      if (!reservationCheck.ok) {
        return res.status(503).json({
          message: "Username availability check is temporarily unavailable. Please try again.",
          code: RESERVATION_ERROR.LOOKUP_FAILED,
        });
      }
      if (reservationCheck.reserved) {
        return res.status(409).json({
          message: "This username is reserved. If you have a claim code, enter it as `username/CLAIMCODE`.",
          code: RESERVATION_ERROR.UNAVAILABLE,
        });
      }
    }

    const existingUser = await identityModel.findUserByUsername(finalUsername);
    if (existingUser) {
      return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
    }

    const backerClaim = await reserveBackerClaim(backerKey, signupToken);
    if (!backerClaim.ok) {
      const isServiceError = backerClaim.code === "backer_key_unavailable" || backerClaim.code === "claim_code_unavailable";
      return res.status(isServiceError ? 503 : 400).json({
        message: backerClaim.message,
        code: backerClaim.code,
      });
    }

    // Generate random high-entropy password hash (OAuth users don't use password login)
    const randomPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(randomPassword, 10);

    // Create user
    let sessionUser;
    try {
      sessionUser = await createUserAndSetSession(req, {
        username: finalUsername,
        passwordHash,
        name: name || pending.name || null,
        email: pending.email,
        emailVerified: pending.email_verified || pending.provider_email_verified,
        createdVia: pending.provider,
        backerBadgeGrant: backerClaim.grantValues,
      });
    } catch (createErr) {
      if (backerClaim.provided) {
        await releaseReservation(signupToken);
      }
      throw createErr;
    }

    // Finalize claim code reservation after successful user creation
    if (backerClaim.provided && backerClaim.claimRow) {
      await finalizeReservation(signupToken, sessionUser.id);
    }

    if (reservationRow) {
      try {
        await markReservationClaimed(reservationRow.id, sessionUser.id);
      } catch (err) {
        logger.error(
          { err, reservationId: reservationRow.id, userId: sessionUser.id, context: "authOnboarding.oauthCompleteProfile.markClaimed" },
          "Failed to mark reservation claimed after OAuth signup",
        );
      }
    }

    try {
      await persistLegalAcceptanceForUser(sessionUser.id, sessionUser);
    } catch (err) {
      logger.error({ err, context: "authOnboarding.oauthCompleteProfile" }, "Legal acceptance persistence failed");
    }

    // Link OAuth identity
    await authModel.createOAuthIdentity({
      userId: sessionUser.id,
      provider: pending.provider,
      providerUserId: pending.provider_user_id,
      email: pending.email,
    });

    // Clean up
    await authModel.deletePendingSignup(signupToken);

    // Surface a validated post-auth next path so the SPA can finish the
    // public-share entry redirect after the user picks a username.
    const safeNext = normalizeNextPath(next)
      ? resolveFrontendRedirectTarget(normalizeNextPath(next), "/app")
      : null;

    return res.status(201).json({
      message: "Account created",
      user: sessionUser,
      ...(safeNext ? { next: safeNext } : {}),
    });
  } catch (err) {
    const errMsg = String(err?.message || "").toLowerCase();
    const errCode = String(err?.code || "");

    if (errCode === "23505" || errMsg.includes("unique") || errMsg.includes("duplicate")) {
      if (errMsg.includes("username")) {
        return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
      }
      if (errMsg.includes("email")) {
        return res.status(409).json({ message: "An account already exists with this email.", code: "email_taken" });
      }
    }

    if (Number(err?.status) === 409 && String(err?.code || "") === "backer_badge_cap_reached") {
      return res.status(409).json({ message: err.message, code: err.code });
    }

    logger.error({ err, context: "authOnboarding.oauthCompleteProfile" }, "OAuth profile completion failed");
    return res.status(500).json({ message: "Internal server error." });
  }
}

// ═════════════════════════════════════════════════════════════════════
// 2.3  Account Linking (logged-in user connects a provider)
// ═════════════════════════════════════════════════════════════════════

/**
 * Process account linking after OAuth callback for a logged-in user.
 */
export async function handleConnectCallback(req, res, profile) {
  const userId = req.session?.user?.id;
  if (!userId) {
    const loginUrl = resolveFrontendRedirectTarget(
      process.env.OAUTH_REDIRECT_ERROR_URL,
      "/login"
    );
    return res.redirect(appendQueryParams(loginUrl, { error: "not_authenticated" }));
  }

  const { provider, providerUserId, email } = profile;
  const trace = String(req.session?.oauthIntent?.trace || req.query?.trace || "").trim() || "missing";

  try {
    // Check if this provider identity is already linked to another user
    const existing = await authModel.findOAuthIdentity(provider, providerUserId);
    if (existing && existing.user_id !== userId) {
      return res.status(409).json({
        message: "This provider account is already linked to another user.",
        code: "provider_already_linked",
      });
    }

    if (existing && existing.user_id === userId) {
      return res.status(200).json({ message: "Provider already connected." });
    }

    // Check if user already has a different identity for this provider
    const userExisting = await authModel.findOAuthIdentityByUserId(userId, provider);
    if (userExisting) {
      return res.status(409).json({
        message: `You already have a ${provider} account linked.`,
        code: "provider_already_connected",
      });
    }

    await authModel.createOAuthIdentity({
      userId,
      provider,
      providerUserId,
      email,
    });

    const successUrl = resolveFrontendRedirectTarget(
      process.env.OAUTH_REDIRECT_SUCCESS_URL,
      "/app"
    );
    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      bucket: "connect_success",
      userId,
    });
    return res.redirect(appendQueryParams(successUrl, { connected: provider }));
  } catch (err) {
    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      bucket: "connect_error",
      userId,
      error: String(err?.message || "unknown_error"),
    });
    logger.error({ err, context: `authOnboarding.connect.${provider}`, trace }, "Provider link failed");
    return res.status(500).json({ message: "Failed to link provider." });
  }
}
