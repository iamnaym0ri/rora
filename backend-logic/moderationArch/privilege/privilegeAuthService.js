/**
 * Privilege Auth Service
 *
 * Authentication flow for the hidden portal:
 * - Credential validation (username + password + TOTP)
 * - IP allowlist enforcement for Root/Admin
 * - Session creation with high-entropy tokens
 * - Rate limiting by IP and username
 * - Step-up re-authentication for destructive Root actions
 */

import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import * as accountModel from "./privilegeAccountModel.js";
import * as auditService from "./privilegeAuditService.js";
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed, resetRateLimitKey } from "../../shared/rateLimit.js";
import {
  SESSION_LIMITS,
  AUTH_RATE_LIMIT,
  PRIV_ACCOUNT_STATUSES,
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  PRIVILEGE_TIERS,
} from "../shared/contracts.js";

// ─── Shared-state Rate Limiting ─────────────────────────────────────
//
// Keyed on IP and username. Redis-backed when REDIS_URL is set; falls back
// to a process-local store via shared/rateLimit.js. Successful logins reset
// both counters so a legitimate session doesn't burn through the failure
// budget. Account lockout (suspension) triggers when the username counter
// is exhausted — mirroring the old "Nth failure suspends" behavior, now
// cluster-safe.

const AUTH_WINDOW_SEC = Math.max(1, Math.floor(AUTH_RATE_LIMIT.windowMs / 1000));
const AUTH_LIMIT = AUTH_RATE_LIMIT.maxAttempts;

function ipRateKey(ip) {
  return `priv:auth:ip:${ip || "unknown"}`;
}

function userRateKey(username) {
  return `priv:auth:user:${String(username || "").toLowerCase()}`;
}

// The worker uses this existing account only for case attribution. The same
// operator-owned ID must be configured on the API before it is used by a worker.
// It conveys no interactive portal authority, including through older sessions.
export function isSafetySystemActor(accountId) {
  const configured = String(process.env.RORA_SAFETY_SYSTEM_ACTOR_ID || '').trim().toLowerCase();
  return Boolean(configured && String(accountId || '').toLowerCase() === configured);
}

// ─── Session Token Management ───────────────────────────────────────

function generateSessionToken() {
  return crypto.randomBytes(48).toString("base64url");
}

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// ─── Authentication ─────────────────────────────────────────────────

/**
 * Authenticate a privileged user.
 * Returns { session, account } on success or throws with status code.
 *
 * @param {string} username
 * @param {string} password
 * @param {string} totpCode
 * @param {string} ipAddress
 * @param {string} userAgent
 */
