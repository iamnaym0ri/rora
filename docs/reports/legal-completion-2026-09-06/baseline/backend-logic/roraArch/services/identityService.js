import * as identityModel from "../models/identityModel.js";
import * as authOnboardingModel from "../models/authOnboardingModel.js";
import { describeProviders } from "../contracts/oauthContracts.js";
import * as blockModel from "../models/blockModel.js";
import * as socialModel from "../models/socialModel.js";
import {
  canViewAtVisibility,
  canViewUserProfile,
  getEffectiveProfileVisibility,
} from "../contracts/profileVisibility.js";
import { buildSessionUser } from "../contracts/sessionUser.js";
import { stampSessionDevice } from "../contracts/sessionDevice.js";
import { isTwoFactorEnabled } from "../contracts/twoFactor.js";
import { buildDefaults } from "../contracts/mainSettingsSchema.js";
import { validateUsername, validateEmail, validatePassword } from "../contracts/usernamePolicy.js";
import { buildNewAccountSettings, getProfileEnsureFields } from "../contracts/newAccountDefaults.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import { validateBackerClaim } from "../contracts/backerClaimCode.js";
import { isWaitlistOnly } from "../contracts/usernameReservation.js";
import * as settingsModel from "../models/settingsModel.js";
import bcrypt from "bcrypt";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { emitUpdatedProfile } from "./friendActivityService.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { moderateUserProfile } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import crypto from "crypto";
import * as authModel from "../models/authOnboardingModel.js";
import { sendVerificationEmail } from "./emailSender.js";
import { ensureStarterVerseMemberships } from "./starterVerseService.js";
import {
  normalizeUsernameSearchLimit,
  normalizeUsernameSearchQuery,
} from "../contracts/userSearchContract.js";

