import { assertSignupEligibility, decideProviderBirthday, eligibilityKey, sendEligibilityError, ELIGIBILITY_REVIEW_MESSAGE, providerIdentityRejected } from "./signupEligibilityService.js";
import { COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE, countryGateDecision } from "../contracts/signupRegions.js";
import { completeProviderBirthday, googleBirthdayEnabled, openProviderBirthday, sealProviderBirthday } from "../contracts/providerSignup.js";
import { beginRegionConfirmation, signInRegionDecision, signupRegionRefusal } from "./regionGateService.js";
import * as eligibilityModel from "../models/signupEligibilityModel.js";
import { validateShownLegal } from "../contracts/legalCatalog.js";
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
import { isTwoFactorEnabled } from "../contracts/twoFactor.js";
import { appleConfigured } from "../contracts/appleConfig.js";
import { appleAvailability } from "../contracts/appleReadiness.js";
import { buildSessionUser } from "../contracts/sessionUser.js";
import { resolveEmail } from "../contracts/protectedFields.js";
import { stampSessionDevice } from "../contracts/sessionDevice.js";
import { linkSignedInAccount, prepareSessionDevice } from "./accountDevices.js";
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
import { ensureDiscordLinkConnector, linkDiscordConnector, refreshDiscordConnectorOnSignIn } from "../contracts/connectorContract.js";
import { importDiscordAvatarForUser } from "./discordAvatarImport.js";
import { describeProviders, isValidProvider } from "../contracts/oauthContracts.js";
import { stageOAuthAccountLink } from "./oauthAccountLinkService.js";
import { ensureStarterVerseMemberships } from "./starterVerseService.js";
import { persistLegalAcceptanceForUser } from "./legalConsentService.js";
import { sendVerificationEmail } from "./emailSender.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { displayNameRefusal } from "../../moderationArch/textSafety/identityText.js";
import { validateBirthDate } from "../contracts/birthdayPolicy.js";
import { recordAgeSignal, UNRECORDED_SIGNAL_REASON } from "./accountAgeSignalService.js";
import { signalAddsProtection } from "../contracts/storeAgeSignal.js";
import { readAgeStatus } from "../contracts/ageRepresentation.js";
import { VERIFICATION_CODE_TTL_MS, generateVerificationCode, verificationCodeDigest, verificationCodeMatches } from "../contracts/verificationCode.js";
import { notifyPrivilegedChange } from "../../moderationArch/privilege/privStreamNotify.js";
import { PRIV_TOPIC } from "../../moderationArch/privilege/privStreamContract.js";

/**
 * Which providers the account settings may connect and disconnect.
 *
 * Apple appears only when it is actually configured, so an unconfigured
 * deployment shows no Apple affordance at all rather than one that cannot
 * complete. The list is computed per request because configuration is
 * environment, not a build-time constant.
 */
async function connectableProviders() {
  // Registration alone is not readiness: Apple also needs the storage its
  // deletion-time revocation depends on (contracts/appleReadiness.js).
  return (await appleAvailability()).ready ? ["google", "discord", "apple"] : ["google", "discord"];
}

// ─── Helpers ─────────────────────────────────────────────────────────

// Verification codes are defined once, in roraArch/contracts/verificationCode.js:
// a keyed verifier bound to the purpose and the address, never an unkeyed hash.

/**
 * The three things an OAuth round trip can mean.
 *
 * `connect` was added when we found that the dedicated
 * /auth/connect/:provider/callback routes could never fire: passport-oauth2
 * resolves `options.callbackURL || this._callbackURL`, and the connect routes
 * passed no override, so every provider redirect came back to the LOGIN
 * callback. Rather than register a second redirect URI in both provider
 * consoles, the intent now rides in the session and the one callback fans out.
 * See handleOAuthCallback.
 */
