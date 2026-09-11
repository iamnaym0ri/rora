// RORA CONTROL PLANE — Phase 2, Core F. THE STANDARD OPERATION LIFECYCLE.
//
// One function runs every registered operation, and the OPERATION DEFINITION
// decides which stages apply:
//
//     DISCOVER → PREVIEW → AUTHORIZE → INTENT → DURABLE RUN
//              → EXECUTE → VERIFY → RECONCILE → FINALIZE → AUDIT
//
// A read-only inspection touches four of those. A security-critical break-glass
// touches all ten. Nothing in a route decides that; `riskPolicy(operation.risk)`
// does, which is what makes §9's "risk classification must affect behavior"
// mechanical rather than aspirational.
//
// ─── WHAT THIS DOES NOT DO ──────────────────────────────────────────────────
//
// It does not replace `privilegePolicyGate.assertCan`, and it does not replace
// `executionIntentService.consumeIntent`. Both still run, both still own their
// decision, and the engine calls them in the order Phase 1 established. §24 is
// explicit that the new architecture must make the existing primitives feel
// like components of one system rather than parallel inventions — so the intent
// binding material is passed through UNCHANGED from the route, byte-for-byte
// identical to what the Admin frontend hashed when it requested the intent.
// Rebinding the intent to the control plane's own canonical scope would have
// been tidier and would have broken every existing operator's console.
//
// The canonical identity still reaches durable evidence: the run row carries
// `operation_id` and `scope_ref`, and the intent reaches them through
// `consumed_by_run_id`. That link is made where both facts are known at once.
//
// ─── THE ORDER OF THE LAST FOUR STEPS IS LOAD-BEARING ───────────────────────
//
//     markExecuted → verify → REQUIRED AUDIT → completeVerifiedRun
//
// The audit write comes BEFORE the run is finalized, not after. Phase 1's rule
// is that a critical effect may not return success when its evidence cannot be
// persisted; if the audit came last, a failed audit would leave a run already
// marked `completed` and a caller already holding a success. Writing it while
// the run is still `executed` means an audit failure can push the run to
// `reconciliation_required` — effect applied, evidence missing, operator
// notified — which is the only honest description of that state.

import { assertCan } from "../moderationArch/privilege/privilegePolicyGate.js";
import * as auditService from "../moderationArch/privilege/privilegeAuditService.js";
import * as executionIntentService from "../moderationArch/privilege/executionIntentService.js";
import * as opsRunLedger from "../moderationArch/privilege/opsRunLedgerService.js";
import { logger } from "../shared/logger.js";

import { ACTOR_KIND, humanBehind, toAuditActor } from "./actor.js";
import { evaluateAutomationEligibility } from "./automationContract.js";
import { supportModel } from "../verseSupportArch/supportService.js";
import {
  AVAILABILITY_REASON,
  AVAILABILITY_STATE,
  availability,
  availableNow,
  foldAvailability,
} from "./availability.js";
import { resolveCapability } from "./authority.js";
import { getCapability, READ_SENSITIVITY } from "./capabilityRegistry.js";
import {
  beginEvidence,
  noteAudit,
  noteIntent,
  notePreview,
  noteRun,
  projectEvidence,
} from "./evidence.js";
import {
  GENERIC_INVOCATION,
  MIGRATION_STATUS,
  getOperation,
  listOperations,
  projectOperation,
} from "./operationRegistry.js";
import { RISK_LEVEL, VERIFICATION_REQUIREMENT, isReadRisk, riskPolicy } from "./risk.js";
import { EFFECT_STATE, LIFECYCLE_STATE, describeRunState } from "./runState.js";
import { serializeScope } from "./scope.js";