function isMissingProfileRowError(error) {
  const code = String(error?.code || "").trim().toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "PGRST116" || message.includes("0 rows");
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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === "object" &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

async function syncMainSettingsAccountSnapshot(userId, sessionUser) {
  if (!Number.isFinite(Number(userId)) || Number(userId) <= 0) return;

  try {
    const defaults = buildDefaults(sessionUser);
    const row = await settingsModel.getSettingsRow(userId);
    const existing = deepMerge(defaults, clone(row?.settings || {}));
    const nextSettings = {
      ...existing,
      account: {
        ...(existing.account || {}),
        username: sessionUser?.username || null,
        email: sessionUser?.email || null,
        name: sessionUser?.name || null,
      },
      settings_version: defaults.settings_version,
    };

    await settingsModel.upsertSettingsRow(userId, nextSettings);
  } catch (error) {
    logger.error(
      { err: error, userId, context: "syncMainSettingsAccountSnapshot" },
      "Failed to sync main settings account snapshot"
    );
  }
}

/**
 * Legacy register — kept as dev shortcut (bypasses email verification).
 * In production (NODE_ENV=production), returns 410 — use /auth/signup/* instead.
 */
export async function register(req, res) {
  if (process.env.NODE_ENV === "production") {
    return res.status(410).json({
      message: "Direct registration is disabled. Use /auth/signup/start for email verification flow.",
      code: "register_disabled",
    });
  }

  if (await isWaitlistOnly()) {
    return res.status(403).json({
      message: "New signups are paused. Join the waitlist to be notified when Rora reopens.",
      code: "signup_waitlist_only",
    });
  }

  const { username, password, email, name, backerKey } = req.body;

  if (!email || !password || !username) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  // ── Input validation ──
  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return res.status(400).json({ message: usernameCheck.message, code: usernameCheck.code });
  }

  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) {
    return res.status(400).json({ message: emailCheck.message, code: emailCheck.code });
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.valid) {
    return res.status(400).json({ message: passwordCheck.message, code: passwordCheck.code });
  }

  // ── Pre-flight duplicate checks (friendly errors before RPC) ──
  const normalizedEmail = email.trim().toLowerCase();

  const existByEmail = await identityModel.findUserByEmail(normalizedEmail);
  if (existByEmail) {
    return res.status(409).json({
      message: "An account already exists with this email. Please log in.",
      code: "email_taken",
    });
  }

  const existByUsername = await identityModel.findUserByUsername(username);
  if (existByUsername) {
    return res.status(409).json({
      message: "This username is already taken.",
      code: "username_taken",
    });
  }

  const backerClaim = await validateBackerClaim(backerKey);
  if (!backerClaim.ok) {
    const isServiceError = backerClaim.code === "backer_key_unavailable" || backerClaim.code === "claim_code_unavailable";
    return res.status(isServiceError ? 503 : 400).json({
      message: backerClaim.message,
      code: backerClaim.code,
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await identityModel.saveUser(username, hash, name, normalizedEmail);

    let userRow = result;
    if (backerClaim.grantValues) {
      userRow = await authModel.grantBackerBadge(result.id, backerClaim.grantValues);
      // Mark claim code as redeemed if this was a code-based claim
      if (backerClaim.claimRow) {
        const { finalizeDirectRedeem } = await import("../contracts/backerClaimCode.js");
        await finalizeDirectRedeem(backerClaim.claimRow.id, result.id);
      }
    }

    // ── Ensure profile defaults ──
    try {
      await identityModel.ensureProfileDefaults(result.id, getProfileEnsureFields());
    } catch (profileErr) {
      logger.error({ err: profileErr, context: 'register' }, 'Profile ensure failed');
      // Non-fatal — profile row was likely created by save_user RPC
    }

    // ── Persist settings row with defaults ──
    try {
      const settingsDefaults = buildNewAccountSettings({
        username: userRow.username,
        email: userRow.email,
        name: userRow.name || name || null,
      });
      await settingsModel.upsertSettingsRow(userRow.id, settingsDefaults);
    } catch (settingsErr) {
      logger.error({ err: settingsErr, context: 'register' }, 'Settings bootstrap failed');
      // Non-fatal — settings will be created on first read
    }

    await ensureStarterVerseMemberships(userRow);

    // ── Build full session (identical to login) ──
    const profile = await identityModel.findUserProfile(userRow.id);
    const sessionUser = buildSessionUser({ userRow, profileRow: profile || {} });

    req.session.user = sessionUser;
    req.session.lastActivity = Date.now();
    stampSessionDevice(req);

    return res.status(201).json({
      message: "Registration successful",
      user: sessionUser,
    });
  } catch (err) {
    // Catch DB unique constraint violations and return friendly errors
    const errMsg = String(err?.message || "").toLowerCase();
    const errCode = String(err?.code || "");

    if (errCode === "23505" || errMsg.includes("unique") || errMsg.includes("duplicate")) {
      if (errMsg.includes("username") || errMsg.includes("rora_username_lower_uniq")) {
        return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
      }
      if (errMsg.includes("email") || errMsg.includes("rora_email_lower_uniq")) {
        return res.status(409).json({ message: "An account already exists with this email.", code: "email_taken" });
      }
      return res.status(409).json({ message: "Account already exists.", code: "duplicate" });
    }

    if (Number(err?.status) === 409 && String(err?.code || "") === "backer_badge_cap_reached") {
      return res.status(409).json({ message: err.message, code: err.code });
    }

    logger.error({ err, details: err.details, hint: err.hint, context: 'register' }, 'Registration failed');
    return res.status(500).json({ message: "Internal server error." });
  }
}

/**
 * Build and establish a session. The ONE place a signed-in session is created
 * from a user row, so the password path and the two-factor path cannot drift
 * apart on session rotation, device stamping, or what the session carries.
 */
async function establishSession(req, { userRow, profileRow }) {
  const sessionUser = buildSessionUser({ userRow, profileRow: profileRow || {} });

  // Session rotation to prevent fixation attacks.
  await new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });

  req.session.user = sessionUser;
  req.session.lastActivity = Date.now();
  // Stamp a recognisable descriptor so the account-security surface can show
  // "Chrome on Windows" rather than a session id.
  stampSessionDevice(req);
  await persistSession(req);

  return sessionUser;
}

/**
 * Establish a session from a user id alone. Used by the two-factor verify
 * step, which has proved identity by code rather than by password.
 */
export async function establishSessionForUserId(req, userId) {
  const userRow = await identityModel.findUserByIdentifier(String(userId));
  if (!userRow) return null;

  let profileRow = null;
  try {
    profileRow = await identityModel.findUserProfile(userRow.id);
  } catch (error) {
    if (!isMissingProfileRowError(error)) throw error;
  }

  return establishSession(req, { userRow, profileRow });
}

