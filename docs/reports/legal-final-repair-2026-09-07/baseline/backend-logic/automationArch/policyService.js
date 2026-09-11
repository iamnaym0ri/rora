// RORA CONTROL PLANE — Phase 5. THE POLICY SERVICE.
//
// Creating an automation policy is itself a privileged operation (§24), so this
// file performs no authorization: it is reached through `executeOperation`,
// which already ran the tier gate, the capability gate, the risk policy and the
// durable run. What this file owns is the part authorization cannot express —
// whether the policy being written is a policy Rora is willing to hold at all.
//
// ═══════════════════════════════════════════════════════════════════════════
// §25 — THE CREATION GATE, AND WHY IT IS NOT THE RUNNER'S GATE
// ═══════════════════════════════════════════════════════════════════════════
//
// The runner re-checks eligibility immediately before acting, and that check is
// the authoritative one. This gate exists anyway, for a different reason: an
// operator who writes an impossible policy should be told at the moment they
// write it, not silently accumulate a policy that will refuse forever at 4am
// while they believe automation is covering them.
//
// So the two checks are deliberately the SAME function
// (`evaluateAutomationEligibility`) applied at two times. Divergence between
// them is impossible by construction rather than by review.
//
// ═══════════════════════════════════════════════════════════════════════════
// AND WHY A NEW POLICY IS ALWAYS BORN DISABLED
// ═══════════════════════════════════════════════════════════════════════════
//
// §23: creating a policy and arming it are different decisions. `createPolicy`
// ignores any `enabled` in its input and writes `false`; enabling is a separate
// operation with its own run, its own audit row, and its own operator. That
// also means a policy can be simulated (§78) against live evidence before it
// has ever been permitted to act.

import { logger } from "../shared/logger.js";
import {
  POLICY_MODE,
  evaluateAutomationEligibility,
} from "../controlPlaneArch/automationContract.js";
import { getOperation, hasOperation } from "../controlPlaneArch/operationRegistry.js";
import { coerceScope, serializeScope } from "../controlPlaneArch/scope.js";
import { validateCondition } from "./conditionEvaluator.js";
import { policyModel } from "./policyModel.js";
import { gatherEvidence } from "./automationEvidence.js";
import { createAutomationRunner } from "./automationRunner.js";

const LIMITS = Object.freeze({
  cooldownSeconds: { min: 60, max: 86_400, fallback: 900 },
  attemptsPerIncident: { min: 1, max: 10, fallback: 2 },
  attemptsPerHour: { min: 1, max: 20, fallback: 3 },
  consecutiveFailures: { min: 1, max: 5, fallback: 2 },
});

function clamp(value, bounds) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return bounds.fallback;
  return Math.max(bounds.min, Math.min(bounds.max, parsed));
}

function invalid(code, message) {
  return Object.assign(new Error(message), { code, status: 400, preEffect: true });
}