export class ControlPlaneError extends Error {
  constructor(code, message, { status = 400, evidence = null, detail = null } = {}) {
    super(message);
    this.name = "ControlPlaneError";
    this.code = code;
    this.status = status;
    this.evidence = evidence;
    this.detail = detail;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// DISCOVER
// ────────────────────────────────────────────────────────────────────────────

/**
 * What can this actor do, and where it cannot, why.
 *
 * Availability is computed per (operation, actor) and never cached: a cached
 * authority answer is an authority answer that outlives the tier change that
 * should have invalidated it.
 */
export function operationAvailability(operation, actor, { delegation = null } = {}) {
  const answers = [];

  // PHASE 4 — an owner-granted operation is `unauthorized` for everyone with no
  // grant, INCLUDING Root, and the reason names the moat rather than a tier.
  // §49: do not expose controls the operator cannot legitimately perform as if
  // they were actionable.
  if (operation.requiresOwnerGrant && !delegation?.active) {
    answers.push(availability(AVAILABILITY_STATE.UNAUTHORIZED, AVAILABILITY_REASON.OWNER_GRANT_REQUIRED, {
      delegationState: delegation?.state ?? "no_grant_presented",
      unlockedBy: "verse_owner_grant",
    }));
  }

  if (operation.migrationStatus === MIGRATION_STATUS.DECLARED) {
    answers.push(availability(AVAILABILITY_STATE.NOT_IMPLEMENTED, AVAILABILITY_REASON.ADAPTER_MISSING, {
      // Not a dead end — the operation IS reachable, just not through here.
      servedBy: operation.httpPath,
      migrationNote: operation.migrationNote,
    }));
  }

  let scope = null;
  try {
    scope = operation.buildScope({});
  } catch {
    // A scope that cannot be built without parameters is not an error at
    // discovery time — it means the operation is parameterised. Authority is
    // then answered against the platform scope for the listing only, and
    // re-answered for real against the built scope at execute time.
    scope = null;
  }

  if (scope) {
    const decision = resolveCapability({ actor, capabilityId: operation.capability, scope, delegation });
    answers.push(decision.availability);
  }

  if (!answers.length) return availableNow();
  return foldAvailability(answers);
}

export function discoverOperations(actor, { delegation = null } = {}) {
  return listOperations().map((operation) => ({
    ...projectOperation(operation),
    availability: operationAvailability(operation, actor, { delegation }),
  }));
}

// ────────────────────────────────────────────────────────────────────────────
// PREVIEW
// ────────────────────────────────────────────────────────────────────────────

/**
 * Build the preview an operator reviews, and the fingerprint that binds it.
 *
 * §11.1: preview information used for a dangerous approval must be bindable to
 * the later execution intent. The fingerprint returned here is exactly what
 * `executionIntentService.hashPreviewFingerprint` computes, so the caller can
 * hand the same payload to intent issuance and the binding holds.
 */
export async function previewOperation({ operationId, actor, legacyActor, params = {}, ipAddress = null, delegation = null, authorization = null }) {
  const operation = getOperation(operationId);
  const policy = riskPolicy(operation.risk);

  if (!operation.preview?.build) {
    throw new ControlPlaneError("preview_unsupported", "This operation does not support a preview", { status: 400 });
  }

  const scope = operation.buildScope(params);
  assertScopeType(operation, scope);

  // A human's tier gate. Automation has no tier and no legacy actor, so there
  // is nothing here for it to pass — its authority is the policy, checked by
  // `resolveCapability` on the line below.
  if (operation.action && actor?.kind !== ACTOR_KIND.AUTOMATION) {
    assertCan(legacyActor, operation.action, { ipAddress, sessionId: actor?.sessionId || null });
  }
  const decision = resolveCapability({ actor, capabilityId: operation.capability, scope, delegation, authorization });
  if (!decision.allowed) {
    throw new ControlPlaneError(decision.reason, decision.availability.text, { status: 403, detail: decision.detail });
  }

  const payload = await operation.preview.build(params);
  return {
    operationId,
    scopeRef: serializeScope(scope),
    risk: operation.risk,
    reversible: operation.reversible,
    idempotent: operation.idempotent,
    typedAck: operation.typedAck,
    requiresReason: policy.requiresReason,
    requiresExecutionIntent: policy.requiresExecutionIntent,
    dependencies: [],
    preview: payload,
    previewFingerprint: executionIntentService.hashPreviewFingerprint(payload),
  };
}

// ────────────────────────────────────────────────────────────────────────────
// EXECUTE — the whole lifecycle
// ────────────────────────────────────────────────────────────────────────────

/**
 * @param {object} input
 * @param {string} input.operationId
 * @param {object} input.actor          control-plane actor (actor.js)
 * @param {object} input.legacyActor    req.privilegedActor — the policy gate's input
 * @param {object} input.session        req.privilegedSession
 * @param {object} input.params         operation parameters
 * @param {string|null} input.reason    operator purpose; required by risk policy
 * @param {string|null} input.typedAck  strong acknowledgement; required by risk policy
 * @param {object|null} input.intent    Phase 1 intent binding material, passed through unchanged
 * @param {string|null} input.intentToken
 * @param {boolean} input.viaGenericEndpoint
 */
export async function executeOperation({
  operationId,
  actor,
  legacyActor,
  session,
  params = {},
  reason = null,
  typedAck = null,
  intent = null,
  intentToken = null,
  previewPayload = undefined,
  ipAddress = null,
  requestId = null,
  viaGenericEndpoint = false,
  // PHASE 4 — the resolved owner grant, loaded by the route from the support
  // service. A plain checked value, never a lookup the engine performs: the
  // authorization path stays synchronous and testable with no database.
  delegation = null,
  // PHASE 5 — the automation policy authorization, produced by the runner after
  // its safety gate. Same shape, different authorizer. `automation` carries the
  // attribution written onto the run row; `incidentId` links the run to the
  // incident it was performed under, which is what makes §84's "are there open
  // runs for this incident" answerable at all.
  authorization = null,
  automation = null,
  incidentId = null,
}) {
  const operation = getOperation(operationId);
  const policy = riskPolicy(operation.risk);
  const capability = getCapability(operation.capability);

  const scope = operation.buildScope(params);
  assertScopeType(operation, scope);
  const scopeRef = serializeScope(scope);

  const evidence = beginEvidence({
    operationId,
    capabilityId: operation.capability,
    actor,
    scopeRef,
    requestId,
  });
  if (previewPayload !== undefined) {
    notePreview(evidence, executionIntentService.hashPreviewFingerprint(previewPayload));
  }

  const fail = (code, message, status = 403, detail = null) =>
    new ControlPlaneError(code, message, { status, detail, evidence: projectEvidence(evidence) });

  // ── 0. Is this even a legal way to reach this operation? ─────────────────
  if (operation.migrationStatus !== MIGRATION_STATUS.ENGINE) {
    throw fail("operation_not_migrated",
      `${operationId} is registered but not yet run by the control-plane engine. Use ${operation.httpPath || "its dedicated route"}.`,
      501);
  }
  if (viaGenericEndpoint && operation.genericInvocation !== GENERIC_INVOCATION.ALLOWED) {
    throw fail("generic_invocation_denied",
      "This operation must be invoked through its dedicated route.", 403);
  }

  // ── 0a. PHASE 5 — automation eligibility, RE-CHECKED at the engine. ──────
  //
  // The runner already ran this. It runs again here because the runner is one
  // caller and this is the only door: a future scheduler, a test, or a route
  // that builds an automation actor by hand must meet the same refusal. §27's
  // "sensitive_mutation, high_blast and security_critical are not automatable"
  // is enforced where the operation actually happens, not only where it was
  // decided.
  const isAutomationActor = actor?.kind === ACTOR_KIND.AUTOMATION;
  if (isAutomationActor) {
    // §26/§87. Absolute, and checked before anything that could satisfy it:
    // automation may not receive, approve, use, or request an owner grant.
    if (operation.requiresOwnerGrant) {
      throw fail("automation_may_not_hold_owner_grant",
        "Automation has no path into a Verse. This operation reads inside one and requires a human owner grant.",
        403, { operationId, actorKind: actor.kind });
    }
    const eligibility = evaluateAutomationEligibility(operation);
    if (!eligibility.eligible) {
      throw fail("operation_not_automatable",
        `${operationId} may not be performed by automation: ${eligibility.reasons.join(", ")}.`,
        403, { operationId, reasons: eligibility.reasons });
    }
    if (!automation?.policyId) {
      throw fail("automation_policy_attribution_required",
        "An automated run must name the policy that authorized it.", 400);
    }
    if (intentToken || intent) {
      // §31. Not "ignored" — refused. A caller trying to hand automation a
      // human's execution intent is doing the exact thing the phase forbids.
      throw fail("automation_carries_no_intent",
        "An execution intent is a person's proof of deliberate intent. Automation does not present one.", 400);
    }
  }

  // ── 0b. PHASE 4 — an owner-granted operation demands a delegate. ─────────
  //
  // Checked before the tier gate on purpose. A human actor arriving at a
  // `verse-internal` operation has not made a small mistake to be caught by a
  // capability denial three steps later; they have arrived at the moat, and the
  // refusal should say exactly that.
  if (operation.requiresOwnerGrant) {
    if (actor?.kind !== ACTOR_KIND.VERSE_OWNER_DELEGATE) {
      throw fail("owner_grant_required",
        "This reads inside a Verse. It requires an owner grant, which no platform tier substitutes for.", 403,
        { operationId, delegationState: delegation?.state ?? "no_grant_presented" });
    }
    if (!delegation?.active) {
      // The refusal is RECORDED in the owner's history, not just returned.
      // §28: an owner should be able to see attempts, not only successes.
      await recordSupportAccess({
        operation, evidence, actor, delegation, reason: null, outcome: "denied",
        denialReason: delegation?.state ? `grant_${delegation.state}` : "no_grant",
      });
      throw fail("owner_grant_required",
        delegation?.state === "expired" ? "That owner grant has expired."
          : delegation?.state === "revoked" ? "The owner revoked that grant."
            : "No live owner grant covers this Verse for you.",
        403, { delegationState: delegation?.state ?? "no_grant_presented" });
    }
  }

  // ── 1. Phase 1's tier gate. First, unchanged, still authoritative. ───────
  //
  // For a delegated operation the tier gate runs against the HUMAN behind the
  // delegate — the operator is still the operator (§30) — and the action it
  // checks sits at `mod` deliberately, so the tier can never be the reason a
  // delegated read is refused. That refusal must come from the grant.
  //
  // PHASE 5 — skipped for automation, which has no tier and therefore nothing
  // for a tier gate to read. This is NOT a relaxation: the capability gate on
  // the next line only admits an automation actor where the capability's own
  // `allowedActorKinds` names it, so the set of things automation may do is
  // declared per capability rather than inherited from an operator's rank.
  if (operation.action && !isAutomationActor) {
    assertCan(legacyActor, operation.action, { ipAddress, sessionId: session?.id || null });
  }

  // ── 2. Capability × scope × actor kind × grant. Where the moat is enforced. ──
  const decision = resolveCapability({ actor, capabilityId: operation.capability, scope, delegation, authorization });
  if (!decision.allowed) {
    await writeDenialEvidence({ operation, evidence, actor, scopeRef, reasonCode: decision.reason, ipAddress, session });
    if (operation.requiresOwnerGrant) {
      await recordSupportAccess({
        operation, evidence, actor, delegation, reason, outcome: "denied", denialReason: decision.reason,
      });
    }
    throw fail(decision.reason, decision.availability.text, 403, decision.detail);
  }

  // ── 3. Approval requirements the risk level demands. ─────────────────────
  if (policy.requiresTypedAck && operation.typedAck) {
    if (String(typedAck || "").trim().toUpperCase() !== operation.typedAck.toUpperCase()) {
      throw fail("typed_ack_required", `Type ${operation.typedAck} to confirm this operation`, 400);
    }
  }
  if (policy.requiresReason && !String(reason || "").trim()) {
    throw fail("reason_required",
      isReadRisk(operation.risk)
        ? "A purpose is required before this data may be read."
        : "A reason is required.",
      400);
  }
  if (policy.previewBinding === "required" && previewPayload === undefined) {
    throw fail("preview_required", "This operation must be previewed before it is executed.", 400);
  }

  // ── 4. SENSITIVE READ: the audit precedes the disclosure. ────────────────
  //
  // Writing it afterwards would mean a read that crashed on its way back left
  // no record that it happened — and it did happen; the data was fetched. §16
  // asks for read access to be recorded, and "recorded if the response
  // succeeds" is not that.
  if (isReadRisk(operation.risk) && capability.readSensitivity !== READ_SENSITIVITY.NONE
    && policy.auditDurability === "required") {
    await writeRequiredAudit({
      operation,
      evidence,
      actor,
      scopeRef,
      actionType: operation.auditAction,
      payload: {
        phase: "pre_read",
        reason,
        params: redactParams(params),
        readSensitivity: capability.readSensitivity,
        // §29's correlation set, on the row itself.
        grantId: delegation?.active ? delegation.grantId : null,
        authoritySource: delegation?.active ? "verse_owner_grant" : "human_tier",
      },
      ipAddress,
      session,
    });

    // PHASE 4 — THE OWNER'S COPY, written before the disclosure.
    //
    // The platform audit row above satisfies §29. This one satisfies §28, and
    // they are genuinely different records for different readers: the operator
    // audit is platform-wide and operator-identified; this is Verse-scoped and
    // is what an owner sees. It throws on failure for the same reason the audit
    // does — if the owner's history cannot record the read, the read does not
    // happen.
    if (operation.requiresOwnerGrant) {
      try {
        await recordSupportAccess({ operation, evidence, actor, delegation, reason, outcome: "allowed" });
      } catch (error) {
        // Typed, so the route answers with the same shape an audit failure
        // produces. The RESULT is identical either way — nothing is disclosed —
        // but an operator deserves a code that names which record failed.
        throw new ControlPlaneError("verse_support_history_unavailable",
          "The owner's access history could not record this read, so it was not performed.",
          { status: 503, evidence: projectEvidence(evidence), detail: { cause: error?.message || String(error) } });
      }
    }
  }

  // ── 5. Execution intent. Phase 1's binding material, untouched. ──────────
  let intentId = null;
  if (policy.requiresExecutionIntent && isAutomationActor) {
    // Unreachable through the eligibility gate — every risk level that demands
    // an intent is also non-automatable — but if that ever stops being true,
    // the answer is to refuse the automation, never to mint a machine intent.
    throw fail("automation_cannot_satisfy_execution_intent",
      "This operation requires a person's execution intent, so automation may not perform it.", 403);
  }
  if (policy.requiresExecutionIntent) {
    if (!intentToken) {
      throw fail("execution_intent_required", "A fresh action-bound execution intent is required.", 403);
    }
    try {
      const consumed = await executionIntentService.consumeIntent({
        plaintextToken: intentToken,
        actor: legacyActor,
        session,
        action: intent?.action ?? operation.action,
        targetType: intent?.targetType ?? null,
        targetId: intent?.targetId ?? null,
        scope: intent?.scope ?? {},
        previewPayload: intent?.previewPayload,
        ipAddress,
      });
      intentId = consumed.intentId;
      noteIntent(evidence, intentId);
    } catch (error) {
      throw new ControlPlaneError(error.code || "intent_denied", error.message, {
        status: error.status || 403,
        detail: error.details || null,
        evidence: projectEvidence(evidence),
      });
    }
  }

  // ── 6. Durable run BEFORE any effect. No start row → no effect. ──────────
  let run = null;
  if (policy.requiresDurableRun) {
    try {
      run = await opsRunLedger.startRun({
        commandKey: operation.action || operationId,
        actor: legacyActor,
        session,
        scope: intent?.scope ?? { operationId, params: redactParams(params) },
        intentId,
        ipAddress,
        previewPayload,
        operationId,
        scopeRef,
        controlPlaneCorrelationId: evidence.correlationId,
        automation: isAutomationActor
          ? { policyId: automation.policyId, policyVersion: automation.policyVersion ?? null, identity: automation.identity }
          : null,
        incidentId,
      });
      noteRun(evidence, run.id);
    } catch (error) {
      logger.error({ err: error, operationId, context: "controlPlane" }, "durable run could not be started");
      throw new ControlPlaneError("ops_run_unavailable",
        "Durable run evidence could not be recorded, so the operation was not attempted.",
        { status: 503, evidence: projectEvidence(evidence) });
    }
  }

  // ── 7. Pre-effect marker for anything not safely repeatable. ─────────────
  if (run && !operation.idempotent) {
    try {
      await opsRunLedger.markEffectPossible(run.id);
    } catch (error) {
      // The marker is the honesty mechanism; without it the run cannot record
      // that an effect may have occurred. Refuse rather than proceed blind.
      logger.error({ err: error, runId: run.id, context: "controlPlane" }, "pre-effect marker failed");
      throw new ControlPlaneError("ops_run_unavailable",
        "The pre-effect marker could not be written, so the operation was not attempted.",
        { status: 503, evidence: projectEvidence(evidence) });
    }
  }

  // ── 8. EXECUTE. The one line that touches the domain. ────────────────────
  const ctx = {
    ipAddress,
    sessionId: session?.id || null,
    stepUpVerified: Boolean(intentId),
    correlationId: evidence.correlationId,
  };
  let result;
  try {
    result = await operation.adapter({ actor, legacyActor, scope, params, ctx, session });
  } catch (error) {
    await recordAdapterFailure({ run, operation, error });
    await writeBestEffortAudit({
      operation, evidence, actor, scopeRef,
      actionType: `${operation.auditAction}_failed`,
      payload: { error: error?.message || String(error), preEffect: Boolean(error?.preEffect) },
      ipAddress, session,
    });
    throw new ControlPlaneError(error.code || "operation_failed", error.message || "Operation failed", {
      status: error.status || 500,
      evidence: projectEvidence(evidence, { expectRun: Boolean(run), expectIntent: Boolean(intentId) }),
    });
  }

  if (run) await opsRunLedger.markExecuted(run.id, summarize(result));

  // ── 9. VERIFY. "It returned" is not "it worked". ─────────────────────────
  let verification = null;
  if (typeof operation.verify === "function") {
    verification = await operation.verify({ actor, scope, params, result });
  } else if (policy.verification === VERIFICATION_REQUIREMENT.REQUIRED) {
    verification = { outcome: "inconclusive", evidence: { reason: "no_verifier_declared" } };
  }

  // ── 10. REQUIRED AUDIT, while the run is still open. ────────────────────
  if (policy.auditDurability === "required") {
    try {
      await writeRequiredAudit({
        operation, evidence, actor, scopeRef,
        actionType: operation.auditAction,
        payload: { phase: "effect", reason, params: redactParams(params), verification, runId: run?.id ?? null },
        ipAddress, session,
      });
    } catch (error) {
      if (run) {
        await opsRunLedger.requireReconciliation(run.id, {
          reason: "audit_persistence_failed",
          verification,
          from: LIFECYCLE_STATE.EXECUTED,
          effectState: EFFECT_STATE.EFFECT_APPLIED,
        }).catch(() => {});
      }
      throw new ControlPlaneError("privilege_audit_unavailable",
        "The effect was applied but its evidence could not be persisted. This run is open for reconciliation.",
        { status: 503, evidence: projectEvidence(evidence, { expectRun: Boolean(run), expectIntent: Boolean(intentId) }) });
    }
  } else {
    await writeBestEffortAudit({
      operation, evidence, actor, scopeRef,
      actionType: operation.auditAction,
      payload: { phase: "effect", reason, params: redactParams(params), verification, runId: run?.id ?? null },
      ipAddress, session,
    });
  }

  // ── 11. FINALIZE against the verification outcome. ──────────────────────
  const outcome = verification?.outcome ?? "verified";
  let runState = { lifecycleState: LIFECYCLE_STATE.COMPLETED, effectState: EFFECT_STATE.EFFECT_APPLIED };

  if (outcome === "failed") {
    if (run) runState = await opsRunLedger.markVerificationFailed(run.id, verification);
    return finish({ ok: false, operation, result, verification, evidence, runState, run, intentId });
  }

  if (outcome === "inconclusive" && policy.reconcileOnUncertainty) {
    if (run) {
      runState = await opsRunLedger.requireReconciliation(run.id, {
        reason: "verification_inconclusive",
        verification,
        from: LIFECYCLE_STATE.EXECUTED,
        effectState: EFFECT_STATE.EFFECT_POSSIBLE,
      });
    }
    return finish({ ok: false, operation, result, verification, evidence, runState, run, intentId });
  }

  if (run) {
    runState = await opsRunLedger.completeVerifiedRun(run.id, { summary: summarize(result), verification });
  } else {
    // A read-only operation has no run, so there is no durable lifecycle to
    // report. Say `no_effect` rather than inventing a completion record.
    runState = { lifecycleState: LIFECYCLE_STATE.COMPLETED, effectState: EFFECT_STATE.NO_EFFECT };
  }
  return finish({ ok: true, operation, result, verification, evidence, runState, run, intentId });
}

// ────────────────────────────────────────────────────────────────────────────
// Internals
// ────────────────────────────────────────────────────────────────────────────

function finish({ ok, operation, result, verification, evidence, runState, run, intentId }) {
  return {
    ok,
    operationId: operation.operationId,
    risk: operation.risk,
    result,
    verification,
    run: run ? { id: run.id, ...describeRunState(runState.lifecycleState, runState.effectState) } : null,
    state: describeRunState(runState.lifecycleState, runState.effectState),
    evidence: projectEvidence(evidence, { expectRun: Boolean(run), expectIntent: Boolean(intentId) }),
  };
}

function assertScopeType(operation, scope) {
  if (scope.type !== operation.scopeType) {
    throw new ControlPlaneError("scope_type_mismatch",
      `${operation.operationId} operates on ${operation.scopeType}; a ${scope.type} scope was built.`,
      { status: 400 });
  }
}

/**
 * A failed adapter, recorded truthfully.
 *
 * `error.preEffect === true` is the ONLY way a caller may assert nothing
 * happened, and only an adapter that validated before touching anything may set
 * it. Everything else is `failed_after_effect` + `effect_possible`, because the
 * alternative is a run row that says "nothing happened" on the strength of a
 * guess — which is the exact defect §12 names.
 */
async function recordAdapterFailure({ run, operation, error }) {
  if (!run) return;
  try {
    if (error?.preEffect === true) {
      await opsRunLedger.failBeforeEffect(run.id, error);
    } else {
      await opsRunLedger.failAfterEffect(run.id, error, {
        effectState: EFFECT_STATE.EFFECT_POSSIBLE,
        from: LIFECYCLE_STATE.STARTED,
      });
    }
  } catch (writeError) {
    logger.error({ err: writeError, runId: run.id, operationId: operation.operationId, context: "controlPlane" },
      "could not record adapter failure on the run");
  }
}

function auditFields({ operation, evidence, actor, scopeRef }) {
  const projected = toAuditActor(actor);
  return {
    ...projected.audit,
    controlPlaneActor: projected.controlPlaneActor,
    targetType: operation.auditTargetType,
    targetId: scopeRef,
    correlationId: evidence.correlationId,
    operationId: operation.operationId,
    scopeRef,
  };
}

async function writeRequiredAudit({ operation, evidence, actor, scopeRef, actionType, payload, ipAddress, session }) {
  await auditService.recordAuditEventRequired({
    ...auditFields({ operation, evidence, actor, scopeRef }),
    actionType,
    payload,
    ipAddress,
    sessionId: session?.id || null,
    stepUpVerified: Boolean(evidence.intentId),
  });
  noteAudit(evidence, actionType, true);
}

async function writeBestEffortAudit({ operation, evidence, actor, scopeRef, actionType, payload, ipAddress, session }) {
  const written = await auditService.recordAuditEvent({
    ...auditFields({ operation, evidence, actor, scopeRef }),
    actionType,
    payload,
    ipAddress,
    sessionId: session?.id || null,
    stepUpVerified: Boolean(evidence.intentId),
  });
  noteAudit(evidence, actionType, Boolean(written?.ok));
}

/**
 * Append to the OWNER-VISIBLE access history.
 *
 * Denials are best-effort; allowances are required. The asymmetry is
 * deliberate: a refused attempt did not disclose anything, so failing to record
 * it is a gap in the history rather than an undisclosed disclosure — and making
 * it fatal would mean a support-store outage could block a refusal, which turns
 * an audit failure into an authorization failure in the wrong direction.
 */
async function recordSupportAccess({ operation, evidence, actor, delegation, reason, outcome, denialReason = null }) {
  const human = humanBehind(actor);
  const grantId = delegation?.grantId ?? null;
  const verseId = delegation?.verseId ?? actor?.verseId ?? null;
  if (!grantId || !verseId || !human?.id) return;
  const write = supportModel.recordAccessEvent({
    grantId,
    verseId,
    actorAccountId: human.id,
    actorTier: human.tier,
    capabilityId: operation.capability,
    operationId: operation.operationId,
    purpose: String(reason || delegation?.purpose || "unstated").slice(0, 2000),
    correlationId: evidence.correlationId,
    outcome,
    denialReason,
  });
  if (outcome === "allowed") {
    await write;
    return;
  }
  await write.catch((error) =>
    logger.warn({ err: error, grantId, context: "controlPlane" }, "support access denial event not recorded"));
}

async function writeDenialEvidence({ operation, evidence, actor, scopeRef, reasonCode, ipAddress, session }) {
  await writeBestEffortAudit({
    operation, evidence, actor, scopeRef,
    actionType: "control_plane_operation_denied",
    payload: { reason: reasonCode, capability: operation.capability, risk: operation.risk },
    ipAddress, session,
  });
}

/**
 * What of the parameters may be written into evidence.
 *
 * Deliberately an ALLOWLIST of primitives, not a denylist of secrets. A
 * denylist has to know every field name a future operation might carry; an
 * allowlist that drops objects and long strings cannot leak a payload nobody
 * anticipated. Phase 1's rule — no password, TOTP or credential material in an
 * audit row — survives an operation added after this file was written.
 */
function redactParams(params) {
  const out = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (value === null || typeof value === "boolean" || typeof value === "number") {
      out[key] = value;
    } else if (typeof value === "string") {
      out[key] = value.length <= 200 ? value : `${value.slice(0, 200)}…`;
    } else {
      out[key] = `[${typeof value}]`;
    }
  }
  return out;
}

function summarize(result) {
  if (result === null || result === undefined) return null;
  if (typeof result !== "object") return { value: result };
  // A readiness snapshot is thousands of fields; a run summary is not the place
  // for it. Keep the shape, drop the bulk.
  const keys = Object.keys(result);
  if (keys.length > 24) return { keys: keys.slice(0, 24), truncated: keys.length };
  return result;
}

export { RISK_LEVEL };
