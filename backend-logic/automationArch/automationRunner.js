// RORA CONTROL PLANE — Phase 5. THE AUTOMATION RUNNER.
//
// The one place where software acts on Rora without a person in the loop, and
// therefore the most heavily gated function in the codebase.
//
// ═══════════════════════════════════════════════════════════════════════════
// §101 — THE SAFETY INVARIANT, IN ORDER
// ═══════════════════════════════════════════════════════════════════════════
//
// Eighteen things must all be true. One false → NO ACTION. They are checked in
// the order below, and the order is chosen so the CHEAPEST and most CATEGORICAL
// refusals come first: a globally paused platform should not cost a health
// read, and a never-eligible operation should be refused before anybody looks
// at evidence.
//
//    1  automation globally enabled          ← durable, defaults to paused
//    2  policy exists and is readable        ← store unavailable = no action
//    3  policy enabled
//    4  policy not expired                   ← clock-derived, no sweeper
//    5  circuit breaker closed
//    6  mode is auto_execute
//    7  operation registered
//    8  operation engine-backed
//    9  automationEligibleEver               ← re-checked, never trusted
//   10  capability admits the automation actor
//   11  owner grant NOT required
//   12  scope allowed by the policy
//   13  attempt limits not reached           ← per incident and per hour
//   14  fresh required evidence
//   15  all deterministic conditions satisfied
//   16  cooldown elapsed                     ← a condition AND a gate
//   17  no conflicting active run
//   18  preview produced, decision recorded durably BEFORE effect
//
// ═══════════════════════════════════════════════════════════════════════════
// AND WHY THE RUNNER DOES NOT CONTAIN THE OPERATION
// ═══════════════════════════════════════════════════════════════════════════
//
// §30 forbids `automationRunnerThatDirectlyCallsDomainService()`. There is no
// domain call in this file. It builds an actor and an authorization and hands
// them to `executeOperation` — the same engine a human uses, with the same
// risk policy, the same durable run, the same adapter, the same verifier and
// the same audit. What differs is the actor and the authority source. What
// does not differ is the operation.

import crypto from "crypto";
import { logger } from "../shared/logger.js";
import { automationActor } from "../controlPlaneArch/actor.js";
import {
  DECISION,
  POLICY_MODE,
  AUTOMATION_IDENTITY,
  evaluateAutomationEligibility,
} from "../controlPlaneArch/automationContract.js";
import { executeOperation, previewOperation } from "../controlPlaneArch/operationEngine.js";
import { getOperation, hasOperation } from "../controlPlaneArch/operationRegistry.js";
import { LIFECYCLE_STATE, OPEN_STATES } from "../controlPlaneArch/runState.js";
import { serializeScope, coerceScope } from "../controlPlaneArch/scope.js";
import { TIMELINE_EVENT } from "../incidentArch/incidentContract.js";
import { evaluateConditions } from "./conditionEvaluator.js";
import { policyModel } from "./policyModel.js";

/** §70 — a stable fingerprint over policy, operation, scope and condition state. */
export function decisionFingerprint({ policyKey, policyVersion, operationId, scopeRef, incidentId, conditionState }) {
  return crypto.createHash("sha256").update(JSON.stringify({
    policyKey, policyVersion, operationId, scopeRef,
    incidentId: incidentId || null,
    conditionState,
  })).digest("hex");
}

/**
 * The observed state each condition rested on, reduced to what MATTERS.
 *
 * Deliberately NOT the whole evidence bundle: a fingerprint over every
 * observation timestamp would change on every sweep and defeat its own purpose
 * — the point is to stop repeated execution for UNCHANGED evidence, and
 * "unchanged" means the conditions still see the same picture, not that the
 * clock has not moved.
 */
function conditionStateOf(results) {
  return results.map((result) => ({ kind: result.kind, met: result.met, reason: result.reason }));
}

function deny(decision, reason, extra = {}) {
  return { decision, reason, ...extra };
}

