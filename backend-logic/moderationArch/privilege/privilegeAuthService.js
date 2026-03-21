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

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import * as accountModel from "./privilegeAccountModel.js";
import * as auditService from "./privilegeAuditService.js";
import { logger } from "../../shared/logger.js";
import {
  SESSION_LIMITS,
  AUTH_RATE_LIMIT,
  PRIV_ACCOUNT_STATUSES,
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  PRIVILEGE_TIERS,
} from "../shared/contracts.js";

// ─── In-Memory Rate Limiting ────────────────────────────────────────

const _rateLimitByIp = new Map();    // ip -> { count, firstAttemptAt }
const _rateLimitByUser = new Map();  // username -> { count, firstAttemptAt }

function checkRateLimit(key, store) {
  const entry = store.get(key);
  if (!entry) return false;

  const elapsed = Date.now() - entry.firstAttemptAt;
  if (elapsed > AUTH_RATE_LIMIT.windowMs) {
    store.delete(key);
    return false;
  }

  return entry.count >= AUTH_RATE_LIMIT.maxAttempts;
}

function recordAttempt(key, store) {
  const entry = store.get(key);
  if (!entry || Date.now() - entry.firstAttemptAt > AUTH_RATE_LIMIT.windowMs) {
    store.set(key, { count: 1, firstAttemptAt: Date.now() });
  } else {
    entry.count++;
  }
}

function clearRateLimit(key, store) {
  store.delete(key);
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
  const logLoginFailed = (reason, accountId = null) => {
    auditService.recordAuditEvent({
      actorAccountId: accountId,
      actorTier: null,
      actionType: PRIV_AUDIT_ACTIONS.LOGIN_FAILED,
      targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
      targetId: accountId,
      payload: { username, reason },
      ipAddress,
    }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
  };

  // ── Rate limit check ──
  if (checkRateLimit(ipAddress, _rateLimitByIp)) {
    logLoginFailed("rate_limit_ip");
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }
  if (checkRateLimit(username, _rateLimitByUser)) {
    logLoginFailed("rate_limit_username");
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── Look up account (never reveal whether username exists) ──
  const account = await accountModel.getAccountByUsername(username);

  if (!account) {
    recordAttempt(ipAddress, _rateLimitByIp);
    recordAttempt(username, _rateLimitByUser);
    logLoginFailed("account_not_found");
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── Check account status ──
  if (account.status !== PRIV_ACCOUNT_STATUSES.ACTIVE) {
    recordAttempt(ipAddress, _rateLimitByIp);
    recordAttempt(username, _rateLimitByUser);
    logLoginFailed("account_inactive", account.id);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── Verify password ──
  const passwordValid = await accountModel.verifyPassword(password, account.password_hash);
  if (!passwordValid) {
    recordAttempt(ipAddress, _rateLimitByIp);
    recordAttempt(username, _rateLimitByUser);
    logLoginFailed("bad_password", account.id);
    await checkAccountLockout(username, account);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── Verify TOTP ──
  const totpSecret = accountModel.getDecryptedTotpSecret(account);
  const totpValid = accountModel.verifyTotp(totpSecret, totpCode);
  if (!totpValid) {
    recordAttempt(ipAddress, _rateLimitByIp);
    recordAttempt(username, _rateLimitByUser);
    logLoginFailed("bad_totp", account.id);
    await checkAccountLockout(username, account);
    throw Object.assign(new Error("Invalid credentials"), { status: 401 });
  }

  // ── IP allowlist check (Root and Admin only) ──
  if (account.tier === PRIVILEGE_TIERS.ROOT || account.tier === PRIVILEGE_TIERS.ADMIN) {
    const allowlist = account.ip_allowlist || [];
    if (allowlist.length > 0 && !isIpAllowed(ipAddress, allowlist)) {
      recordAttempt(ipAddress, _rateLimitByIp);
      logLoginFailed("ip_not_allowed", account.id);
      throw Object.assign(new Error("Invalid credentials"), { status: 401 });
    }
  }

  // ── Success: create session ──
  clearRateLimit(ipAddress, _rateLimitByIp);
  clearRateLimit(username, _rateLimitByUser);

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
      ip_address: ipAddress,
      user_agent: userAgent,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error) throw error;

  await accountModel.updateLastLogin(account.id);

  // Audit log
  auditService.recordAuditEvent({
    actorAccountId: account.id,
    actorTier: account.tier,
    actionType: PRIV_AUDIT_ACTIONS.LOGIN,
    ipAddress,
    sessionId: sessionRow.id,
    payload: { ip: ipAddress, userAgent },
  }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));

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
  if (!account || account.status !== PRIV_ACCOUNT_STATUSES.ACTIVE) return null;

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

/**
 * Step-up re-authentication for destructive Root actions.
 * Verifies password + TOTP at the moment of action.
 */
export async function verifyStepUp({ accountId, password, totpCode, ipAddress, sessionId }) {
  const account = await accountModel.getAccountById(accountId);
  if (!account) {
    auditService.recordAuditEvent({
      actorAccountId: accountId,
      actorTier: "unknown",
      actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_FAILED,
      ipAddress,
      sessionId,
      payload: { reason: "account_not_found" },
    }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
    return false;
  }

  const passwordValid = await accountModel.verifyPassword(password, account.password_hash);
  if (!passwordValid) {
    auditService.recordAuditEvent({
      actorAccountId: accountId,
      actorTier: account.tier,
      actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_FAILED,
      ipAddress,
      sessionId,
      payload: { reason: "invalid_password" },
    }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
    return false;
  }

  const totpSecret = accountModel.getDecryptedTotpSecret(account);
  const totpValid = accountModel.verifyTotp(totpSecret, totpCode);
  if (!totpValid) {
    auditService.recordAuditEvent({
      actorAccountId: accountId,
      actorTier: account.tier,
      actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_FAILED,
      ipAddress,
      sessionId,
      payload: { reason: "invalid_totp" },
    }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
    return false;
  }

  auditService.recordAuditEvent({
    actorAccountId: accountId,
    actorTier: account.tier,
    actionType: PRIV_AUDIT_ACTIONS.STEP_UP_AUTH_COMPLETED,
    ipAddress,
    sessionId,
    stepUpVerified: true,
  }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));

  return true;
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

async function checkAccountLockout(username, account) {
  const entry = _rateLimitByUser.get(username);
  if (entry && entry.count >= AUTH_RATE_LIMIT.maxAttempts) {
    // Temporarily suspend the account and log
    await accountModel.suspendAccount(account.id);

    auditService.recordAuditEvent({
      actorAccountId: account.id,
      actorTier: account.tier,
      actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
      targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
      targetId: account.id,
      payload: { reason: "rate_limit_lockout", attempts: entry.count },
    }).catch((err) => logger.error({ err, context: 'privilegeAuth' }, 'Audit event write failed'));
  }
}