export function createPolicyService({ model = policyModel, gather = gatherEvidence, runner = createAutomationRunner({ model }) } = {}) {
  /**
   * Validate a proposed policy WITHOUT writing it.
   *
   * Shared by create, modify and preview, so an operator's preview and the
   * write it precedes cannot disagree about what would be stored.
   */
  function normalize(input) {
    const operationId = String(input?.operationId || "").trim();
    if (!hasOperation(operationId)) throw invalid("operation_unknown", `No registered operation ${operationId || "(none)"}.`);
    const operation = getOperation(operationId);

    const mode = String(input?.mode || "").trim();
    if (!Object.values(POLICY_MODE).includes(mode)) {
      throw invalid("policy_mode_invalid", `Mode must be one of: ${Object.values(POLICY_MODE).join(", ")}.`);
    }

    // §25 — only an AUTO_EXECUTE policy needs the operation to be automatable.
    // A `recommend_only` policy over a never-automatable operation is a
    // perfectly sensible thing to write: it is how an operator asks to be told
    // about a lockdown condition without asking software to declare one.
    const eligibility = evaluateAutomationEligibility(operation);
    if (mode === POLICY_MODE.AUTO_EXECUTE && !eligibility.eligible) {
      throw invalid("operation_not_automatable",
        `${operationId} cannot be executed by automation: ${eligibility.reasons.join(", ")}.`);
    }

    let scope;
    try {
      scope = coerceScope(input?.scopeRef);
    } catch {
      throw invalid("policy_scope_invalid", "The policy scope could not be parsed.");
    }
    if (scope.type !== operation.scopeType) {
      throw invalid("policy_scope_type_mismatch",
        `${operationId} operates on ${operation.scopeType}; the policy names a ${scope.type} scope.`);
    }

    const conditions = (Array.isArray(input?.conditions) ? input.conditions : []).map(validateCondition);
    if (mode === POLICY_MODE.AUTO_EXECUTE && !conditions.length) {
      // §21. A condition-less auto-execute policy says "run this whenever the
      // sweep looks", which is a cron job wearing a policy's clothes.
      throw invalid("policy_requires_conditions",
        "An auto-execute policy must state the conditions under which acting is acceptable.");
    }

    const policyKey = String(input?.policyKey || "").trim();
    if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(policyKey)) {
      throw invalid("policy_key_invalid", "A policy key is 3–80 characters of lowercase letters, digits, dot, dash or underscore.");
    }

    return {
      policyKey,
      operationId,
      operation,
      scopeRef: serializeScope(scope),
      mode,
      conditions,
      eligibility,
      description: String(input?.description || "").slice(0, 2000) || null,
      cooldownSeconds: clamp(input?.cooldownSeconds, LIMITS.cooldownSeconds),
      maxAttemptsPerIncident: clamp(input?.maxAttemptsPerIncident, LIMITS.attemptsPerIncident),
      maxAttemptsPerHour: clamp(input?.maxAttemptsPerHour, LIMITS.attemptsPerHour),
      maxConsecutiveFailures: clamp(input?.maxConsecutiveFailures, LIMITS.consecutiveFailures),
      effectiveFrom: input?.effectiveFrom ? new Date(input.effectiveFrom).toISOString() : new Date().toISOString(),
      effectiveUntil: input?.effectiveUntil ? new Date(input.effectiveUntil).toISOString() : null,
    };
  }

  /** §78's preview: what would be stored, and what it would do right now. */
  async function preview(input) {
    const proposed = normalize(input);
    return {
      policy: projectProposal(proposed),
      automationClass: proposed.eligibility.eligible ? "policy_eligible" : "never_automatable",
      blockedBy: proposed.eligibility.reasons,
      operation: {
        operationId: proposed.operationId,
        risk: proposed.operation.risk,
        reversible: proposed.operation.reversible,
        idempotent: proposed.operation.idempotent,
        recovery: proposed.operation.recovery || null,
      },
      wouldFireNow: await dryRunProposal(proposed),
    };
  }

  async function create({ input, accountId, correlationId = null }) {
    const proposed = normalize(input);
    if (await model.getPolicyByKey(proposed.policyKey)) {
      throw invalid("policy_key_taken", `A policy named ${proposed.policyKey} already exists.`);
    }
    const stored = await model.createPolicy({
      policy_key: proposed.policyKey,
      operation_id: proposed.operationId,
      scope_ref: proposed.scopeRef,
      mode: proposed.mode,
      // §23. Always. The `enabled` in the request body is not read.
      enabled: false,
      description: proposed.description,
      cooldown_seconds: proposed.cooldownSeconds,
      max_attempts_per_incident: proposed.maxAttemptsPerIncident,
      max_attempts_per_hour: proposed.maxAttemptsPerHour,
      max_consecutive_failures: proposed.maxConsecutiveFailures,
      effective_from: proposed.effectiveFrom,
      effective_until: proposed.effectiveUntil,
      created_by_account_id: accountId,
      correlation_id: correlationId,
    }, proposed.conditions);
    return { policy: stored, enabled: false, note: "Created disabled. Enabling is a separate operation." };
  }

  async function modify({ policyId, input, accountId, correlationId = null }) {
    const existing = await model.getPolicy(policyId);
    if (!existing) throw invalid("policy_unknown", "No such automation policy.");
    const proposed = normalize({ ...input, policyKey: existing.policy_key });

    // §35. A modified policy loses its arming. The operator who enabled the old
    // text approved the OLD text; carrying that approval onto new conditions
    // would let a policy be re-aimed without anyone approving where it now
    // points.
    const patch = {
      operation_id: proposed.operationId,
      scope_ref: proposed.scopeRef,
      mode: proposed.mode,
      description: proposed.description,
      cooldown_seconds: proposed.cooldownSeconds,
      max_attempts_per_incident: proposed.maxAttemptsPerIncident,
      max_attempts_per_hour: proposed.maxAttemptsPerHour,
      max_consecutive_failures: proposed.maxConsecutiveFailures,
      effective_from: proposed.effectiveFrom,
      effective_until: proposed.effectiveUntil,
      enabled: false,
      disabled_at: new Date().toISOString(),
      disabled_by_account_id: accountId,
      correlation_id: correlationId,
    };
    const updated = await model.updatePolicy(policyId, patch);
    const conditions = await model.replaceConditions(policyId, proposed.conditions);
    return { policy: { ...updated, conditions }, note: "Modified policies are disarmed. Enable it again to arm the new text." };
  }

  async function setEnabled({ policyId, enabled, accountId, reason = null, correlationId = null }) {
    const existing = await model.getPolicy(policyId);
    if (!existing) throw invalid("policy_unknown", "No such automation policy.");

    if (enabled) {
      // Re-checked at ARMING time as well as at writing time, because the
      // registry can change between the two — an operation that was automatable
      // when the policy was drafted may not be when someone arms it.
      if (existing.mode === POLICY_MODE.AUTO_EXECUTE) {
        if (!hasOperation(existing.operation_id)) {
          throw invalid("operation_unknown", `${existing.operation_id} is no longer registered.`);
        }
        const eligibility = evaluateAutomationEligibility(getOperation(existing.operation_id));
        if (!eligibility.eligible) {
          throw invalid("operation_not_automatable",
            `${existing.operation_id} is no longer automatable: ${eligibility.reasons.join(", ")}.`);
        }
        if (!existing.conditions?.length) {
          throw invalid("policy_requires_conditions", "This policy has no conditions and cannot be armed.");
        }
      }
      // Arming clears a tripped breaker: an operator who has looked at the
      // policy and decided to turn it back on is exactly the human decision the
      // breaker was waiting for (§107). It is recorded as a version bump, so
      // the reset is visible rather than implicit.
      const updated = await model.updatePolicy(policyId, {
        enabled: true,
        enabled_at: new Date().toISOString(),
        enabled_by_account_id: accountId,
        breaker_state: "closed",
        breaker_tripped_at: null,
        breaker_reason: null,
        consecutive_failures: 0,
        correlation_id: correlationId,
      });
      logger.info({ policyId, accountId, context: "automation" }, "automation policy enabled");
      return { policy: updated, breakerReset: existing.breaker_state === "open" };
    }

    const updated = await model.updatePolicy(policyId, {
      enabled: false,
      disabled_at: new Date().toISOString(),
      disabled_by_account_id: accountId,
      description: existing.description,
      correlation_id: correlationId,
    });
    logger.info({ policyId, accountId, reason, context: "automation" }, "automation policy disabled");
    return { policy: updated };
  }

  /** §78 — evaluate for real, against real evidence, and execute nothing. */
  async function simulate({ policyId }) {
    const policy = await model.getPolicy(policyId);
    if (!policy) throw invalid("policy_unknown", "No such automation policy.");
    const evidence = await gather();
    const decision = await runner.evaluate({ policy, evidence, simulate: true });
    return {
      policy: { id: policy.id, policyKey: policy.policy_key, mode: policy.mode, enabled: policy.enabled },
      evidenceGeneratedAt: evidence.generatedAt,
      evidenceUnavailable: evidence.unavailable,
      decision,
    };
  }

  async function dryRunProposal(proposed) {
    try {
      const evidence = await gather();
      const decision = await runner.evaluate({
        // A proposal has no row yet, so it is evaluated as the disabled policy
        // it would be. The answer is therefore always "no, because disabled" at
        // the top level; what the operator reads is the CONDITION results
        // underneath it, which is the part they are actually asking about.
        policy: {
          id: null, policy_key: proposed.policyKey, version: 0,
          operation_id: proposed.operationId, scope_ref: proposed.scopeRef, mode: proposed.mode,
          enabled: false, breaker_state: "closed", conditions: proposed.conditions,
          cooldown_seconds: proposed.cooldownSeconds, effective_from: proposed.effectiveFrom,
          effective_until: proposed.effectiveUntil, last_fired_at: null,
          max_attempts_per_hour: proposed.maxAttemptsPerHour,
          max_attempts_per_incident: proposed.maxAttemptsPerIncident,
          max_consecutive_failures: proposed.maxConsecutiveFailures,
        },
        evidence,
        simulate: true,
      });
      return { conditions: decision.conditions ?? [], decision: decision.decision, reason: decision.reason };
    } catch (error) {
      // A preview that cannot reach evidence is still a useful preview of the
      // POLICY. Say what is missing rather than failing the whole request.
      return { unavailable: error.code || "evidence_unavailable", conditions: [] };
    }
  }

  async function setRuntimePosture({ posture, reason, accountId, correlationId = null }) {
    if (!["enabled", "paused"].includes(posture)) throw invalid("posture_invalid", "Posture is enabled or paused.");
    if (posture === "paused" && !String(reason || "").trim()) {
      throw invalid("reason_required", "Pausing automation platform-wide requires a reason.");
    }
    const state = await model.setRuntimePosture({ posture, reason, changedByAccountId: accountId, correlationId });
    logger.warn({ posture, accountId, reason, context: "automation" }, "global automation posture changed");
    return state;
  }

  return Object.freeze({ normalize, preview, create, modify, setEnabled, simulate, setRuntimePosture, model });
}

function projectProposal(proposed) {
  return {
    policyKey: proposed.policyKey,
    operationId: proposed.operationId,
    scopeRef: proposed.scopeRef,
    mode: proposed.mode,
    enabled: false,
    conditions: proposed.conditions,
    cooldownSeconds: proposed.cooldownSeconds,
    maxAttemptsPerIncident: proposed.maxAttemptsPerIncident,
    maxAttemptsPerHour: proposed.maxAttemptsPerHour,
    maxConsecutiveFailures: proposed.maxConsecutiveFailures,
    effectiveFrom: proposed.effectiveFrom,
    effectiveUntil: proposed.effectiveUntil,
    description: proposed.description,
  };
}

export const policyService = createPolicyService();
export { LIMITS as POLICY_LIMITS };