export async function login(req, res) {
  const identifierInput = String(req.body?.identifier || "").trim();
  const passwordInput = String(req.body?.password || "");

  if (!identifierInput || !passwordInput) {
    return res.status(400).json({ message: "Identifier and password are required.", code: "missing_fields" });
  }

  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown")
    .split(",")[0]
    .trim() || "unknown";
  const loginKey = identifierInput.toLowerCase();

  // Two buckets, deliberately. The per-identifier one throttles guessing at a
  // single account; on its own it does nothing against someone sweeping a list
  // of addresses, because every new identifier opens a fresh budget. The per-IP
  // bucket is what actually costs an attacker something. Signup has had both
  // for a while (`signup:` + `signup_ip:`); login was the outlier.
  const loginRL = await rateLimitKeyed({
    key: `login:${loginKey}:${ip}`,
    windowSec: 15 * 60,
    limit: 10,
  });
  if (!loginRL.allowed) {
    return res.status(429).json({
      message: "Too many attempts for this account. Try again in about 15 minutes, or reset your password.",
      code: "rate_limited",
    });
  }

  // Generous enough that a shared office or carrier NAT never notices, tight
  // enough that sweeping a mailing list is not free.
  const loginIpRL = await rateLimitKeyed({
    key: `login_ip:${ip}`,
    windowSec: 15 * 60,
    limit: 40,
  });
  if (!loginIpRL.allowed) {
    return res.status(429).json({
      message: "Too many sign-in attempts from this network. Try again in about 15 minutes.",
      code: "rate_limited",
    });
  }

  try {
    const foundUser = await identityModel.findUserByIdentifier(identifierInput);
    if (!foundUser) {
      // The frontend puts this on the identifier field. Naming both likely
      // causes — a typo, or signing up a different way — is what stops someone
      // bouncing off this screen with no idea what to try.
      return res.status(404).json({
        message: identifierInput.includes("@")
          ? "We couldn't find an account with that email. Check the spelling, or you may have signed up with a different email or with Google or Discord."
          : "We couldn't find an account with that username. Check the spelling, or try signing in with your email instead.",
        code: "account_not_found",
      });
    }

    // NOTE: there is no `if (!foundUser.password)` branch any more. It used to
    // exist and could never fire — `rora.password` is NOT NULL, and OAuth
    // signup fills it with 32 random bytes the person never sees. So the one
    // group who genuinely cannot use a password — everyone who signed up with
    // Google or Discord — fell through to "Invalid credentials" for a password
    // they never had. That is the single most confusing answer this endpoint
    // could give, and it was the only one it gave them.
    const match = await bcrypt.compare(passwordInput, foundUser.password);
    if (!match) {
      const oauthProviders = await authOnboardingModel.listOAuthProviders(foundUser.id).catch(() => []);
      const createdVia = String(foundUser.created_via || "").trim().toLowerCase();

      // Only when the account was CREATED through a provider is it certain the
      // stored hash is the random one. Someone who signed up with a password
      // and later linked Google does have a real password, and telling them to
      // "use Google instead" would be wrong.
      if (oauthProviders.length > 0 && oauthProviders.includes(createdVia)) {
        return res.status(400).json({
          message: `This account signs in with ${describeProviders(oauthProviders)}. Use the ${describeProviders(oauthProviders)} button below — or reset your password if you'd rather sign in with one.`,
          code: "password_login_unavailable",
          providers: oauthProviders,
        });
      }

      return res.status(401).json({
        message: oauthProviders.length > 0
          ? `Incorrect password. You can also sign in with ${describeProviders(oauthProviders)}, or reset your password.`
          : "Incorrect password. Try again, or reset your password.",
        code: "invalid_credentials",
        ...(oauthProviders.length > 0 ? { providers: oauthProviders } : {}),
      });
    }

    // ── Ban / suspension check ──────────────────────────────────
    const { data: modState } = await supabase
      .from("moderation_subject_state")
      .select("visibility_state, metadata")
      .eq("subject_type", "user_profile")
      .eq("subject_id", String(foundUser.id))
      .maybeSingle();

    if (modState && modState.visibility_state === "removed") {
      const meta = modState.metadata || {};
      if (meta.ban_type === "suspension" && meta.suspended_until) {
        const expiresAt = new Date(meta.suspended_until);
        if (expiresAt > new Date()) {
          return res.status(403).json({
            message: "Your account has been suspended.",
            code: "account_suspended",
            suspended_until: meta.suspended_until,
            appeal_eligible: true,
          });
        }
        // Suspension expired — auto-lift and allow login
        await supabase
          .from("moderation_subject_state")
          .update({
            visibility_state: "visible",
            decision_state: "clean",
            metadata: { ...meta, ban_type: "expired", lifted_at: new Date().toISOString() },
            updated_at: new Date().toISOString(),
          })
          .eq("subject_type", "user_profile")
          .eq("subject_id", String(foundUser.id));
      } else {
        // Permanent ban — no appeal
        return res.status(403).json({
          message: "Your account has been permanently banned.",
          code: "account_banned",
          appeal_eligible: false,
        });
      }
    }

    let profile = null;
    try {
      profile = await identityModel.findUserProfile(foundUser.id);
    } catch (error) {
      if (!isMissingProfileRowError(error)) throw error;
      logger.warn(
        { userId: foundUser.id, context: "login" },
        "Login continuing with default profile data because user profile row is missing"
      );
    }
    // Check voluntary dormancy before creating a session or sending a 2FA
    // challenge. The first login after the selected window restores the exact
    // previous Verse states and notifies their members.
    try {
      const { resolveDeactivationForLogin } = await import("./accountLifecycleService.js");
      const deactivation = await resolveDeactivationForLogin(foundUser.id);
      if (deactivation) {
        return res.status(423).json({
          message: `This account is dormant until ${new Date(deactivation.reactivateAfter).toLocaleDateString()}.`,
          code: "account_deactivated",
          reactivateAfter: deactivation.reactivateAfter,
        });
      }
    } catch (error) {
      // During a staged deploy the lifecycle migration may not exist yet. Do
      // not turn that rollout mismatch into a platform-wide login outage.
      logger.warn(
        { err: error, userId: foundUser.id, context: "login.deactivation" },
        "Could not check account deactivation"
      );
      const code = String(error?.code || "").toUpperCase();
      const message = String(error?.message || "").toLowerCase();
      const migrationMissing = code === "42P01" || code === "PGRST205" || message.includes("account_deactivation_requests");
      if (!migrationMissing) {
        return res.status(503).json({
          message: "We could not verify your account state. Try again shortly.",
          code: "account_state_unavailable",
        });
      }
    }
    // ── Second factor ──
    // A correct password is no longer a session when 2FA is on. The challenge
    // lives in the session; no `user` is set until the code is verified.
    const settingsRow = await settingsModel.getSettingsRow(foundUser.id);
    if (isTwoFactorEnabled(settingsRow?.settings)) {
      const { beginTwoFactorChallenge } = await import("./accountSecurityService.js");
      try {
        await beginTwoFactorChallenge(req, { userId: foundUser.id, email: foundUser.email });
        await persistSession(req);
      } catch (challengeError) {
        logger.error(
          { err: challengeError, userId: foundUser.id, context: "login.twoFactor" },
          "Could not start the two-factor challenge",
        );
        return res.status(503).json({
          message: "Could not send your sign-in code. Try again shortly.",
          code: "two_factor_unavailable",
        });
      }

      return res.status(200).json({
        message: "Enter the code we emailed you.",
        twoFactorRequired: true,
        successful: false,
      });
    }

    const sessionUser = await establishSession(req, { userRow: foundUser, profileRow: profile });

    // A dormant account can still sign in — that is the ONLY way to cancel a
    // deletion. Surfacing the hold here means the client can lead with "your
    // account is scheduled for deletion" rather than behaving normally right up
    // until the day it vanishes.
    let pendingDeletion = null;
    try {
      const { findPendingRequest } = await import("../models/accountDeletionModel.js");
      const pending = await findPendingRequest(foundUser.id);
      if (pending) {
        const { daysRemaining } = await import("../contracts/accountDeletion.js");
        pendingDeletion = {
          purgeAfter: pending.purge_after,
          daysRemaining: daysRemaining(pending.purge_after),
        };
      }
    } catch (error) {
      // The deletion table may not exist yet in an environment where the
      // migration has not been applied. A login must not fail over that.
      logger.warn({ err: error, context: "login.pendingDeletion" }, "Could not check deletion hold");
    }

    return res.status(200).json({
      message: "Login Successful",
      user: sessionUser,
      successful: true,
      ...(pendingDeletion ? { pendingDeletion } : {}),
    });
  } catch (err) {
    logger.error({ err, context: 'login' }, 'Login failed');
    return res.status(500).json({ message: "Unable to process login right now.", code: "login_unavailable" });
  }
}