export function createAutomationRunner({
  model = policyModel,
  execute = executeOperation,
  preview = previewOperation,
} = {}) {
  /**
   * Evaluate one policy against evidence, and — unless simulating — act.
   *
   * Returns a decision record in every path. §32: "every automation evaluation
   * that could have caused an action should generate durable evidence",
   * including the ones that decided not to.
   */
  async function evaluate({
    policy,
    evidence,
    incident = null,
    simulate = false,
    incidentService = null,
    correlationId = null,
    now = new Date(),
  }) {
    const nowMs = new Date(now).getTime();
    const context = {
      policyKey: policy?.policy_key,
      policyId: policy?.id ?? null,
      policyVersion: policy?.version ?? null,
      operationId: policy?.operation_id,
      scopeRef: policy?.scope_ref,
      mode: policy?.mode,
      incidentId: incident?.id ?? null,
    };

    const record = async (verdict, { conditions = [], evidenceRefs = [], previewPayload = null, fingerprint = null } = {}) => {
      const row = {
        policy_id: context.policyId,
        policy_key: context.policyKey,
        policy_version: context.policyVersion,
        incident_id: context.incidentId,
        operation_id: context.operationId,
        scope_ref: context.scopeRef,
        mode: context.mode,
        decision: verdict.decision,
        reason: verdict.reason,
        fingerprint: fingerprint || decisionFingerprint({ ...context, conditionState: [verdict.decision, verdict.reason] }),
        conditions,
        evidence_refs: evidenceRefs,
        preview: previewPayload,
        simulated: simulate,
        correlation_id: correlationId,
      };
      const stored = await model.recordDecision(row);
      if (incident && incidentService) {
        await incidentService.record(incident.id, {
          actor: null,
          eventType: verdict.decision === DECISION.ALLOWED ? TIMELINE_EVENT.POLICY_EVALUATED : TIMELINE_EVENT.AUTOMATION_BLOCKED,
          summary: `Policy ${context.policyKey}: ${verdict.decision} — ${verdict.reason}`,
          detail: { operationId: context.operationId, scopeRef: context.scopeRef, mode: context.mode, conditions },
          correlationId,
        }).catch(() => {});
      }
      return { ...verdict, ...context, decisionId: stored.id ?? null, alreadyFired: stored.alreadyFired === true, simulated: simulate, conditions };
    };

    // ── 1. Global posture. Cheapest and most categorical. ────────────
    let runtime;
    try {
      runtime = await model.readRuntimeState();
    } catch (error) {
      // §99. The policy store is unreachable, so there is no way to know
      // whether automation is permitted. That is NO ACTION, and the decision
      // record itself may also be unwritable — which is why this returns
      // rather than trying to persist through the same broken store.
      logger.error({ err: error, context: "automation" }, "Automation runtime state unreadable — refusing to act");
      return { ...context, decision: DECISION.AUTOMATION_PAUSED, reason: "policy_store_unavailable", persisted: false, simulated: simulate };
    }
    // A simulation is allowed while paused — that is exactly when an operator
    // wants to ask "would this fire?" — but it can never execute.
    if (runtime.posture !== "enabled" && !simulate) {
      return record(deny(DECISION.AUTOMATION_PAUSED, runtime.paused_reason || "automation_globally_paused"));
    }

    // ── 2–6. Policy state. ───────────────────────────────────────────
    if (!policy) return record(deny(DECISION.POLICY_DISABLED, "no_policy"));
    if (!policy.enabled) return record(deny(DECISION.POLICY_DISABLED, "policy_disabled"));
    if (policy.effective_until && new Date(policy.effective_until).getTime() <= nowMs) {
      return record(deny(DECISION.POLICY_EXPIRED, "policy_activation_window_elapsed"));
    }
    if (new Date(policy.effective_from).getTime() > nowMs) {
      return record(deny(DECISION.POLICY_EXPIRED, "policy_not_yet_effective"));
    }
    if (policy.breaker_state === "open") {
      return record(deny(DECISION.BREAKER_OPEN, policy.breaker_reason || "circuit_breaker_open"));
    }
    if (policy.mode !== POLICY_MODE.AUTO_EXECUTE) {
      // Not a failure: a recommend-only or human-required policy evaluating to
      // "a human should look at this" is the policy working.
      return record(deny(DECISION.HUMAN_REQUIRED, `policy_mode_is_${policy.mode}`));
    }

    // ── 7–11. Operation eligibility, RE-CHECKED. ─────────────────────
    //
    // §1: "Do not assume an operation remains automatable merely because Phase
    // 4 described it that way." The policy was validated when it was created;
    // the registry may have changed since. This is the check that matters,
    // because it runs immediately before the action.
    if (!hasOperation(context.operationId)) {
      return record(deny(DECISION.OPERATION_UNAVAILABLE, "operation_not_registered"));
    }
    const operation = getOperation(context.operationId);
    const eligibility = evaluateAutomationEligibility(operation);
    if (!eligibility.eligible) {
      return record(deny(DECISION.NOT_ELIGIBLE, eligibility.reasons.join(",")));
    }

    // ── 12. Scope. ───────────────────────────────────────────────────
    let scope;
    try {
      scope = coerceScope(context.scopeRef);
    } catch {
      return record(deny(DECISION.NOT_ELIGIBLE, "policy_scope_unparseable"));
    }
    if (scope.type !== operation.scopeType) {
      return record(deny(DECISION.NOT_ELIGIBLE, `policy_scope_type_${scope.type}_does_not_match_operation`));
    }

    // ── 13. Attempt limits (§37). ────────────────────────────────────
    if (!simulate) {
      const hourAgo = new Date(nowMs - 3_600_000).toISOString();
      const perHour = await model.countAttempts({ policyId: policy.id, sinceIso: hourAgo });
      if (perHour >= policy.max_attempts_per_hour) {
        return record(deny(DECISION.ATTEMPT_LIMIT, `hourly_attempt_limit_${policy.max_attempts_per_hour}_reached`));
      }
      if (incident) {
        const perIncident = await model.countAttempts({
          policyId: policy.id, sinceIso: incident.declared_at, incidentId: incident.id,
        });
        if (perIncident >= policy.max_attempts_per_incident) {
          return record(deny(DECISION.ATTEMPT_LIMIT, `incident_attempt_limit_${policy.max_attempts_per_incident}_reached`));
        }
      }
    }

    // ── 14–16. Conditions, including freshness and cooldown. ─────────
    const bundle = { ...evidence, nowMs, policy, incident, operationId: context.operationId, scopeRef: context.scopeRef };
    const evaluation = evaluateConditions(policy.conditions, bundle);
    const conditionState = conditionStateOf(evaluation.results);
    const fingerprint = decisionFingerprint({ ...context, conditionState });

    if (!evaluation.met) {
      const stale = evaluation.failed.find((result) => result.reason === "evidence_is_stale");
      const dependency = evaluation.failed.find((result) => result.reason === "dependency_not_healthy_enough");
      const conflicting = evaluation.failed.find((result) => result.reason === "an_open_run_already_exists_for_this_scope");
      const cooldown = evaluation.failed.find((result) => result.reason === "cooldown_has_not_elapsed");
      const verdict =
        stale ? deny(DECISION.EVIDENCE_STALE, stale.reason)
          : dependency ? deny(DECISION.DEPENDENCY_UNAVAILABLE, dependency.reason)
            : conflicting ? deny(DECISION.CONFLICTING_RUN, conflicting.reason)
              : cooldown ? deny(DECISION.COOLDOWN, cooldown.reason)
                : deny(DECISION.CONDITION_NOT_MET, evaluation.failed.map((r) => r.reason).join(","));
      return record(verdict, { conditions: evaluation.results, fingerprint });
    }

    // ── 17. Preview (§72). Produced even though nobody is looking. ───
    let previewPayload = null;
    if (operation.preview?.build) {
      try {
        const previewed = await preview({
          operationId: context.operationId,
          actor: automationActor({ id: AUTOMATION_IDENTITY.actorId, policyId: policy.id, policyVersion: policy.version }),
          legacyActor: null,
          params: {},
          authorization: automationAuthorization(policy, scope),
        });
        previewPayload = previewed.preview;
      } catch (error) {
        // A preview that cannot be produced is not a reason to proceed blind.
        return record(deny(DECISION.OPERATION_UNAVAILABLE, `preview_failed:${error.code || "unknown"}`), {
          conditions: evaluation.results, fingerprint,
        });
      }
    }

    // ── 18. The durable decision, BEFORE the effect (§100). ──────────
    const allowed = await record(
      { decision: DECISION.ALLOWED, reason: "all_conditions_satisfied" },
      { conditions: evaluation.results, previewPayload, fingerprint, evidenceRefs: evidence.evidenceRefs || [] },
    );
    if (simulate) return { ...allowed, wouldFire: true };
    if (allowed.alreadyFired) {
      // §69/§70. The unique index refused a second ALLOWED decision for this
      // fingerprint, which means unchanged evidence already caused an action.
      // That is the idempotency guarantee working, not an error.
      return { ...allowed, decision: DECISION.DENIED, reason: "already_fired_for_this_evidence", executed: false };
    }

    return act({ policy, operation, scope, incident, decision: allowed, incidentService, correlationId, now });
  }

  /**
   * Execute through the operation engine and apply §102's outcome invariant.
   */
  async function act({ policy, operation, scope, incident, decision, incidentService, correlationId, now }) {
    const actor = automationActor({
      id: AUTOMATION_IDENTITY.actorId, policyId: policy.id, policyVersion: policy.version,
    });
    const authorization = automationAuthorization(policy, scope);

    if (incident && incidentService) {
      await incidentService.record(incident.id, {
        actor, eventType: TIMELINE_EVENT.OPERATION_ATTEMPTED,
        summary: `Automation is performing ${operation.operationId} on ${serializeScope(scope)} under policy ${policy.policy_key}.`,
        detail: { policyKey: policy.policy_key, policyVersion: policy.version, decisionId: decision.decisionId },
        correlationId,
      }).catch(() => {});
    }

    let outcome;
    let failure = null;
    try {
      outcome = await execute({
        operationId: operation.operationId,
        actor,
        legacyActor: null,
        session: null,
        params: {},
        authorization,
        automation: { policyId: policy.id, policyVersion: policy.version, identity: AUTOMATION_IDENTITY.actorId },
        incidentId: incident?.id ?? null,
        ipAddress: null,
      });
    } catch (error) {
      failure = error;
      outcome = error.outcome || null;
    }

    const runId = outcome?.run?.id ?? failure?.evidence?.runId ?? null;
    if (runId) await model.attachRunToDecision(decision.decisionId, runId).catch(() => {});

    const lifecycle = outcome?.state?.lifecycleState ?? LIFECYCLE_STATE.FAILED_AFTER_EFFECT;
    const verified = Boolean(outcome?.ok) && lifecycle === LIFECYCLE_STATE.COMPLETED;
    const openOutcome = OPEN_STATES.has(lifecycle);

    // ── The circuit breaker (§38, §39). ──────────────────────────────
    //
    // An OPEN outcome trips it immediately rather than counting toward a
    // threshold. §39: an automated operation landing in `failed_after_effect`,
    // `verification_failed` or `reconciliation_required` "must stop that
    // policy's automatic action loop". Not eventually — now. Something may
    // have happened and nobody knows what; trying again would be adding an
    // unknown to an unknown.
    const consecutive = verified ? 0 : Number(policy.consecutive_failures || 0) + 1;
    const tripReason = openOutcome
      ? `operation_outcome_${lifecycle}`
      : consecutive >= policy.max_consecutive_failures
        ? `consecutive_failures_${consecutive}`
        : null;

    await model.updatePolicy(policy.id, {
      last_fired_at: new Date(now).toISOString(),
      last_evaluated_at: new Date(now).toISOString(),
      consecutive_failures: consecutive,
      ...(tripReason
        ? { breaker_state: "open", breaker_tripped_at: new Date().toISOString(), breaker_reason: tripReason }
        : {}),
    }).catch((error) => logger.error({ err: error, context: "automation" }, "Policy state write failed after action"));

    if (incident && incidentService) {
      await incidentService.record(incident.id, {
        actor,
        eventType: verified ? TIMELINE_EVENT.OPERATION_VERIFIED : TIMELINE_EVENT.OPERATION_FAILED,
        summary: verified
          ? `${operation.operationId} completed and was verified.`
          : `${operation.operationId} ended ${lifecycle}. Automation for this policy has stopped.`,
        detail: {
          lifecycleState: lifecycle,
          effectState: outcome?.state?.effectState ?? null,
          verification: outcome?.verification ?? null,
          breakerTripped: Boolean(tripReason),
          breakerReason: tripReason,
          error: failure ? { code: failure.code, message: failure.message } : null,
        },
        evidenceRefs: runId ? [`run:${runId}`] : [],
        correlationId,
      }).catch(() => {});

      // §42/§102. A verified action starts a monitoring window; anything else
      // escalates to a human.
      if (verified) {
        await incidentService.transition(incident.id, "recovering", {
          actor, summary: "An automated operation completed and was verified.",
        }).catch(() => {});
        await incidentService.transition(incident.id, "monitoring", {
          actor, summary: "Watching the affected systems before this may resolve.",
        }).catch(() => {});
      } else {
        await incidentService.transition(incident.id, "investigating", {
          actor, summary: "Automation stopped after an uncertain or failed outcome. A person is required.",
        }).catch(() => {});
      }
    }

    return {
      ...decision,
      executed: true,
      verified,
      runId,
      lifecycleState: lifecycle,
      effectState: outcome?.state?.effectState ?? null,
      verification: outcome?.verification ?? null,
      breakerTripped: Boolean(tripReason),
      breakerReason: tripReason,
      error: failure ? { code: failure.code, message: failure.message } : null,
    };
  }

  return Object.freeze({ evaluate, act });
}

/**
 * The authorization object an automation actor presents.
 *
 * Shaped like a delegation on purpose — `resolveCapability` takes one
 * authorization slot for both — but carrying a POLICY rather than a grant. It
 * deliberately has no `capabilities` set: an owner grant is a set of named
 * capabilities, while a policy authorizes exactly ONE operation, and the
 * operation's own capability is what gets checked.
 */
export function automationAuthorization(policy, scope) {
  return Object.freeze({
    kind: "automation_policy",
    active: true,
    policyId: String(policy.id),
    policyVersion: policy.version,
    actorId: AUTOMATION_IDENTITY.actorId,
    scopeRef: serializeScope(scope),
    operationId: policy.operation_id,
    state: "active",
  });
}

export const automationRunner = createAutomationRunner();
