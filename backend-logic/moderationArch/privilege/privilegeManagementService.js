/**
 * Privilege Management Service
 *
 * CRUD for privileged accounts. Handles promotion, demotion,
 * suspension, and revocation of accounts across all tiers.
 *
 * Tier authority:
 *   - Root can manage Admins and Mods
 *   - Admin can manage Mods only
 *   - Mod cannot manage any accounts
 */

import * as accountModel from "./privilegeAccountModel.js";
import { auditedChange } from "./auditedChange.js";
import { assertCan, requiresStepUp } from "./privilegePolicyGate.js";
import {
  assertNoSelfTarget,
  assertTargetTierAsymmetry,
  invalidatePrivilegedSessionsFor,
} from "./privilegeSafetyGuard.js";
import { isSafetySystemActor } from "./privilegeAuthService.js";
import {
  PRIVILEGE_TIERS,
  PRIV_ACCOUNT_STATUSES,
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  validatePasswordPolicy,
} from "../shared/contracts.js";

/**
 * The safety system actor exists only to attribute automated case handoffs
 * (media safety M10.1). It must never become login-capable: no credential
 * reset, reactivation, tier change or network allowlist through the portal.
 * Login, session validation and step-up already refuse it
 * (privilegeAuthService.isSafetySystemActor); this closes the account-management
 * door. Retiring the account itself is an owner/DB step.
 */
function assertNotSafetySystemActor(targetAccountId) {
  if (isSafetySystemActor(targetAccountId)) {
    throw Object.assign(new Error("The safety system actor is not an interactive account"), {
      status: 403, code: "safety_system_actor_not_interactive",
    });
  }
}

/**
 * Create a new privileged account (promotion).
 *
 * @param {Object} actor - req.privilegedActor (the promoter)
 * @param {Object} params - { username, password, tier, linkedUserId, ipAllowlist }
 * @param {Object} reqContext - { ipAddress, sessionId, stepUpVerified }
 * @returns {{ account, totpSecretPlain }}
 */
export async function createAccount(actor, params, reqContext = {}) {
  const { username, password, tier, linkedUserId = null, ipAllowlist = [] } = params;
  if (tier !== PRIVILEGE_TIERS.MOD && tier !== PRIVILEGE_TIERS.ADMIN) {
    throw Object.assign(new Error("Unsupported privileged account tier"), {
      status: 400,
      code: "invalid_privileged_tier",
    });
  }

  // ── Permission check ──
  const action = tier === PRIVILEGE_TIERS.ADMIN ? "promote_admin" : "promote_mod";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  // ── Step-up check for Admin promotion ──
  if (requiresStepUp(action) && !reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  // ── Validate password policy ──
  const pwResult = validatePasswordPolicy(password);
  if (!pwResult.valid) {
    throw Object.assign(new Error(pwResult.errors.join("; ")), { status: 400 });
  }

  // ── Root hard cap ──
  if (tier === PRIVILEGE_TIERS.ROOT) {
    const activeRoots = await accountModel.countActiveByTier(PRIVILEGE_TIERS.ROOT);
    if (activeRoots >= 3) {
      throw Object.assign(new Error("Maximum number of root accounts reached (3)"), { status: 400 });
    }
  }

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_CREATED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: null,
    payload: { username, tier, linkedUserId },
    stepUpVerified: reqContext.stepUpVerified || false,
  }, async (step) => {
    const { account, totpSecretPlain } = await step("create_account", () => accountModel.createAccount({
      username, password, tier, promotedBy: actor.id, linkedUserId, ipAllowlist,
    }));
    // The completed record names the created account.
    return { result: { account, totpSecretPlain }, targetId: account?.id ?? null };
  });
}

/**
 * Suspend a privileged account. Invalidates all their sessions.
 */
export async function suspendAccount(actor, targetAccountId, reqContext = {}) {
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  assertCan(actor, "force_account_suspend", {
    targetTier: target.tier,
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  assertNoSelfTarget({ actor, targetAccountId, action: "force_account_suspend" });

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: { targetUsername: target.username, targetTier: target.tier },
  }, async (step) => {
    await step("suspend_account", () => accountModel.suspendAccount(targetAccountId));
    await step("invalidate_sessions", () => invalidatePrivilegedSessionsFor({
      targetAccountId, reason: "privileged_account_suspended", actor, session: { id: reqContext.sessionId }, ipAddress: reqContext.ipAddress,
    }));
    return { suspended: true };
  });
}

/**
 * Revoke a privileged account permanently. Invalidates all sessions.
 */
export async function revokeAccount(actor, targetAccountId, reqContext = {}) {
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  const action = target.tier === PRIVILEGE_TIERS.ADMIN ? "revoke_admin" : "revoke_mod";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (requiresStepUp(action) && !reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  assertNoSelfTarget({ actor, targetAccountId, action });

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_REVOKED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: { targetUsername: target.username, targetTier: target.tier },
    stepUpVerified: reqContext.stepUpVerified || false,
  }, async (step) => {
    await step("revoke_account", () => accountModel.revokeAccount(targetAccountId, actor.id));
    await step("invalidate_sessions", () => invalidatePrivilegedSessionsFor({
      targetAccountId, reason: "privileged_account_revoked", actor, session: { id: reqContext.sessionId }, ipAddress: reqContext.ipAddress,
    }));
    return { revoked: true };
  });
}