export async function createSubaccount(req, res) {
  if (String(process.env.NODE_ENV || "").trim().toLowerCase() === "production") {
    return res.status(410).json({
      message: "Legacy subaccount bootstrap endpoint is disabled in production.",
      code: "legacy_endpoint_disabled",
    });
  }

  const { user, verseType } = req.body || {};
  if (!user || !verseType) {
    return res.status(400).json({ message: "Missing user or verse type.", code: "missing_fields" });
  }

  try {
    const create = await identityModel.subAccCreation(user, verseType);
    if (!create) {
      return res.status(401).json({ message: "Sub account creation failed.", code: "subaccount_create_failed" });
    }

    return res
      .status(200)
      .json({ message: "Sub account created!", succesful: true });
  } catch (err) {
    logger.error({ err, context: 'createSubaccount' }, 'Failed to create subaccount');
    return res.status(500).json({ message: "Unable to create subaccount.", code: "subaccount_create_unavailable" });
  }
}

function bodyHasField(body, key) {
  return Object.prototype.hasOwnProperty.call(body || {}, key);
}

function trimOrNull(value) {
  const next = String(value || "").trim();
  return next ? next : null;
}

export async function updateProfile(req, res) {
  const authedUserId = Number(req.session?.user?.id);
  if (!Number.isFinite(authedUserId) || authedUserId <= 0) {
    return res.status(401).json({ message: "Unauthorized", code: "unauthorized" });
  }

  const userPayload = req.body?.user;
  let payloadUserId = null;
  if (userPayload && typeof userPayload === "object") {
    payloadUserId = Number(userPayload.id);
  } else if (typeof userPayload === "string") {
    try {
      const parsed = JSON.parse(userPayload);
      payloadUserId = Number(parsed?.id);
    } catch {
      // Keep legacy body shape acceptance; ignore invalid payload data.
      payloadUserId = null;
    }
  }

  if (Number.isFinite(payloadUserId) && payloadUserId > 0 && payloadUserId !== authedUserId) {
    return res.status(403).json({
      message: "You can only update your own profile.",
      code: "forbidden_profile_update",
    });
  }

  const bio = req.body.bio;

  const profile = await identityModel.findUserProfile(authedUserId);
  if (!profile) {
    return res.status(404).json({ message: "Profile not found.", code: "profile_not_found" });
  }

  let pfpUrl = profile.profile_picture;
  let bannerUrl = profile.banner_picture;
  let backgroundUrl = profile.background_image;

  if (bodyHasField(req.body, "pfpUrl")) {
    pfpUrl = trimOrNull(req.body.pfpUrl);
  }
  if (bodyHasField(req.body, "bannerUrl")) {
    bannerUrl = trimOrNull(req.body.bannerUrl);
  }
  if (bodyHasField(req.body, "backgroundUrl")) {
    backgroundUrl = trimOrNull(req.body.backgroundUrl);
  }

  const pfpFile = req.files?.pfp?.[0];
  const bannerFile = req.files?.banner?.[0];
  const backgroundFile = req.files?.background?.[0];

  if (pfpFile) {
    const up = await uploadToBucket({ file: pfpFile, folder: `users/${authedUserId}/pfp` });
    pfpUrl = up.publicUrl;
  }

  if (bannerFile) {
    const up = await uploadToBucket({ file: bannerFile, folder: `users/${authedUserId}/banner` });
    bannerUrl = up.publicUrl;
  }

  if (backgroundFile) {
    const up = await uploadToBucket({ file: backgroundFile, folder: `users/${authedUserId}/background` });
    backgroundUrl = up.publicUrl;
  }

  const updateBio = bio ? bio : profile.bio;

  const update = await identityModel.editUserProfile(updateBio, pfpUrl, bannerUrl, backgroundUrl, authedUserId);

  if (!update) {
    return res.status(401).json({ message: "Profile Update Proccess Failed❌" });
  }

  req.session.user = {
    ...req.session.user,
    bio: updateBio,
    pfp: pfpUrl,
    banner: bannerUrl,
    backgroundImage: backgroundUrl,
  };

  // Fire-and-forget: moderation check on profile content
  moderateUserProfile({
    userId: authedUserId,
    textPayload: [req.session.user.username, updateBio].filter(Boolean).join(" "),
    mediaPayload: [pfpUrl, bannerUrl, backgroundUrl].filter(Boolean),
    metadataSnapshot: { bio: updateBio, pfp: pfpUrl, banner: bannerUrl, background: backgroundUrl },
  }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

  // Fire-and-forget: fan-out profile update to friends
  const changedFields = [];
  if (pfpFile || pfpUrl !== profile.profile_picture) changedFields.push("pfp");
  if (bannerFile || bannerUrl !== profile.banner_picture) changedFields.push("banner");
  if (backgroundFile || backgroundUrl !== profile.background_image) changedFields.push("background");
  if (bio && bio !== profile.bio) changedFields.push("bio");
  if (changedFields.length > 0) {
    emitUpdatedProfile(authedUserId, changedFields);
  }

  return res.status(200).json({ message: "Profile Succesfully Updated✨", succesful: true });
}

const USERNAME_COOLDOWN_DAYS = 7;

export async function changeUsername(req, res) {
  const userId = Number(req.session?.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(401).json({ message: "Unauthorized", code: "unauthorized" });
  }

  const newUsername = String(req.body?.username || "").trim();
  const validation = validateUsername(newUsername);
  if (!validation.valid) {
    return res.status(400).json({ message: validation.message, code: validation.code });
  }

  const current = await identityModel.getUsernameChangedAt(userId);
  if (!current) {
    return res.status(404).json({ message: "Account not found.", code: "account_not_found" });
  }

  if (current.username?.toLowerCase() === newUsername.toLowerCase()) {
    return res.status(400).json({ message: "That is already your username.", code: "same_username" });
  }

  if (current.username_changed_at) {
    const lastChanged = new Date(current.username_changed_at);
    const cooldownEnd = new Date(lastChanged.getTime() + USERNAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
    if (new Date() < cooldownEnd) {
      const daysLeft = Math.ceil((cooldownEnd - new Date()) / (24 * 60 * 60 * 1000));
      return res.status(429).json({
        message: `You can change your username again in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
        code: "username_cooldown",
        cooldownEndsAt: cooldownEnd.toISOString(),
        daysLeft,
      });
    }
  }

  const taken = await identityModel.isUsernameTaken(newUsername, userId);
  if (taken) {
    return res.status(409).json({ message: "That username is already taken.", code: "username_taken" });
  }

  const updated = await identityModel.updateUsername(userId, newUsername);
  req.session.user = { ...req.session.user, username: updated.username };
  await syncMainSettingsAccountSnapshot(userId, req.session.user);
  await persistSession(req);

  return res.json({
    message: "Username updated successfully.",
    username: updated.username,
    usernameChangedAt: updated.username_changed_at,
  });
}

export async function getUsernameCooldown(req, res) {
  const userId = Number(req.session?.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const row = await identityModel.getUsernameChangedAt(userId);
  if (!row?.username_changed_at) {
    return res.json({ canChange: true, daysLeft: 0, cooldownEndsAt: null });
  }

  const lastChanged = new Date(row.username_changed_at);
  const cooldownEnd = new Date(lastChanged.getTime() + USERNAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
  const now = new Date();

  if (now >= cooldownEnd) {
    return res.json({ canChange: true, daysLeft: 0, cooldownEndsAt: cooldownEnd.toISOString() });
  }

  const daysLeft = Math.ceil((cooldownEnd - now) / (24 * 60 * 60 * 1000));
  return res.json({ canChange: false, daysLeft, cooldownEndsAt: cooldownEnd.toISOString() });
}

// ─── Email Change (with verification) ────────────────────────────────

const EMAIL_CHANGE_PURPOSE = "email_change";

function generateCode() {
  return String(crypto.randomInt(100000, 999999));
}

function hashCode(code) {
  return crypto.createHash("sha256").update(code).digest("hex");
}

/**
 * Step 1: User requests an email change. We send a verification code to the NEW email.
 */
export async function requestEmailChange(req, res) {
  const userId = Number(req.session?.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const newEmail = String(req.body?.email || "").trim().toLowerCase();
  const validation = validateEmail(newEmail);
  if (!validation.valid) {
    return res.status(400).json({ message: validation.message, code: validation.code });
  }

  const currentEmail = String(req.session?.user?.email || "").trim().toLowerCase();
  if (newEmail === currentEmail) {
    return res.status(400).json({ message: "That is already your email.", code: "same_email" });
  }

  // Check if email is already used by another account
  const existing = await identityModel.findUser(newEmail);
  if (existing) {
    return res.status(409).json({ message: "That email is already in use.", code: "email_taken" });
  }

  // Rate limit: 5 per 15 min per user
  const { allowed } = await rateLimitKeyed({ key: `email_change:${userId}`, windowSec: 900, limit: 5 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many requests. Try again later." });
  }

  const code = generateCode();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await authModel.expireActiveVerificationCodes(newEmail, EMAIL_CHANGE_PURPOSE);
  await authModel.createVerificationCode({
    email: newEmail,
    purpose: EMAIL_CHANGE_PURPOSE,
    codeHash,
    expiresAt,
  });

  await sendVerificationEmail({ to: newEmail, code, purpose: EMAIL_CHANGE_PURPOSE });

  return res.json({ message: "Verification code sent to your new email." });
}

/**
 * Step 2: User submits the 6-digit code. We verify and update the email.
 */
export async function confirmEmailChange(req, res) {
  const userId = Number(req.session?.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const newEmail = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();

  if (!newEmail || !code || code.length !== 6) {
    return res.status(400).json({ message: "Email and 6-digit code are required." });
  }

  // Rate limit: 10 per 15 min per user
  const { allowed } = await rateLimitKeyed({ key: `email_confirm:${userId}`, windowSec: 900, limit: 10 });
  if (!allowed) {
    return res.status(429).json({ message: "Too many attempts. Try again later." });
  }

  const activeCode = await authModel.getActiveVerificationCode(newEmail, EMAIL_CHANGE_PURPOSE);
  if (!activeCode) {
    return res.status(400).json({ message: "No active verification code. Request a new one.", code: "code_expired" });
  }

  if (new Date(activeCode.expires_at) < new Date()) {
    return res.status(400).json({ message: "Verification code expired. Request a new one.", code: "code_expired" });
  }

  const updated = await authModel.incrementAndGetVerification(activeCode.id);
  if (updated.attempts > (updated.max_attempts || 8)) {
    return res.status(429).json({ message: "Too many failed attempts. Request a new code." });
  }

  const submittedHash = hashCode(code);
  if (submittedHash !== activeCode.code_hash) {
    return res.status(400).json({ message: "Invalid verification code.", code: "invalid_code" });
  }

  // Double-check email isn't taken (race condition guard)
  const existing = await identityModel.findUser(newEmail);
  if (existing && existing.id !== userId) {
    return res.status(409).json({ message: "That email is already in use.", code: "email_taken" });
  }

  await authModel.consumeVerificationCode(activeCode.id);

  // Update email in rora table
  const { error } = await identityModel.updateEmail(userId, newEmail);
  if (error) {
    logger.error({ err: error, context: "confirmEmailChange" }, "Failed to update email");
    return res.status(500).json({ message: "Failed to update email." });
  }

  req.session.user = { ...req.session.user, email: newEmail };
  await syncMainSettingsAccountSnapshot(userId, req.session.user);
  await persistSession(req);

  return res.json({ message: "Email updated successfully.", email: newEmail });
}

export async function getFullUserByIdentifier(identifier) {
  const user = await identityModel.findUserByIdentifier(identifier);
  if (!user) return null;

  let profile = null;
  try {
    profile = await identityModel.findUserProfile(user.id);
  } catch (error) {
    if (!isMissingProfileRowError(error)) throw error;
  }
  // Visibility has two stores — the Settings page writes `rora_main_settings`,
  // the profile row carries a legacy fallback that is empty on every live row.
  // The resolver owns that precedence; reading the profile row alone reported
  // "public" for a user who had chosen otherwise in Settings.
  const profileVisibility = await getEffectiveProfileVisibility(
    user.id,
    profile?.privacy_settings || {},
  );

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
    pfp: resolveProfilePicture(profile.profile_picture),
    banner: profile.banner_picture,
    bio: profile.bio,
    profileVisibility,
    isPrivate: profileVisibility === "private",
  };
}

function isPendingFriendRequestStatus(status) {
  const value = String(status || "").toLowerCase();
  if (!value) return true;
  return !["accepted", "rejected", "removed"].includes(value);
}

function normalizeRequestState(outgoingPending, incomingPending) {
  if (outgoingPending) return "outgoing_pending";
  if (incomingPending) return "incoming_pending";
  return "none";
}

async function getRelationshipContext(viewerId, targetUserId) {
  if (!viewerId || !targetUserId || Number(viewerId) === Number(targetUserId)) {
    return { isFriend: false, requestState: "none" };
  }

  try {
    const [friendRows, outgoingRows, incomingRows] = await Promise.all([
      socialModel.myFriends(viewerId),
      socialModel.prevFriendReqst(targetUserId, viewerId),
      socialModel.prevFriendReqst(targetUserId, viewerId, true),
    ]);

    const isFriend = (friendRows || []).some((row) => Number(row?.friend_id) === Number(targetUserId));
    if (isFriend) {
      return { isFriend: true, requestState: "none" };
    }

    const outgoingPending = (outgoingRows || []).some((row) => (
      String(row?.type || "").toLowerCase() === "friend_request"
      && isPendingFriendRequestStatus(row?.friend_status)
    ));
    const incomingPending = (incomingRows || []).some((row) => (
      String(row?.type || "").toLowerCase() === "friend_request"
      && isPendingFriendRequestStatus(row?.friend_status)
    ));

    return {
      isFriend: false,
      requestState: normalizeRequestState(outgoingPending, incomingPending),
    };
  } catch {
    return { isFriend: false, requestState: "none" };
  }
}

export async function searchUsers(req, res) {
  const viewerId = Number(req.user?.id);
  if (!Number.isInteger(viewerId) || viewerId <= 0) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const query = normalizeUsernameSearchQuery(req.query?.q);
  const limit = normalizeUsernameSearchLimit(req.query?.limit);
  if (!query) {
    return res.status(200).json({ message: "Users fetched", users: [] });
  }

  try {
    const candidates = await identityModel.searchUsersByUsername(query, { limit });
    const { listActiveDeactivatedUserIds } = await import("../models/accountLifecycleModel.js");
    let dormantIds = [];
    try {
      dormantIds = await listActiveDeactivatedUserIds(candidates.map((candidate) => candidate.id));
    } catch (lifecycleError) {
      const code = String(lifecycleError?.code || "").toUpperCase();
      const message = String(lifecycleError?.message || "").toLowerCase();
      if (code !== "42P01" && code !== "PGRST205" && !message.includes("account_deactivation_requests")) {
        throw lifecycleError;
      }
    }

    let blockedIds;
    try {
      blockedIds = new Set(await blockModel.getBidirectionalBlockedIds(viewerId));
    } catch (error) {
      logger.warn(
        { err: error, context: "identity.searchUsers.blockVisibility" },
        "User search block visibility check failed"
      );
      return res.status(200).json({ message: "Users fetched", users: [] });
    }

    const dormantSet = new Set(dormantIds);
    const visibleCandidates = candidates.filter((candidate) => (
      !blockedIds.has(Number(candidate.id)) && !dormantSet.has(Number(candidate.id))
    ));
    let relationshipRows = { friends: [], outgoingRequests: [], incomingRequests: [] };
    try {
      relationshipRows = await socialModel.getRelationshipRows(
        viewerId,
        visibleCandidates.map((candidate) => candidate.id)
      );
    } catch (error) {
      logger.warn(
        { err: error, context: "identity.searchUsers.relationships" },
        "User search relationship lookup failed"
      );
    }

    const friendIds = new Set(
      (relationshipRows.friends || []).map((row) => Number(row.friend_id))
    );
    const outgoingPendingIds = new Set(
      (relationshipRows.outgoingRequests || [])
        .filter((row) => isPendingFriendRequestStatus(row.friend_status))
        .map((row) => Number(row.user_id))
    );
    const incomingPendingIds = new Set(
      (relationshipRows.incomingRequests || [])
        .filter((row) => isPendingFriendRequestStatus(row.friend_status))
        .map((row) => Number(row.sender_id))
    );

    const users = visibleCandidates.map((candidate) => {
      const candidateId = Number(candidate.id);
      const isSelf = candidateId === viewerId;
      const isFriend = friendIds.has(candidateId);
      const profileVisibility = candidate.profileVisibility || "public";
      const requestState = isSelf
        ? "none"
        : normalizeRequestState(
            outgoingPendingIds.has(candidateId),
            incomingPendingIds.has(candidateId)
          );
      return {
        id: candidateId,
        username: candidate.username || null,
        name: candidate.name || null,
        pfp: resolveProfilePicture(candidate.pfp),
        profileVisibility,
        isPrivate: candidate.isPrivate === true,
        isFriend,
        requestState,
        canOpenProfile: canViewAtVisibility({ visibility: profileVisibility, isSelf, isFriend }),
        redacted: false,
      };
    });

    return res.status(200).json({ message: "Users fetched", users });
  } catch (error) {
    logger.error({ err: error, context: "identity.searchUsers" }, "Failed to search users");
    return res.status(500).json({ message: "Failed to search users" });
  }
}

export async function searchUser(req, res) {
  const viewerId = req.user?.id;
  const identifier = req.body.identifier || req.body.username || req.body.id || req.body.email;

  const fullUser = await getFullUserByIdentifier(identifier);
  if (!fullUser) {
    return res.status(404).json({ message: "User Not Found" });
  }

  // Block check: if blocked, return as not found
  if (viewerId && viewerId !== fullUser.id) {
    try {
      const blocked = await blockModel.isBlocked(viewerId, fullUser.id);
      if (blocked) {
        return res.status(404).json({ message: "User Not Found" });
      }
    } catch {
      // Fail-closed: if block check fails, hide the user
      return res.status(404).json({ message: "User Not Found" });
    }
  }

  const relationship = await getRelationshipContext(viewerId, fullUser.id);

  let visibility = String(fullUser?.profileVisibility || "public").toLowerCase();
  let canOpenProfile = true;

  if (viewerId && viewerId !== fullUser.id) {
    try {
      const visibilityResult = await canViewUserProfile(viewerId, fullUser.id);
      visibility = String(visibilityResult?.visibility || visibility || "public").toLowerCase();
      canOpenProfile = visibilityResult?.allowed !== false;
    } catch {
      // Fail-closed: deny profile access if visibility check fails
      canOpenProfile = false;
    }
  }

  const isSelf = viewerId && Number(viewerId) === Number(fullUser.id);
  const isFriend = !!relationship?.isFriend;
  const isPrivate = visibility !== "public";
  const requestState = isSelf ? "none" : String(relationship?.requestState || "none");
  const payload = {
    ...fullUser,
    profileVisibility: visibility,
    isPrivate,
    isFriend,
    requestState,
    canOpenProfile: !!isSelf || !!canOpenProfile,
    redacted: false,
  };

  return res.status(200).json({ message: "Full User Found!", fUser: payload });
}
