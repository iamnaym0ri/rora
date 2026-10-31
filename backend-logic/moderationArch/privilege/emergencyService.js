/**
 * Emergency Service
 *
 * Platform kill switch and emergency controls.
 * Available exclusively to Root with step-up auth required.
 *
 * Controls:
 *   - Writes Disabled: stops all writes, reads still work
 *   - Full Lockdown: stops reads and writes for non-Root
 *   - Mass Session Revocation: invalidates all privileged sessions except current
 *   - Force Account Suspension: immediately suspend any privileged account
 */

import * as repository from "../moderation/repository.js";
import * as authService from "./privilegeAuthService.js";
import * as accountModel from "./privilegeAccountModel.js";
import { auditedChange } from "./auditedChange.js";
import { assertCan, requiresStepUp } from "./privilegePolicyGate.js";
import {
  assertNoSelfTarget,
  assertTargetTierAsymmetry,
  invalidatePrivilegedSessionsFor,
} from "./privilegeSafetyGuard.js";
import {
  EMERGENCY_STATES,
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
} from "../shared/contracts.js";

/**
 * Get current platform emergency state.
 */
export async function getEmergencyState() {
  return repository.getEmergencyState();
}

/**
 * Activate "writes disabled" mode.
 * All non-GET requests to the main app return 503.
 *
 * @param {Object} actor - req.privilegedActor
 * @param {Object} params - { message }
 * @param {Object} reqContext - { ipAddress, sessionId, stepUpVerified }
 */
export async function activateWritesDisabled(actor, params = {}, reqContext = {}) {
  assertCan(actor, "platform_kill_switch", {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (!reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  const previousState = await repository.getEmergencyState();

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.PLATFORM_KILL_SWITCH_ACTIVATED,
    targetType: PRIV_AUDIT_TARGETS.PLATFORM,
    payload: {
      previousState: previousState.state,
      newState: EMERGENCY_STATES.WRITES_DISABLED,
      message: params.message,
    },
    stepUpVerified: true,
  }, async (step) => {
    return step("update_emergency_state", () => repository.updateEmergencyState({
      state: EMERGENCY_STATES.WRITES_DISABLED,
      activatedBy: actor.id,
      message: params.message || "Platform writes temporarily disabled",
    }));
  });
}

/**
 * Activate "full lockdown" mode.
 * All non-Root requests return 503.
 */
export async function activateFullLockdown(actor, params = {}, reqContext = {}) {
  assertCan(actor, "platform_kill_switch", {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (!reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  const previousState = await repository.getEmergencyState();

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.PLATFORM_KILL_SWITCH_ACTIVATED,
    targetType: PRIV_AUDIT_TARGETS.PLATFORM,
    payload: {
      previousState: previousState.state,
      newState: EMERGENCY_STATES.FULL_LOCKDOWN,
      message: params.message,
    },
    stepUpVerified: true,
  }, async (step) => {
    return step("update_emergency_state", () => repository.updateEmergencyState({
      state: EMERGENCY_STATES.FULL_LOCKDOWN,
      activatedBy: actor.id,
      message: params.message || "Platform under emergency lockdown",
    }));
  });
}

/**
 * Deactivate kill switch — return to normal.
 */
export async function deactivateKillSwitch(actor, reqContext = {}) {
  assertCan(actor, "platform_kill_switch", {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (!reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  const previousState = await repository.getEmergencyState();

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.PLATFORM_KILL_SWITCH_DEACTIVATED,
    targetType: PRIV_AUDIT_TARGETS.PLATFORM,
    payload: {
      previousState: previousState.state,
      newState: EMERGENCY_STATES.NORMAL,
    },
    stepUpVerified: true,
  }, async (step) => {
    return step("update_emergency_state", () => repository.updateEmergencyState({
      state: EMERGENCY_STATES.NORMAL,
    }));
  });
}

/**
 * Mass session revocation — invalidate all privileged sessions except current Root session.
 */
export async function massSessionRevoke(actor, reqContext = {}) {
  assertCan(actor, "mass_session_revoke", {
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  if (!reqContext.stepUpVerified) {
    throw Object.assign(new Error("Step-up authentication required"), { status: 403, code: "step_up_required" });
  }

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.SESSION_FORCE_REVOKED,
    targetType: PRIV_AUDIT_TARGETS.SESSION,
    payload: { scope: "all_except_current" },
    stepUpVerified: true,
  }, async (step) => {
    await step("invalidate_all_sessions", () => authService.invalidateAllSessionsExcept(reqContext.sessionId));
    return { revoked: true };
  });
}

/**
 * Force suspension of a specific privileged account.
 * Available to Root for any tier, Admin for Mods only.
 */
export async function forceAccountSuspend(actor, targetAccountId, reqContext = {}) {
  const target = await accountModel.getAccountById(targetAccountId);
  if (!target) throw Object.assign(new Error("Account not found"), { status: 404 });

  assertCan(actor, "force_account_suspend", {
    targetTier: target.tier,
    ipAddress: reqContext.ipAddress,
    sessionId: reqContext.sessionId,
  });

  assertNoSelfTarget({ actor, targetAccountId, action: "force_account_suspend" });
  assertTargetTierAsymmetry({ actor, target, action: "force_account_suspend" });

  // PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): a required, correlated
  // attempt record before the change, then the completed or failed record
  // (auditedChange.js). Nothing changes if the attempt cannot be recorded.
  return auditedChange({
    actor, reqContext,
    actionType: PRIV_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
    targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
    targetId: targetAccountId,
    payload: {
      targetUsername: target.username,
      targetTier: target.tier,
      emergency: true,
    },
  }, async (step) => {
    await step("suspend_account", () => accountModel.suspendAccount(targetAccountId));
    await step("invalidate_sessions", () => invalidatePrivilegedSessionsFor({
      targetAccountId, reason: "emergency_privileged_account_suspended", actor, session: { id: reqContext.sessionId }, ipAddress: reqContext.ipAddress,
    }));
    return { suspended: true };
  });
}