export async function authenticate({ username, password, totpCode, ipAddress, userAgent }) {
  const logLoginFailed = async (reason, accountId = null) => {
    await auditService.recordAuditEventRequired({
      actorKind: "unauthenticated",
      actorAccountId: null,
      actorTier: null,
      actionType: PRIV_AUDIT_ACTIONS.LOGIN_FAILED,
      targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
      targetId: accountId,
      payload: { username, reason },
      ipAddress,
    });
  };

  // ── IP rate limit (INCR + check). Rejects enumeration / brute force. ──
  const ipDecision = await rateLimitKeyed({
    key: ipRateKey(ipAddress),
    windowSec: AUTH_WINDOW_SEC,
    limit: AUTH_LIMIT,
  });
  if (!ipDecision.allowed) {
    await logLoginFailed("rate_limit_ip");
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── Username rate limit (INCR + check). Threshold triggers account lockout. ──
  const userDecision = await rateLimitKeyed({
    key: userRateKey(username),
    windowSec: AUTH_WINDOW_SEC,
    limit: AUTH_LIMIT,
  });

  // Look up the account regardless of rate-limit verdict so a lockout-at-threshold
  // still has a target to suspend. Never reveal whether the username exists.
  const account = await accountModel.getAccountByUsername(username);

  if (account && isSafetySystemActor(account.id)) {
    await logLoginFailed("noninteractive_actor", account.id);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  if (!userDecision.allowed) {
    await logLoginFailed("rate_limit_username", account?.id || null);
    if (account && account.status === PRIV_ACCOUNT_STATUSES.ACTIVE) {
      await lockoutAccount(account, userDecision);
    }
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  if (!account) {
    await logLoginFailed("account_not_found");
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  if (account.status !== PRIV_ACCOUNT_STATUSES.ACTIVE) {
    await logLoginFailed("account_inactive", account.id);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  const passwordValid = await accountModel.verifyPassword(password, account.password_hash);
  if (!passwordValid) {
    await logLoginFailed("bad_password", account.id);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  const totpSecret = accountModel.getDecryptedTotpSecret(account);
  const totpValid = accountModel.verifyTotp(totpSecret, totpCode);
  if (!totpValid) {
    await logLoginFailed("bad_totp", account.id);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  if (account.tier === PRIVILEGE_TIERS.ROOT || account.tier === PRIVILEGE_TIERS.ADMIN) {
    const allowlist = account.ip_allowlist || [];
    if (allowlist.length > 0 && !isIpAllowed(ipAddress, allowlist)) {
      await logLoginFailed("ip_not_allowed", account.id);
      throw Object.assign(new Error("Invalid credentials"), { status: 401 });
    }
  }

  // Success: clear the failure budget so legit logins don't accumulate toward lockout.
  await Promise.all([
    resetRateLimitKey({ key: ipRateKey(ipAddress) }),
    resetRateLimitKey({ key: userRateKey(username) }),
  ]);

  const sessionToken = generateSessionToken();
  const sessionTokenHash = hashSessionToken(sessionToken);
  const limits = SESSION_LIMITS[account.tier];
  const expiresAt = new Date(Date.now() + limits.maxDurationMs).toISOString();

  const { data: sessionRow, error } = await supabase
    .from("privileged_sessions")
    .insert({
      account_id: account.id,
      session_token_hash: sessionTokenHash,
      tier_at_creation: account.tier,
      // The allowlist was checked against the live address above; what the
      // row keeps is the network prefix (shared/ipMinimization.js).
      ip_address: minimizeStoredAddress(ipAddress),
      user_agent: userAgent,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error) throw error;

  await accountModel.updateLastLogin(account.id);

  // Audit log
  try {
    await auditService.recordAuditEventRequired({
      actorAccountId: account.id,
      actorTier: account.tier,
      actionType: PRIV_AUDIT_ACTIONS.LOGIN,
      ipAddress,
      sessionId: sessionRow.id,
      payload: { ip: minimizeStoredAddress(ipAddress), userAgent },
    });
  } catch (error) {
    // A login without durable evidence must not become an authenticated browser
    // session. Invalidate the just-created row before propagating the failure.
    await invalidateSession(sessionRow.id).catch((err) => {
      logger.error({ err, sessionId: sessionRow.id, context: "privilegeAuth" }, "Failed to invalidate unaudited login session");
    });
    throw error;
  }

  return {
    sessionToken, // plaintext — sent to client as cookie
    session: sessionRow,
    account: {
      id: account.id,
      username: account.username,
      tier: account.tier,
    },
  };
}

/**
 * Validate a session token. Returns the session + account or null.
 */
export async function validateSession(sessionToken) {
  if (!sessionToken) return null;

  const hash = hashSessionToken(sessionToken);

  const { data: session, error } = await supabase
    .from("privileged_sessions")
    .select("*")
    .eq("session_token_hash", hash)
    .is("invalidated_at", null)
    .maybeSingle();

  if (error || !session) return null;

  // Check expiry
  if (new Date(session.expires_at) < new Date()) return null;

  // Check inactivity
  const account = await accountModel.getAccountById(session.account_id);
  if (!account || account.status !== PRIV_ACCOUNT_STATUSES.ACTIVE || isSafetySystemActor(account.id)) return null;

  const limits = SESSION_LIMITS[session.tier_at_creation];
  const lastActivity = new Date(session.last_activity_at).getTime();
  if (Date.now() - lastActivity > limits.inactivityMs) return null;

  // Update last_activity_at
  await supabase
    .from("privileged_sessions")
    .update({ last_activity_at: new Date().toISOString() })
    .eq("id", session.id);

  return {
    session,
    account: {
      id: account.id,
      username: account.username,
      tier: account.tier,
      status: account.status,
    },
  };
}

function recordStepUpFailure({ accountId, actorTier = "unknown", ipAddress, sessionId, reason }) {
  auditService.recordAuditEvent({
    actorAccountId: accountId,
    actorTier,
    actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_FAILED,
    ipAddress,
    sessionId,
    payload: { reason },
  }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
}

function recordStepUpSuccess({ accountId, actorTier, ipAddress, sessionId, method }) {
  auditService.recordAuditEvent({
    actorAccountId: accountId,
    actorTier,
    actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_COMPLETED,
    ipAddress,
    sessionId,
    stepUpVerified: true,
    payload: { method },
  }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
}

async function verifyPasswordForStepUp({ accountId, password, ipAddress, sessionId }) {
  const account = await accountModel.getAccountById(accountId);
  if (account && isSafetySystemActor(account.id)) {
    recordStepUpFailure({ accountId, actorTier: account.tier, ipAddress, sessionId, reason: "noninteractive_actor" });
    return null;
  }
  if (!account) {
    recordStepUpFailure({ accountId, ipAddress, sessionId, reason: "account_not_found" });
    return null;
  }

  const passwordValid = await accountModel.verifyPassword(password, account.password_hash);
  if (!passwordValid) {
    recordStepUpFailure({ accountId, actorTier: account.tier, ipAddress, sessionId, reason: "invalid_password" });
    return null;
  }

  return account;
}

/**
 * Step-up re-authentication for destructive controls.
 * Verifies password + TOTP at the moment of action.
 */
export async function verifyStepUp({ accountId, password, totpCode, ipAddress, sessionId }) {
  const account = await verifyPasswordForStepUp({ accountId, password, ipAddress, sessionId });
  if (!account) return false;

  const totpSecret = accountModel.getDecryptedTotpSecret(account);
  const totpValid = accountModel.verifyTotp(totpSecret, totpCode);
  if (!totpValid) {
    recordStepUpFailure({ accountId, actorTier: account.tier, ipAddress, sessionId, reason: "invalid_totp" });
    return false;
  }

  recordStepUpSuccess({ accountId, actorTier: account.tier, ipAddress, sessionId, method: "password_totp" });

  return true;
}

/**
 * Password-only verification for Root system-setting controls.
 *
 * This intentionally does not issue a reusable token by itself. Callers use
 * it inside action-specific routes so password-only approval cannot be
 * replayed against emergency controls or other TOTP-required actions.
 */
export async function verifyPasswordOnlyStepUp({ accountId, password, ipAddress, sessionId }) {
  const account = await verifyPasswordForStepUp({ accountId, password, ipAddress, sessionId });
  if (!account) return false;

  recordStepUpSuccess({ accountId, actorTier: account.tier, ipAddress, sessionId, method: "password_only" });
  return true;
}

// ─── Step-Up Token Storage ──────────────────────────────────────────
//
// Step-up tokens live on the session row so verification is cluster-safe.
// The plaintext token is returned once to the client; only its sha256 hash
// is persisted. Consumption is one-time: a successful verify clears the
// columns. Expiry is strict — a past `step_up_expires_at` is treated as no
// token, regardless of whether the hash column is populated.

const STEP_UP_TTL_MS = 5 * 60 * 1000;

function hashStepUpToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Issue a new step-up token for the given session. Returns the plaintext
 * token (for the client) and the expiry timestamp (ms since epoch).
 * Overwrites any prior step-up token on the session.
 */
export async function issueStepUpToken(sessionId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + STEP_UP_TTL_MS);

  const { error } = await supabase
    .from("privileged_sessions")
    .update({
      step_up_token_hash: hashStepUpToken(token),
      step_up_expires_at: expiresAt.toISOString(),
    })
    .eq("id", sessionId);

  if (error) throw error;

  return { token, expiresAt: expiresAt.getTime() };
}

/**
 * Verify a step-up token for the given session. Returns true on success,
 * false otherwise. Always clears the token on a successful match (one-time
 * use) and on any detected expiry.
 */
export async function consumeStepUpToken(sessionId, plaintextToken) {
  if (!plaintextToken) return false;

  const { data: row, error } = await supabase
    .from("privileged_sessions")
    .select("step_up_token_hash, step_up_expires_at")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !row || !row.step_up_token_hash || !row.step_up_expires_at) return false;

  // Expiry wins over a present hash.
  if (new Date(row.step_up_expires_at).getTime() <= Date.now()) {
    await clearStepUpToken(sessionId);
    return false;
  }

  const candidate = Buffer.from(hashStepUpToken(plaintextToken));
  const stored = Buffer.from(row.step_up_token_hash);
  if (candidate.length !== stored.length) return false;
  if (!crypto.timingSafeEqual(candidate, stored)) return false;

  await clearStepUpToken(sessionId);
  return true;
}

async function clearStepUpToken(sessionId) {
  await supabase
    .from("privileged_sessions")
    .update({ step_up_token_hash: null, step_up_expires_at: null })
    .eq("id", sessionId);
}

/**
 * List active sessions, optionally filtered by accountId.
 * Returns metadata only — never the raw token.
 */
export async function listActiveSessions({ accountId = null } = {}) {
  let query = supabase
    .from("privileged_sessions")
    .select("id, account_id, ip_address, user_agent, tier_at_creation, expires_at, last_activity_at, created_at")
    .is("invalidated_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("last_activity_at", { ascending: false, nullsFirst: false });

  if (accountId) {
    query = query.eq("account_id", accountId);
  }

  const { data, error } = await query.limit(500);
  if (error) throw error;
  return data || [];
}

/**
 * Look up a single session row.
 */
export async function getSessionMetaById(sessionId) {
  const { data, error } = await supabase
    .from("privileged_sessions")
    .select("id, account_id, invalidated_at, expires_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Invalidate a session (logout or force revocation).
 */
export async function invalidateSession(sessionId) {
  const { error } = await supabase
    .from("privileged_sessions")
    .update({ invalidated_at: new Date().toISOString() })
    .eq("id", sessionId);

  if (error) throw error;
}

/**
 * Invalidate all sessions for an account.
 */
export async function invalidateAllSessions(accountId) {
  const { error } = await supabase
    .from("privileged_sessions")
    .update({ invalidated_at: new Date().toISOString() })
    .eq("account_id", accountId)
    .is("invalidated_at", null);

  if (error) throw error;
}

/**
 * Invalidate all privileged sessions except the specified one.
 * Used for mass session revocation (Root emergency control).
 */
export async function invalidateAllSessionsExcept(excludeSessionId) {
  const { error } = await supabase
    .from("privileged_sessions")
    .update({ invalidated_at: new Date().toISOString() })
    .neq("id", excludeSessionId)
    .is("invalidated_at", null);

  if (error) throw error;
}

// ─── Internal Helpers ───────────────────────────────────────────────

function isIpAllowed(ip, allowlist) {
  // Simple exact-match for now; CIDR support can be added later
  for (const entry of allowlist) {
    if (entry === ip) return true;
    // Basic CIDR support for /32 and /24
    if (entry.includes("/")) {
      const [subnet, bits] = entry.split("/");
      const maskBits = parseInt(bits, 10);
      if (maskBits === 32 && subnet === ip) return true;
      if (maskBits === 24) {
        const subnetPrefix = subnet.split(".").slice(0, 3).join(".");
        const ipPrefix = ip.split(".").slice(0, 3).join(".");
        if (subnetPrefix === ipPrefix) return true;
      }
    }
  }
  return false;
}

export function getIpAllowlistCapability() {
  return {
    parser: "basic_ipv4_exact_24_32",
    exactMatch: true,
    cidrBlocks: [24, 32],
    ipv6: false,
  };
}

async function lockoutAccount(account, decision) {
  await accountModel.suspendAccount(account.id);

  auditService.recordAuditEvent({
    actorAccountId: account.id,
    actorTier: account.tier,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: account.id,
    payload: {
      reason: "rate_limit_lockout",
      limit: AUTH_LIMIT,
      windowSec: AUTH_WINDOW_SEC,
      resetAt: decision?.resetAt || null,
    },
  }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
}