/**
 * Reactivate a suspended account (not revoked).
 */
export async function reactivateAccount(actor, targetAccountId, reqContext = {}) {
  assertNotSafetySystemActor(targetAccountId);
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  if (target.status !== PRIV_ACCOUNT_STATUSES.SUSPENDED) {
    throw Object.assign(new Error("Account is not suspended"), { status: 400 });
  }

  const action = target.tier === PRIVILEGE_TIERS.ADMIN ? "manage_admins" : "manage_mods";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: "account_reactivated",
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: { targetUsername: target.username, targetTier: target.tier },
  }, async (step) => {
    await step("reactivate_account", () => accountModel.reactivateAccount(targetAccountId));
    return { reactivated: true };
  });
}

/**
 * Demote a privileged account (Admin → Mod, or revoke).
 */
export async function demoteAccount(actor, targetAccountId, newTier, reqContext = {}) {
  assertNotSafetySystemActor(targetAccountId);
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  const action = target.tier === PRIVILEGE_TIERS.ADMIN ? "revoke_admin" : "revoke_mod";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (requiresStepUp(action) && !reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }
  assertNoSelfTarget({ actor, targetAccountId, action });
  assertTargetTierAsymmetry({ actor, target, action });

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_DEMOTED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: {
      targetUsername: target.username,
      previousTier: target.tier,
      newTier,
    },
    stepUpVerified: reqContext.stepUpVerified || false,
  }, async (step) => {
    await step("update_tier", () => accountModel.updateAccount(targetAccountId, { tier: newTier }));
    await step("invalidate_sessions", () => invalidatePrivilegedSessionsFor({
      targetAccountId, reason: "privileged_account_demoted", actor, session: { id: reqContext.sessionId }, ipAddress: reqContext.ipAddress,
    }));
    return { demoted: true, newTier };
  });
}

/**
 * List accounts visible to the requesting actor.
 */
export async function listAccounts(actor, { tier = null, includeInactive = false } = {}) {
  if (tier) {
    // Admin can only see Mods
    if (actor.tier === PRIVILEGE_TIERS.ADMIN && tier !== PRIVILEGE_TIERS.MOD) {
      assertCan(actor, "manage_admins"); // will throw
    }
    return accountModel.listAccountsByTier(tier, { includeInactive });
  }

  // Root sees all, Admin sees Mods
  if (actor.tier === PRIVILEGE_TIERS.ROOT) {
    return accountModel.listAllAccounts({ includeInactive });
  }

  // Admin sees only Mods
  return accountModel.listAccountsByTier(PRIVILEGE_TIERS.MOD, { includeInactive });
}

/**
 * Reset credentials for a target account.
 */
export async function resetCredentials(actor, targetAccountId, { newPassword = null, resetTotp = false }, reqContext = {}) {
  assertNotSafetySystemActor(targetAccountId);
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  // Admin can reset Mod creds, Root can reset anyone
  const action = target.tier === PRIVILEGE_TIERS.ADMIN ? "manage_admins" : "manage_mods";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });
  assertNoSelfTarget({ actor, targetAccountId, action: "reset_privileged_credentials" });
  assertTargetTierAsymmetry({ actor, target, action: "reset_privileged_credentials" });
  if (newPassword) {
    const pwResult = validatePasswordPolicy(newPassword);
    if (!pwResult.valid) {
      throw Object.assign(new Error(pwResult.errors.join("; ")), { status: 400 });
    }
  }

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: "credential_reset",
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: {
      passwordReset: !!newPassword,
      totpReset: resetTotp,
      targetUsername: target.username,
    },
  }, async (step) => {
    let newTotpSecret = null;
    if (newPassword) await step("reset_password", () => accountModel.resetPassword(targetAccountId, newPassword));
    if (resetTotp) newTotpSecret = await step("reset_totp", () => accountModel.resetTotpSecret(targetAccountId));
    await step("invalidate_sessions", () => invalidatePrivilegedSessionsFor({
      targetAccountId, reason: "privileged_credentials_reset", actor, session: { id: reqContext.sessionId }, ipAddress: reqContext.ipAddress,
    }));
    return { reset: true, newTotpSecret };
  });
}

/**
 * Update the IP allowlist on a privileged account.
 * Admin can edit Mod allowlists; Root can edit any.
 */
export async function updateIpAllowlist(actor, targetAccountId, ipAllowlist, reqContext = {}) {
  assertNotSafetySystemActor(targetAccountId);
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  const action = target.tier === PRIVILEGE_TIERS.ADMIN || target.tier === PRIVILEGE_TIERS.ROOT
    ? "manage_admins"
    : "manage_mods";
  assertCan(actor, action, {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  const cleaned = Array.isArray(ipAllowlist)
    ? ipAllowlist.map((entry) => String(entry || "").trim()).filter(Boolean)
    : [];

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: "ip_allowlist_updated",
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: {
      targetUsername: target.username,
      previous: target.ip_allowlist || [],
      next: cleaned,
    },
  }, async (step) => {
    const updated = await step("update_ip_allowlist", () => accountModel.updateAccount(targetAccountId, { ip_allowlist: cleaned }));
    return { account: updated };
  });
}