function normalizeOAuthIntent(value) {
  const clean = String(value || "").trim().toLowerCase();
  // 2.2.19n S3: add_account = "Create or log into existing account" (an existing identity signs in, a new one signs
  // up), allowed while another account is signed in on this device.
  if (clean === "login" || clean === "signup" || clean === "connect" || clean === "add_account") return clean;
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
  // `connect` is deliberately NOT honoured from the query string. It may only
  // arrive from the session snapshot the connect start route wrote.
  //
  // Otherwise an attacker could hand a signed-in victim a link to
  // /auth/google/callback?intent=connect&code=<the attacker's own code>. The
  // callback would exchange the attacker's code, and because the user id comes
  // from the victim's session, it would attach the ATTACKER's Google account to
  // the VICTIM's account — after which "Continue with Google" signs the
  // attacker straight in as the victim.
  const rawQueryIntent = normalizeOAuthIntent(req?.query?.intent);
  const queryIntent = rawQueryIntent === "connect" ? "" : rawQueryIntent;
  const queryTrace = String(req?.query?.trace || "").trim();
  const queryDebug = normalizeFlag(req?.query?.oauth_debug, false);
  const queryNext = normalizeNextPath(req?.query?.next);
  if (queryIntent && !req?.session?.oauthIntent) {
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
    initiatingUserId: snapshot.initiatingUserId,
    profileImport: snapshot.profileImport === true,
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
 * Where a connect round trip lands. Account linking starts on the settings
 * screen, so it has to end there too — sending someone to /app after they
 * pressed "Connect" reads as a failure even when the link succeeded.
 */
function resolveConnectReturnTarget() {
  return resolveFrontendRedirectTarget(process.env.OAUTH_CONNECT_RETURN_URL, "/settings");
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
  birthDate,
  backerBadgeGrant = null,
  ageHoldReason = null,
}) {
  // Use direct insert when we need to atomically persist backer entitlement,
  // or a pending age hold (PS-AGE-API-031: the hold is part of the insert).
  const shouldUseDirectInsert = backerBadgeGrant?.is_backer === true || Boolean(ageHoldReason);
  let userRow;

  if (shouldUseDirectInsert) {
    userRow = await authModel.insertUser({
      username,
      passwordHash,
      name,
      email,
      emailVerified,
      createdVia,
      birthDate,
      backerBadgeGrant,
      ageHoldReason,
    });
  } else {
    // Try save_user RPC first (matches existing register flow), fall back to direct insert
    try {
      userRow = await identityModel.saveUser(username, passwordHash, name || username, email, birthDate);
    } catch (rpcErr) {
      // If RPC doesn't support the new columns, use direct insert
      // Database error details may include the private birthday from the row.
      logger.warn({ code: rpcErr?.code, context: "authOnboarding.createUserAndSetSession" }, "save_user RPC failed, using direct insert");
      userRow = await authModel.insertUser({
        username,
        passwordHash,
        name,
        email,
        emailVerified,
        createdVia,
        birthDate,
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
      birth_date: userRow.birth_date || birthDate,
      username: userRow.username,
      // The settings document keeps no copy of the address (see settingsService).
      email: null,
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
  stampSessionDevice(req);
  await prepareSessionDevice(req);
  await persistSession(req);
  // 2.2.19k S3: the new account is linked to this device for the account
  // switch (every sign-up gate ran before this function was called).
  await linkSignedInAccount(req, { userId: userRow.id, via: "signup" });

  // The portal's Growth screen is told an account exists — a time, not a who.
  // Delivery failure is swallowed inside; nothing about signup depends on it.
  notifyPrivilegedChange(PRIV_TOPIC.GROWTH, { change: "signup", at: new Date().toISOString() });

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
    const available = await connectableProviders();
    const rows = await Promise.all(
      available.map((provider) =>
        authModel.findOAuthIdentityByUserId(userId, provider)
      )
    );

    const providers = {};
    for (let index = 0; index < available.length; index += 1) {
      const provider = available[index];
      const row = rows[index] || null;
      providers[provider] = {
        connected: Boolean(row),
        connectedAt: row?.created_at || null,
        // The provider address is sealed under the (user, provider) pair it was linked with.
        email: row ? resolveEmail({ table: "oauth_identities", row: { ...row, id: `${row.user_id}:${row.provider}` } }) : null,
        accountId: row?.provider_user_id || null,
      };
    }

    res.set("Cache-Control", "no-store");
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
  try { await assertSignupEligibility(req); }
  catch (error) { return sendEligibilityError(error, res); }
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
    // Say HOW to get in, not just that they can't proceed. Someone who signed
    // up with Google months ago and has forgotten will otherwise read
    // "an account already exists" as a dead end and give up.
    const existingProviders = await authModel.listOAuthProviders(existing.id).catch(() => []);
    return res.status(409).json({
      message: existingProviders.length > 0
        ? `An account already exists with this email. Sign in with ${describeProviders(existingProviders)}.`
        : "An account already exists with this email. Sign in with your password, or reset it if you've forgotten.",
      code: "email_taken",
      ...(existingProviders.length > 0 ? { providers: existingProviders } : {}),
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

    if (!await eligibilityModel.bindPending(eligibilityKey(req), pending.token)) {
      await authModel.deletePendingSignup(pending.token);
      return res.status(403).json({ code: "eligibility_review_required", message: "Contact rora-contact@rorasocial.com about this registration." });
    }

    // Generate and store verification code
    const code = generateVerificationCode();
    const codeHash = verificationCodeDigest({ purpose: "signup", email: normalizedEmail, code });
    const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString(); // 10 min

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
  try { await assertSignupEligibility(req, { token: req.body?.signupToken }); }
  catch (error) { return sendEligibilityError(error, res); }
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

    // Keyed, constant-time comparison bound to this purpose and address.
    if (!verificationCodeMatches({ purpose: "signup", email: pending.email, code, digest: verificationRow.code_hash }).ok) {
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

/** Attempts to store a sign-up's store age signal. */
export const SIGNUP_SIGNAL_ATTEMPTS = 3;

/**
 * PS-AGE-API-031 (the iMac's reviews of 65d3093d and 7d5d944b, C): the hold a
 * sign-up's protective store signal needs, decided BEFORE the account exists
 * so the account is created with it (authOnboardingModel.insertUser): a revoked
 * consent under the store reason (an operator resolves it), any other signal
 * that adds protection over the birthday under store_signal_unrecorded. null:
 * no signal, or one that changes nothing (the birthday alone decides the same).
 */
export function signupAgeHoldReason(ageSignal, birthDate) {
  if (!ageSignal) return null;
  if (!signalAddsProtection({ birthdayStatus: readAgeStatus({ birth_date: birthDate }), signal: ageSignal })) return null;
  return ageSignal.consentStatus === "revoked" ? "store_consent_revoked" : UNRECORDED_SIGNAL_REASON;
}

/**
 * Store a sign-up's store age signal once the account exists (an under-16
 * signal never gets here: assertSignupEligibility rejects it like an under-16
 * birthday). Outcomes:
 *   "none"       — no signal;
 *   "stored"     — stored; a protective one also released the creation hold
 *                  (or, for a revoked consent, kept it), so the account is in
 *                  exactly the state the stored signal decides;
 *   "not_stored" — not stored, and it adds no protection: nothing is lost (the
 *                  app re-sends at launch);
 *   "held"       — a protective signal not stored (or its hold not released):
 *                  the account was CREATED held and stays held until the app's
 *                  next report stores the store's answer (POST /account/age-signal).
 * Legal acceptance, sign-in and birthday completion never lift the hold.
 */
async function storeSignupAgeSignal(userId, ageSignal, holdReason, context) {
  if (!ageSignal) return { outcome: "none" };
  let lastError = null;
  for (let attempt = 0; attempt < SIGNUP_SIGNAL_ATTEMPTS; attempt += 1) {
    try {
      const { ageStatus } = await recordAgeSignal({ userId, signal: ageSignal });
      return { outcome: "stored", ageStatus };
    } catch (err) { lastError = err; }
  }
  if (!holdReason) {
    logger.warn({ code: lastError?.code, context }, "Sign-up age signal not stored; it adds no protection and the app re-sends it at launch");
    return { outcome: "not_stored" };
  }
  logger.warn({ code: lastError?.code, context }, "Sign-up age signal not stored; the account was created held and stays held until it is");
  return { outcome: "held" };
}

/** The completion's 201: the session and response show the account's real hold state. */
async function finishSignupAfterAgeSignal(req, res, result, holdReason, completed) {
  // 2.2.19n S3: what happened to this device's account list (createUserAndSetSession linked the new account).
  const body = req.accountDeviceLink ? { ...completed, deviceLink: req.accountDeviceLink } : completed;
  if (holdReason) {
    // Pending: the signal is not recorded yet. Held: pending, or the stored
    // signal itself restricts (a revoked consent).
    const pending = result.outcome === "held";
    const held = pending || result.ageStatus?.restricted === true;
    for (const target of [req.session.user, body.user]) {
      if (target) { target.eligibilityReviewRequired = held; target.birthdayRequired = held; }
    }
    await persistSession(req);
    return res.status(201).json(pending ? { ...body, ageSignalPending: true } : body);
  }
  return res.status(201).json(body);
}

/**
 * POST /rora/main/auth/signup/complete-profile
 * Body: { signupToken, username, name?, birthDate, acceptedTerms, acceptedPrivacy }
 */
/** A sign-up's display name (#2840): null to proceed, or the refusal to send. */
export function signupNameRefusal(name) {
  if (typeof name !== "string" || !name.trim()) return null;
  const refused = displayNameRefusal(name.trim(), "main_display_name");
  if (refused) {
    logger.info({ context: "authOnboarding.signupName", refusal: refused.hit?.refusal ?? null, rule: refused.hit?.rule ?? null,
      status: refused.status }, "Display name refused at sign-up");
  }
  return refused;
}

export async function signupCompleteProfile(req, res) {
  try { await assertSignupEligibility(req, { token: req.body?.signupToken }); }
  catch (error) { return sendEligibilityError(error, res); }
  const { signupToken, username, name, birthDate, backerKey, acceptedTerms, acceptedPrivacy } = req.body;
  try { validateShownLegal(req.body); }
  catch (error) { return res.status(error.status || 400).json({ code: error.code, message: error.message }); }
  const birthday = validateBirthDate(birthDate);
  if (!birthday.valid) return res.status(400).json({ code: birthday.code, message: birthday.message });
  // PS-AGE-LEGAL-901: a 16-17 sign-up from a gated US state (or 428 to ask the state).
  const regionRefusal = signupRegionRefusal(req, { birthDate, ageSignal: req.body.ageSignal });
  if (regionRefusal) return res.status(regionRefusal.status).json(regionRefusal.body);

  if (!signupToken || !username) {
    return res.status(400).json({ message: "Token and username are required.", code: "missing_fields" });
  }
  // #2840 (owner, 25 Nov): the display name is public identity text: the
  // extreme list and level 2 (no density for a name), before anything is read
  // or written. The username keeps its own validation.
  const nameRefused = signupNameRefusal(name);
  if (nameRefused) return res.status(nameRefused.status).json(nameRefused.body);
  if (acceptedTerms !== true || acceptedPrivacy !== true) {
    return res.status(400).json({
      message: "Agree to the Terms of Service and acknowledge the Privacy Policy.",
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

    // Create user (held when its store age signal adds protection: PS-AGE-API-031)
    const ageHoldReason = signupAgeHoldReason(req.body.ageSignal, birthDate);
    let sessionUser;
    try {
      sessionUser = await createUserAndSetSession(req, {
        username: finalUsername,
        passwordHash: pending.password_hash,
        name: name || pending.name || null,
        email: pending.email,
        emailVerified: true,
        createdVia: "password",
        birthDate,
        backerBadgeGrant: backerClaim.grantValues,
        ageHoldReason,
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

    const ageSignalResult = await storeSignupAgeSignal(sessionUser.id, req.body.ageSignal, ageHoldReason, "authOnboarding.signupCompleteProfile.ageSignal");

    let legalPending = false;
    try {
      await persistLegalAcceptanceForUser(sessionUser.id, sessionUser, req.body, "signup_password");
    } catch (err) {
      legalPending = true;
      logger.error({ err, context: "authOnboarding.signupCompleteProfile" }, "Legal acceptance persistence failed; account stays gated");
    }

    // Clean up pending signup
    await authModel.deletePendingSignup(signupToken);

    return await finishSignupAfterAgeSignal(req, res, ageSignalResult, ageHoldReason, {
      message: legalPending ? "Account created. Review and confirm the legal documents to finish." : "Account created",
      legalPending,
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

    logger.error({ code: err?.code, context: "authOnboarding.signupCompleteProfile" }, "Signup profile completion failed");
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
    if (!isValidProvider(provider) || !String(providerUserId || "").trim()) {
      return res.redirect(appendQueryParams(errorUrl, { error: "oauth_profile_unavailable" }));
    }
    logger.info({
      context: "authOnboarding.handleOAuthCallback",
      trace,
      provider,
      intent: intent || "none",
      emailPresent: Boolean(email),
      sessionUserPresent: Boolean(req.session?.user?.id),
      debugRequested: oauthContext.debugRequested === true,
    }, "Processing OAuth callback");

    // 0a. A link started from the bundled app.
    //
    // Forks before EVERY account branch, including the connect fork below,
    // because none of them is right here: the app is the authenticated party
    // and this browser must stay anonymous. All that happens is that the
    // provider identity is proven and handed back on the request; no session is
    // created, no identity is looked up, and no row is written. The decision is
    // made later, by the app's own authenticated session, against the account
    // recorded when the attempt was created.
    //
    // Driven by the ATTEMPT record (server-side, via captureMobileTrialCallback)
    // and never by the query string, so a crafted ?intent cannot turn a sign-in
    // into a silent link.
    if (req.mobileTrialContext?.intent === "link") {
      req.mobileLinkProof = {
        provider, providerUserId, email: email || null,
        // 2.2.18 item 7: a Discord link carries its connector snapshot (identity, and the connections when the
        // attempt recorded the profile import) to the app's redemption, sealed in the link proof.
        ...(provider === "discord" && profile.connectorSnapshot ? { connectorSnapshot: profile.connectorSnapshot } : {}),
      };
      setOAuthTripwireSnapshot(req, {
        trace,
        provider,
        intent: "link",
        bucket: "mobile_link_proof",
        matchedBy: "none",
      });
      // captureMobileTrialCallback replaces this target with the app's callback;
      // the value only matters if that wrapper is somehow absent, in which case
      // an anonymous browser lands on a signed-out page, which is correct.
      return res.redirect(errorUrl);
    }

    // 0. Account linking. The connect flow shares this callback (see
    // normalizeOAuthIntent) and is a different operation from signing in, so it
    // forks before any of the login branches can regenerate the session.
    if (intent === "connect") {
      return await handleConnectCallback(req, res, profile, oauthContext);
    }

    // 1. Check if OAuth identity already exists -> login
    const existingIdentity = await authModel.findOAuthIdentity(provider, providerUserId);
    if (existingIdentity) {
      // Load user and set session
      const userRow = await identityModel.findUserByIdentifier(existingIdentity.user_id);
      if (userRow) {
        const { resolveDeactivationForLogin } = await import("./accountLifecycleService.js");
        try {
          const deactivation = await resolveDeactivationForLogin(userRow.id);
          if (deactivation) {
            return redirectWithSession(req, res, appendQueryParams(errorUrl, {
              oauth_error: "account_deactivated",
              reactivate_after: deactivation.reactivateAfter,
            }), "account_deactivated");
          }
        } catch (lifecycleError) {
          const code = String(lifecycleError?.code || "").toUpperCase();
          const message = String(lifecycleError?.message || "").toLowerCase();
          const migrationMissing = code === "42P01" || code === "PGRST205" || message.includes("account_deactivation_requests");
          if (!migrationMissing) throw lifecycleError;
          logger.warn({ err: lifecycleError, userId: userRow.id, context: "authOnboarding.deactivation" }, "Could not check OAuth account deactivation");
        }
        // PS-AGE-LEGAL-901: a 16-17 account signing in from a gated US state gets
        // no session; with no known state it declares one first (the second
        // factor decides again when 2FA is on).
        const regionDecision = await signInRegionDecision(req, userRow.id);
        if (regionDecision.outcome === "refused" || regionDecision.outcome === "unavailable") {
          return redirectWithSession(req, res, appendQueryParams(errorUrl, { error: regionDecision.body.code }), regionDecision.body.code);
        }
        const settingsRow = await settingsModel.getSettingsRow(userRow.id);
        if (regionDecision.outcome === "region_required" && !isTwoFactorEnabled(settingsRow?.settings)) {
          await beginRegionConfirmation(req, userRow.id, "oauth");
          return redirectWithSession(req, res, appendQueryParams(errorUrl, { error: "region_required" }), "region_required");
        }
        if (isTwoFactorEnabled(settingsRow?.settings)) {
          const { beginTwoFactorChallenge } = await import("./accountSecurityService.js");
          await beginTwoFactorChallenge(req, { userId: userRow.id, email: resolveEmail({ row: userRow }) });
          // The provider round trip itself succeeded and matched a real
          // identity; what is outstanding is the second factor. Recorded like
          // every other branch so a caller can tell "challenge issued" apart
          // from "provider failed", which otherwise look identical from
          // outside. It is NOT a success marker: no session user exists.
          setOAuthTripwireSnapshot(req, {
            trace,
            provider,
            intent,
            bucket: "existing_identity_two_factor",
            matchedBy: "oauth_identity",
            userId: userRow.id,
          });
          return redirectWithSession(req, res, appendQueryParams(errorUrl, {
            error: "oauth_two_factor_required",
            provider,
            ...(oauthContext.next ? { next: oauthContext.next } : {}),
          }), "existing_identity_two_factor");
        }
        // Apple re-issues a refresh token on every code exchange, so an
        // ordinary sign-in is the reliable moment to keep a current one.
        await keepAppleRevocationToken(userRow.id, provider, profile.providerRefreshToken);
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
        stampSessionDevice(req);
        // 2.2.19k S3: link the account to this device, after every gate above.
        // Not in the mobile handoff's system browser: that browser is not the
        // app's device; the app links the account when it redeems the handoff.
        if (!req.mobileTrialContext) {
          await prepareSessionDevice(req);
          await linkSignedInAccount(req, { userRow, via: "oauth" });
        }
        await authModel.updateLastLogin(userRow.id);

        // Opportunistic connector refresh. Signing in with Discord hands us a
        // fresh profile for free, so an already-linked connector picks up a new
        // avatar or display name without any background worker, stored tokens,
        // or refresh-token rotation to get wrong.
        //
        // Strictly best-effort and strictly non-creating — see
        // refreshDiscordConnectorOnSignIn for why both of those matter. A
        // failure here must never cost someone their sign-in.
        if (profile.connectorSnapshot) {
          try {
            const outcome = await refreshDiscordConnectorOnSignIn(userRow.id, profile.connectorSnapshot);
            // 2.2.18a: a new avatar hash is imported through admission (a no-op when the picture is current).
            if (outcome === "updated") void importDiscordAvatarForUser(userRow.id);
            if (outcome === "updated") {
              logger.info(
                { userId: userRow.id, provider, trace, context: "authOnboarding.connectorResync" },
                "Refreshed Discord connector from sign-in",
              );
            }
          } catch (resyncErr) {
            logger.error(
              { err: resyncErr, userId: userRow.id, provider, trace, context: "authOnboarding.connectorResync" },
              "Connector re-sync failed; sign-in continues",
            );
          }
        }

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

    // 2. A matching verified email proposes a link; the existing Rora password
    // (and second factor, when enabled) must prove ownership before any insert.
    if (email) {
      const existingUser = await identityModel.findUserByEmail(email.trim().toLowerCase());
      if (existingUser) {
        if (stageOAuthAccountLink(req, profile, existingUser)) {
          // Release 2.2.15: recorded like every other branch, so the app handoff can tell a staged link proposal
          // (which it now continues in the app, owner brief 4) apart from a failure. NOT a success marker: no
          // session user exists and nothing is linked until the account's password is confirmed.
          setOAuthTripwireSnapshot(req, {
            trace,
            provider,
            intent,
            bucket: "email_match_confirmation",
            matchedBy: "email",
            userId: existingUser.id,
          });
          return redirectWithSession(req, res, appendQueryParams(errorUrl, {
            error: "oauth_email_match_confirm_link",
            provider,
            ...(oauthContext.next ? { next: oauthContext.next } : {}),
          }), "email_match_confirmation");
        }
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

    // 2b. Someone who is ALREADY signed in has reached the signup branch —
    // usually a stale tab, or a "Continue with X" press from a second window.
    // Minting a pending signup here would offer them a second account, which is
    // never what they meant. Send them back to settings, where linking is a
    // deliberate action, and say so.
    // 2.2.19k S3: an explicit Create account (`intent=signup`) while signed in
    // is how a second account is added to this device ("Add account"), so it
    // continues to the ordinary pending signup; the session moves to the new
    // account only when its profile is completed. A login round trip that
    // found no account keeps this refusal.
    // 2.2.19n S3: `intent=add_account` ("Create or log into existing account") continues the same way.
    const signedInUserId = Number(req.session?.user?.id) || 0;
    if (signedInUserId > 0 && intent !== "signup" && intent !== "add_account") {
      setOAuthTripwireSnapshot(req, {
        trace,
        provider,
        intent,
        bucket: "already_signed_in_no_signup",
        matchedBy: "session",
        userId: signedInUserId,
      });
      return redirectWithSession(req, res, appendQueryParams(resolveConnectReturnTarget(), {
        error: "oauth_already_signed_in",
        provider,
        ...makeOAuthDebugParams(oauthContext, "already_signed_in_no_signup"),
      }), "already_signed_in_no_signup");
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

    // Release 2.2.16 (owner rule, 12 Nov: "Continue with Google/Apple/Discord" for someone with no account means they
    // want to sign up with it): a login AND a signup round trip with an unlinked identity (and no email match, above)
    // create the pending signup straight from the provider and go to profile setup. No Register landing, no second
    // round trip. The age check moves to profile setup for this path (oauthPendingSignupStatus/oauthCompleteProfile):
    // from the provider's birthday when it gave a complete one, else from the one entered there. The country gate,
    // the waitlist (above) and any live under-age rejection (of this session, or of this provider account) still
    // refuse BEFORE anything is kept.
    if (!countryGateDecision(req).allowed) {
      return redirectWithSession(req, res, appendQueryParams(errorUrl, { error: COUNTRY_NOT_AVAILABLE }), COUNTRY_NOT_AVAILABLE);
    }
    const sessionKey = eligibilityKey(req);
    const sessionDecision = await eligibilityModel.readDecision(sessionKey);
    // A round trip that carried no intent at all is not a sign-up request: as before, it only continues for a session
    // that already passed the birthday screen (it ends as the generic failure otherwise, as it always did).
    if (!["login", "signup", "add_account"].includes(intent) && sessionDecision?.state !== "eligible") {
      throw Object.assign(new Error("OAuth round trip without a sign-in intent"), { code: "eligibility_required" });
    }
    if (sessionDecision?.state === "rejected" || await providerIdentityRejected(provider, providerUserId)) {
      setOAuthTripwireSnapshot(req, { trace, provider, intent, bucket: "eligibility_rejected", matchedBy: "none" });
      return redirectWithSession(req, res, appendQueryParams(errorUrl, { error: "eligibility_review_required" }), "eligibility_review_required");
    }
    // A session that already passed the birthday screen (an older client screens first, and so does the app before
    // 2.2.16) keeps the 2.2.15 binding: the pending signup belongs to that decision, exactly as before.
    const screened = sessionDecision?.state === "eligible";
    const token = crypto.randomUUID();
    // The provider's birthday is kept only from Google while the operator switch is on, only when it is complete,
    // only on this new path, and only sealed to this row.
    const providerBirthDate = screened || provider !== "google" || !googleBirthdayEnabled() ? null : completeProviderBirthday(profile.birthday);
    let providerBirthDateEnc = null;
    try { providerBirthDateEnc = providerBirthDate ? sealProviderBirthday(token, providerBirthDate) : null; }
    catch (error) { logger.warn({ code: error?.code, context: "authOnboarding.providerBirthday" }, "Provider birthday could not be sealed; profile setup asks for it"); }
    const pending = await authModel.createPendingSignup({
      flow: "oauth",
      email: email || `${providerUserId}@${provider}.oauth`,
      provider,
      providerUserId,
      providerEmailVerified: !!emailVerified,
      emailVerified: !!emailVerified,
      name: name || null,
      token,
      ...(screened ? {} : { ownerKey: sessionKey, providerBirthDateEnc }),
    });

    if (screened && !await eligibilityModel.bindPending(sessionKey, pending.token)) {
      await authModel.deletePendingSignup(pending.token);
      return redirectWithSession(req, res, appendQueryParams(errorUrl, { error: "eligibility_review_required" }), "eligibility_review_required");
    }

    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      intent,
      bucket: "pending_signup_created",
      matchedBy: "none",
    });

    await persistSession(req);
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

// ─── Release 2.2.16: provider sign-up, the age check at profile setup ─────────────────────────────────────────────
const SIGNUP_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const httpFail = (status, code, message) => Object.assign(new Error(message), { status, code });

/**
 * The provider signup this session may finish, created before any age decision (the owner path, migration 52), or
 * null for every other pending signup (email, and provider signups bound to a screened decision as before 2.2.16),
 * which keep their unchanged checks. Refuses: another session's signup, an expired one, the country gate, and a live
 * under-age rejection of this session or of this provider account (the row is deleted then).
 */
async function ownedProviderSignup(req, token) {
  if (!SIGNUP_TOKEN.test(String(token || ""))) return null;
  const pending = await authModel.getPendingSignup(token);
  if (!pending || pending.flow !== "oauth" || !pending.owner_key) return null;
  if (!countryGateDecision(req).allowed) throw Object.assign(httpFail(403, COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE), { ok: false });
  if (new Date(pending.expires_at) < new Date()) throw httpFail(410, "token_expired", "Signup session has expired.");
  const key = eligibilityKey(req);
  if (pending.owner_key !== key) throw httpFail(403, "eligibility_session_required", "Return to the browser where you began registration.");
  const decision = await eligibilityModel.readDecision(key);
  if (decision?.state === "rejected" || await providerIdentityRejected(pending.provider, pending.provider_user_id)) {
    await authModel.deletePendingSignup(token);
    throw httpFail(403, "eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE);
  }
  let providerBirthDate = null;
  try { providerBirthDate = openProviderBirthday(token, pending.provider_birth_date_enc); }
  catch (error) { logger.warn({ code: error?.code, context: "authOnboarding.providerBirthday" }, "Provider birthday could not be opened; profile setup asks for it"); }
  return { pending, providerBirthDate };
}

/**
 * POST /rora/main/auth/oauth/pending-signup  Body: { signupToken }
 * Profile setup asks whether it still needs a birthday. The answer is `{ birthdayNeeded }` and nothing else: the
 * provider's birthday never leaves the server. When the provider supplied a complete one, the age decision is made
 * HERE, before the person types anything: under the minimum age the signup and every provider field are deleted at
 * once and the ordinary refusal comes back.
 */
export async function oauthPendingSignupStatus(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const token = req.body?.signupToken;
    const owned = await ownedProviderSignup(req, token);
    if (!owned) {
      // Every other signup keeps its 2.2.15 profile setup, which collects the birthday on the page.
      const pending = SIGNUP_TOKEN.test(String(token || "")) ? await authModel.getPendingSignup(token) : null;
      if (!pending || pending.flow !== "oauth") return res.status(404).json({ code: "token_not_found", message: "OAuth signup session not found." });
      if (new Date(pending.expires_at) < new Date()) return res.status(410).json({ code: "token_expired", message: "Signup session has expired." });
      return res.json({ birthdayNeeded: true });
    }
    if (owned.providerBirthDate && await decideProviderBirthday(req, token, owned.providerBirthDate)) return res.json({ birthdayNeeded: false });
    return res.json({ birthdayNeeded: true });
  } catch (error) { return sendEligibilityError(error, res); }
}

/**
 * POST /rora/main/auth/oauth/complete-profile
 * Body: { signupToken, username, name?, birthDate?, acceptedTerms, acceptedPrivacy }
 *
 * Release 2.2.16: `birthDate` is required unless the pending signup carries the provider's complete birthday. For a
 * provider signup created before any age decision, the age decision is made here first (decideProviderBirthday),
 * and the request then continues through the same checks as every other completion.
 */
export async function oauthCompleteProfile(req, res) {
  try {
    const owned = await ownedProviderSignup(req, req.body?.signupToken);
    if (owned) {
      const birthDate = owned.providerBirthDate || req.body?.birthDate;
      if (!await decideProviderBirthday(req, req.body.signupToken, birthDate)) {
        const invalid = validateBirthDate(birthDate);
        return res.status(400).json({ code: invalid.code, message: invalid.message });
      }
      // The provider's birthday stands in for one the person never typed; one they typed is left as it was.
      if (owned.providerBirthDate) req.body = { ...req.body, birthDate: owned.providerBirthDate };
    }
  } catch (error) { return sendEligibilityError(error, res); }
  try { await assertSignupEligibility(req, { token: req.body?.signupToken }); }
  catch (error) { return sendEligibilityError(error, res); }
  const { signupToken, username, name, birthDate, backerKey, acceptedTerms, acceptedPrivacy, next } = req.body;
  try { validateShownLegal(req.body); }
  catch (error) { return res.status(error.status || 400).json({ code: error.code, message: error.message }); }
  const birthday = validateBirthDate(birthDate);
  if (!birthday.valid) return res.status(400).json({ code: birthday.code, message: birthday.message });
  // PS-AGE-LEGAL-901: a 16-17 sign-up from a gated US state (or 428 to ask the state).
  const regionRefusal = signupRegionRefusal(req, { birthDate, ageSignal: req.body.ageSignal });
  if (regionRefusal) return res.status(regionRefusal.status).json(regionRefusal.body);

  if (!signupToken || !username) {
    return res.status(400).json({ message: "Token and username are required.", code: "missing_fields" });
  }
  // #2840 (owner, 25 Nov): the display name is public identity text: the
  // extreme list and level 2 (no density for a name), before anything is read
  // or written. The username keeps its own validation.
  const nameRefused = signupNameRefusal(name);
  if (nameRefused) return res.status(nameRefused.status).json(nameRefused.body);
  if (acceptedTerms !== true || acceptedPrivacy !== true) {
    return res.status(400).json({
      message: "Agree to the Terms of Service and acknowledge the Privacy Policy.",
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

    // Create user (held when its store age signal adds protection: PS-AGE-API-031)
    const ageHoldReason = signupAgeHoldReason(req.body.ageSignal, birthDate);
    let sessionUser;
    try {
      sessionUser = await createUserAndSetSession(req, {
        username: finalUsername,
        passwordHash,
        name: name || pending.name || null,
        email: pending.email,
        emailVerified: pending.email_verified || pending.provider_email_verified,
        createdVia: pending.provider,
        birthDate,
        backerBadgeGrant: backerClaim.grantValues,
        ageHoldReason,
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

    const ageSignalResult = await storeSignupAgeSignal(sessionUser.id, req.body.ageSignal, ageHoldReason, "authOnboarding.oauthCompleteProfile.ageSignal");

    let legalPending = false;
    try {
      await persistLegalAcceptanceForUser(sessionUser.id, sessionUser, req.body, "signup_oauth");
    } catch (err) {
      legalPending = true;
      logger.error({ err, context: "authOnboarding.oauthCompleteProfile" }, "Legal acceptance persistence failed; account stays gated");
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

    return await finishSignupAfterAgeSignal(req, res, ageSignalResult, ageHoldReason, {
      message: legalPending ? "Account created. Review and confirm the legal documents to finish." : "Account created",
      legalPending,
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

    logger.error({ code: err?.code, context: "authOnboarding.oauthCompleteProfile" }, "OAuth profile completion failed");
    return res.status(500).json({ message: "Internal server error." });
  }
}

// ═════════════════════════════════════════════════════════════════════
// 2.3  Account Linking (logged-in user connects a provider)
// ═════════════════════════════════════════════════════════════════════

/**
 * The provider-link decision, shared by every surface that can make one.
 *
 * Extracted from `handleConnectCallback` so the web redirect flow and the
 * bundled app's JSON flow reach the SAME verdicts from the same lookups. The
 * collision rules are the product's, not a transport's: pressing Connect twice
 * is not an error, an identity already held by someone else is never silently
 * taken, and `UNIQUE (user_id, provider)` is caught here so a race becomes a
 * sentence instead of a 500.
 *
 * It decides and writes. It does not redirect, render or touch a session — the
 * caller owns how the outcome is told, and `userId` is whoever the CALLER has
 * already authenticated. Nothing here trusts a provider round trip to say who
 * the account is.
 */
/**
 * Keep Apple's refresh token, because account deletion has to revoke it.
 *
 * Apple only. Google and Discord have no revocation obligation of this shape,
 * and holding a credential nothing will ever use is a liability, not a feature.
 * Best effort: the column's migration is pending shared-table review, so a
 * sign-in must never fail over it.
 */
async function keepAppleRevocationToken(userId, provider, refreshToken) {
  if (provider !== "apple" || !refreshToken) return;
  const { storeAppleRefreshToken } = await import("./appleRevocationService.js");
  await storeAppleRefreshToken(userId, refreshToken);
}

export const LINK_OUTCOMES = Object.freeze({
  SUCCESS: "connect_success",
  ALREADY_MINE: "connect_already_mine",
  TAKEN_BY_OTHER: "connect_taken_by_other_account",
  OTHER_OF_SAME_PROVIDER: "connect_other_account_of_same_provider",
  FAILED: "connect_error",
});

export async function linkProviderIdentity({
  userId,
  provider,
  providerUserId,
  email,
  connectorSnapshot = null,
  profileImport = false,
  providerRefreshToken = null,
  trace = "missing",
}) {
  const account = Number(userId) || 0;
  if (!account) return { outcome: LINK_OUTCOMES.FAILED, importResult: null };

  // Non-fatal by design: the link itself is durable once written. A failed
  // connector write must not undo a successful link over a display concern.
  const importConnector = async () => {
    if (!connectorSnapshot) return null;
    // 2.2.18 item 7: a plain Discord link (no import) still gives the owner's own connector a card: a minimal row,
    // written only when none exists, audience "self" (nobody else sees it until the owner changes it).
    if (!profileImport) {
      if (provider !== "discord") return null;
      try {
        const wrote = await ensureDiscordLinkConnector(account, connectorSnapshot);
        // 2.2.18a: the Discord picture, through admission (best-effort, after the link).
        if (wrote) void importDiscordAvatarForUser(account);
        return wrote ? "linked" : null;
      } catch (error) {
        logger.warn({ code: error?.code, context: "authOnboarding.link.connectorPlain", trace }, "Provider linked; the plain connector row could not be written");
        return null;
      }
    }
    try {
      await linkDiscordConnector(account, connectorSnapshot);
      // 2.2.18a: the Discord picture, through admission (best-effort, after the import).
      void importDiscordAvatarForUser(account);
      return connectorSnapshot.connectionsFetched === false ? "partial" : "saved";
    } catch (error) {
      logger.warn(
        { code: error?.code, context: "authOnboarding.link.connector", trace },
        "Provider linked; the profile connector row could not be written",
      );
      return null;
    }
  };

  try {
    const existing = await authModel.findOAuthIdentity(provider, providerUserId);

    // Already linked to THIS account. Report the true state, not a failure.
    if (existing && Number(existing.user_id) === account) {
      await keepAppleRevocationToken(account, provider, providerRefreshToken);
      return { outcome: LINK_OUTCOMES.ALREADY_MINE, importResult: await importConnector() };
    }
    // Linked to someone else. Never steal it, never imply fault.
    if (existing) {
      return { outcome: LINK_OUTCOMES.TAKEN_BY_OTHER, importResult: null };
    }
    // This account already holds a different identity from the same provider.
    const userExisting = await authModel.findOAuthIdentityByUserId(account, provider);
    if (userExisting) {
      return { outcome: LINK_OUTCOMES.OTHER_OF_SAME_PROVIDER, importResult: null };
    }

    await authModel.createOAuthIdentity({ userId: account, provider, providerUserId, email });
    await keepAppleRevocationToken(account, provider, providerRefreshToken);
    return { outcome: LINK_OUTCOMES.SUCCESS, importResult: await importConnector() };
  } catch (err) {
    // A race between the lookups and the insert lands here as a unique
    // violation. It is one of the two conflicts we already have copy for.
    const code = String(err?.code || "");
    const message = String(err?.message || "").toLowerCase();
    if (code === "23505" || message.includes("duplicate") || message.includes("unique")) {
      logger.warn(
        { err, context: `authOnboarding.link.${provider}`, trace, userId: account },
        "Provider link lost a race; resolving the conflict for the user",
      );
      try {
        const raced = await authModel.findOAuthIdentity(provider, providerUserId);
        if (raced && Number(raced.user_id) === account) {
          return { outcome: LINK_OUTCOMES.ALREADY_MINE, importResult: null };
        }
        if (raced) return { outcome: LINK_OUTCOMES.TAKEN_BY_OTHER, importResult: null };
      } catch { /* fall through to the same-provider conflict below */ }
      return { outcome: LINK_OUTCOMES.OTHER_OF_SAME_PROVIDER, importResult: null };
    }

    logger.error(
      { err, context: `authOnboarding.link.${provider}`, trace, userId: account },
      "Provider link failed",
    );
    return { outcome: LINK_OUTCOMES.FAILED, importResult: null };
  }
}

/**
 * Process account linking after an OAuth callback for a logged-in user.
 *
 * Reached from handleOAuthCallback when the stashed intent is `connect`.
 *
 * EVERY exit here is a redirect, never JSON. The browser is mid-navigation on
 * a provider redirect — a 409 body would render as raw JSON on a blank page
 * with no way back, which is exactly the kind of dead end that costs trust on
 * an auth surface. Each outcome carries a distinct code the settings screen
 * turns into a sentence; see AUTH_CONNECT_ERROR_COPY in SettingsPage.jsx.
 */
export async function handleConnectCallback(req, res, profile, oauthContext = {}) {
  const { provider, providerUserId, email } = profile;
  const trace = String(oauthContext.trace || req.query?.trace || "").trim() || "missing";
  const returnUrl = resolveConnectReturnTarget();
  const debugParams = makeOAuthDebugParams(oauthContext, "connect");

  let importResult = oauthContext.profileImport ? "unavailable" : null;
  const finish = (params, bucket) => {
    if (importResult) params = {...params, import_result: importResult};
    setOAuthTripwireSnapshot(req, {
      trace,
      provider,
      intent: "connect",
      bucket,
      userId: Number(req.session?.user?.id) || null,
    });
    return redirectWithSession(
      req,
      res,
      appendQueryParams(returnUrl, { provider, ...params, ...debugParams }),
      bucket,
    );
  };

  // The session has to survive the provider round trip for a link to mean
  // anything — the identity is being attached to whoever is signed in. If the
  // cookie did not come back, say that plainly instead of linking to nobody.
  const userId = Number(req.session?.user?.id) || 0;
  if (!userId) {
    const loginUrl = resolveFrontendRedirectTarget(process.env.OAUTH_REDIRECT_ERROR_URL, "/login");
    setOAuthTripwireSnapshot(req, { trace, provider, intent: "connect", bucket: "connect_session_lost" });
    return redirectWithSession(req, res, appendQueryParams(loginUrl, {
      error: "connect_session_lost",
      provider,
      ...debugParams,
    }), "connect_session_lost");
  }

  if (Number(oauthContext.initiatingUserId) !== userId) {
    return finish({ error: "oauth_state_mismatch" }, "connect_account_changed");
  }

  const result = await linkProviderIdentity({
    userId,
    provider,
    providerUserId,
    email,
    connectorSnapshot: profile.connectorSnapshot,
    profileImport: Boolean(oauthContext.profileImport),
    providerRefreshToken: profile.providerRefreshToken || null,
    trace,
  });
  if (result.importResult) importResult = result.importResult;

  switch (result.outcome) {
    case LINK_OUTCOMES.SUCCESS:
      return await finish({ connected: provider }, "connect_success");
    case LINK_OUTCOMES.ALREADY_MINE:
      return await finish({ connected: provider, already: "1" }, "connect_already_mine");
    case LINK_OUTCOMES.TAKEN_BY_OTHER:
      return await finish({ error: "connect_taken_by_other_account" }, "connect_taken_by_other_account");
    case LINK_OUTCOMES.OTHER_OF_SAME_PROVIDER:
      return await finish({ error: "connect_other_account_of_same_provider" }, "connect_other_account_of_same_provider");
    default:
      return await finish({ error: "connect_failed" }, "connect_error");
  }
}

// ═════════════════════════════════════════════════════════════════════
// Test surface
// ═════════════════════════════════════════════════════════════════════

/**
 * Internals the OAuth contract test needs to assert on directly.
 *
 * Exported as one namespaced object rather than as loose named exports so the
 * module's real API stays the handful of route handlers above — these are not
 * for production callers.
 */
export const __oauthTestables = {
  normalizeOAuthIntent,
  consumeOAuthIntent,
  resolveConnectReturnTarget,
};

// ═════════════════════════════════════════════════════════════════════
// 2.4  Disconnect a provider
// ═════════════════════════════════════════════════════════════════════

/**
 * POST /rora/main/auth/connect/:provider/disconnect
 * Body: { password }
 *
 * Until this existed there was NO way to unlink a provider — no route, no model
 * call, no UI. A mistaken link was permanent, and because
 * `UNIQUE (provider, provider_user_id)` is enforced, that provider account
 * could never be attached to the right Rora account either. Two accounts
 * broken, no self-service repair.
 *
 * The password check is the lockout guard, and it is load-bearing rather than
 * ceremonial. `rora.password` is NOT NULL and OAuth signup fills it with 32
 * random bytes the person never sees, so "does this account have a password?"
 * is true for everyone and proves nothing. Requiring them to TYPE it proves
 * they have a working second way in. Someone who signed up with Discord simply
 * cannot pass this — which is correct: they must set a password via
 * forgot-password first, and then they are safe to unlink.
 */
export async function disconnectProvider(req, res) {
  const userId = Number(req.session?.user?.id) || 0;
  const provider = String(req.params?.provider || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!userId) {
    return res.status(401).json({ message: "Please sign in first.", code: "not_authenticated" });
  }
  if (!isValidProvider(provider)) {
    return res.status(400).json({ message: "Unknown provider.", code: "invalid_provider" });
  }
  if (!password) {
    return res.status(400).json({
      message: "Enter your password to disconnect an account.",
      code: "password_required",
    });
  }

  const rl = await rateLimitKeyed({ key: `disconnect:${userId}`, windowSec: 15 * 60, limit: 10 });
  if (!rl.allowed) {
    return res.status(429).json({
      message: "Too many attempts. Try again in about 15 minutes.",
      code: "rate_limited",
    });
  }

  try {
    const user = await identityModel.findUserById(userId);
    if (!user) {
      return res.status(404).json({ message: "Account not found.", code: "account_not_found" });
    }

    const linked = await authModel.listOAuthProviders(userId);
    if (!linked.includes(provider)) {
      return res.status(409).json({
        message: `${describeProviders([provider])} isn't connected to this account.`,
        code: "provider_not_connected",
      });
    }

    const passwordOk = await bcrypt.compare(password, user.password);
    if (!passwordOk) {
      // The message has to carry the way out, because for anyone who signed up
      // through a provider this is not a typo — they have never had a password,
      // and no amount of retrying will produce one.
      const createdVia = String(user.created_via || "").trim().toLowerCase();
      const neverHadPassword = linked.includes(createdVia);
      return res.status(401).json({
        message: neverHadPassword
          ? `You signed up with ${describeProviders([createdVia])}, so you don't have a password yet. Set one with "Forgot password" first — that way you'll still have a way to sign in after disconnecting.`
          : "That password is incorrect. Try again, or reset your password.",
        code: neverHadPassword ? "password_never_set" : "invalid_password",
      });
    }

    const removed = await authModel.deleteOAuthIdentity(userId, provider);
    if (removed === 0) {
      return res.status(409).json({
        message: `${describeProviders([provider])} isn't connected to this account.`,
        code: "provider_not_connected",
      });
    }

    // The model removes the derived connector and identity atomically.
    logger.info({ userId, provider, context: "authOnboarding.disconnect" }, "Provider disconnected");
    return res.status(200).json({
      message: provider === "discord" ? "Discord link removed from Rora. To remove Discord app authorization, open Discord User Settings → Authorized Apps and deauthorize Rora." : `${describeProviders([provider])} disconnected. You can reconnect it any time.`,
      provider,
      remainingProviders: linked.filter((p) => p !== provider),
    });
  } catch (err) {
    logger.error({ err, userId, provider, context: "authOnboarding.disconnect" }, "Disconnect failed");
    return res.status(500).json({ message: "Couldn't disconnect that account. Try again.", code: "disconnect_failed" });
  }
}
