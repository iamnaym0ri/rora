/**
 * PS-ADMIN-API-054 (the iMac's review of 2c34e54a, A): privileged-account and
 * emergency changes leave a TRUTHFUL, correlated audit trail.
 *
 *   1. Before the change, a REQUIRED `privileged_change_attempted` record
 *      (payload.action names the change). If it cannot be persisted, nothing
 *      changes (503 privilege_audit_unavailable): the fail-closed rule stays.
 *   2. The change runs as named steps.
 *   3. Success: the completed record under the ORIGINAL action name (so every
 *      existing view of e.g. `account_suspended` shows only completed changes),
 *      with the final target id (a created account's id) and the steps done.
 *   4. Failure: a `privileged_change_failed` record with the steps completed
 *      and the step that failed; the original error is rethrown.
 * All records of one invocation share a `correlation_id`. An attempt with no
 * correlated result (the result write itself failed) reads as UNRESOLVED,
 * never as completed: `unresolvedPrivilegedAttempts` lists them.
 */
import { randomUUID } from "node:crypto";
import * as defaultAudit from "./privilegeAuditService.js";
import { logger } from "../../shared/logger.js";

export const ATTEMPTED = "privileged_change_attempted";
export const FAILED = "privileged_change_failed";

export async function auditedChange(spec, change, { audit = defaultAudit } = {}) {
  const { actor, reqContext = {}, actionType, targetType, targetId = null, payload = {}, stepUpVerified = false } = spec;
  const correlationId = randomUUID();
  const base = { actorAccountId: actor.id, actorTier: actor.tier, targetType, ipAddress: reqContext.ipAddress, sessionId: reqContext.sessionId, stepUpVerified, correlationId };
  await audit.recordAuditEventRequired({ ...base, actionType: ATTEMPTED, targetId, payload: { action: actionType, ...payload } });
  const completedSteps = [];
  let currentStep = null;
  const step = async (name, run) => { currentStep = name; const value = await run(); completedSteps.push(name); currentStep = null; return value; };
  let outcome;
  try {
    outcome = await change(step);
  } catch (error) {
    try {
      await audit.recordAuditEventRequired({ ...base, actionType: FAILED, targetId,
        payload: { action: actionType, completedSteps, failedStep: currentStep, code: typeof error?.code === "string" ? error.code : null } });
    } catch (recordError) {
      logger.error({ code: recordError?.code, action: actionType, context: "auditedChange" }, "Privileged change failed and its failure record could not be written; the attempt stays unresolved");
    }
    throw error;
  }
  const result = outcome?.result ?? outcome;
  try {
    await audit.recordAuditEventRequired({ ...base, actionType, targetId: outcome?.targetId ?? targetId,
      payload: { ...payload, ...(outcome?.auditPayload || {}), completedSteps } });
  } catch (recordError) {
    logger.error({ code: recordError?.code, action: actionType, context: "auditedChange" }, "Privileged change completed but its completion record could not be written; the attempt stays unresolved");
    return result && typeof result === "object" ? { ...result, auditCompletion: "unrecorded" } : result;
  }
  return result;
}

/** Attempts with no correlated completed or failed record (reconciliation view). */
export function unresolvedPrivilegedAttempts(events) {
  const resolved = new Set(events.filter((e) => e.action_type !== ATTEMPTED && e.correlation_id).map((e) => e.correlation_id));
  return events.filter((e) => e.action_type === ATTEMPTED && !resolved.has(e.correlation_id));
}
