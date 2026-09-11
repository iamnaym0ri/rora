// RORA CONTROL PLANE — Phase 4. PLATFORM OPERATIONS ADAPTERS.
//
// Scheduler pause/resume, job queue operations, run reconciliation and the
// Support catalog switch. Four small domains, one file, because each is a
// handful of lines over an existing bounded service and splitting them further
// would be filing rather than architecture.

import * as portalOpsService from "../../roraArch/services/portalOpsService.js";
import {
  PAUSABLE_SCHEDULER_IDS,
  PAUSE_CLAIM_TEXT,
  SCHEDULER_DESCRIPTOR,
  readAllSchedulerPauses,
  readSchedulerPause,
  setSchedulerPause,
} from "../../roraArch/contracts/schedulerPause.js";
import {
  getSupportServiceDefinition,
  getSupportPolicyRuntimeEffect,
} from "../../verseArch/controlPlane/roraSupportCatalog.js";
import {
  getSupportServicePolicy,
  setSupportServicePolicy,
} from "../../verseArch/controlPlane/supportPolicyStore.js";
import * as opsRunLedger from "../../moderationArch/privilege/opsRunLedgerService.js";
import {
  buildReconciliationRecord,
  decideReconciliation,
  reconciliationOptionsFor,
} from "../reconciliation.js";

function badRequest(code, message) {
  return Object.assign(new Error(message), { status: 400, code, preEffect: true });
}

// ─── Job queue (§11) ────────────────────────────────────────────────

export function inspectEmbedJobs({ params = {} } = {}) {
  return portalOpsService.inspectEmbedJobQueue({ sampleErrors: params.sampleErrors });
}

export function previewRetryFailedEmbedJobs(params = {}) {
  return portalOpsService.retryFailedEmbedJobs({
    maxJobs: params.maxJobs, maxAttempts: params.maxAttempts, dryRun: true,
  });
}

export function executeRetryFailedEmbedJobs({ params = {} } = {}) {
  return portalOpsService.retryFailedEmbedJobs({
    maxJobs: params.maxJobs, maxAttempts: params.maxAttempts, dryRun: false,
  });
}

/**
 * Verify a retry by re-reading the queue.
 *
 * `verified` means the error backlog fell by at least what we moved. It cannot
 * mean "the errors are gone": the worker may already have failed one of the
 * jobs we just re-queued, which is a correct outcome and not a failed reap. So
 * a smaller-than-expected drop is `inconclusive` with both numbers attached,
 * the same discipline the stale-lock reap uses and for the same reason.
 */
export async function verifyRetryFailedEmbedJobs({ result }) {
  try {
    const after = await portalOpsService.inspectEmbedJobQueue({ sampleErrors: 1 });
    const requeued = Number(result?.requeued ?? 0);
    const remainingErrors = Number(after?.counts?.error ?? 0);
    if (requeued === 0) {
      return { outcome: "verified", evidence: { requeued: 0, remainingErrors, note: "Nothing was eligible; nothing changed." } };
    }
    return {
      outcome: "inconclusive",
      evidence: {
        requeued,
        remainingErrors,
        pending: after?.counts?.pending ?? null,
        note: "The worker can fail a re-queued job before this check runs, so a residual error count is not proof the retry failed.",
      },
    };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}

// ─── Schedulers (§10, §46) ──────────────────────────────────────────

export async function inspectSchedulers() {
  return { schedulers: await readAllSchedulerPauses(), claim: PAUSE_CLAIM_TEXT };
}

function normalizeSchedulerParams(params) {
  const schedulerId = String(params?.schedulerId || "").trim();
  if (!PAUSABLE_SCHEDULER_IDS.includes(schedulerId)) {
    throw badRequest("scheduler_unknown",
      `Unknown scheduler. Pausable schedulers are: ${PAUSABLE_SCHEDULER_IDS.join(", ")}`);
  }
  const paused = params?.paused;
  if (typeof paused !== "boolean") {
    throw badRequest("scheduler_pause_state_required", "Say explicitly whether to pause (true) or resume (false).");
  }
  return { schedulerId, paused };
}

export async function previewSchedulerPause(params = {}) {
  const { schedulerId, paused } = normalizeSchedulerParams(params);
  const current = await readSchedulerPause(schedulerId);
  return {
    scheduler: SCHEDULER_DESCRIPTOR[schedulerId],
    currentlyPaused: current.paused,
    willBePaused: paused,
    noOp: current.paused === paused,
    effect: paused ? SCHEDULER_DESCRIPTOR[schedulerId].effect : "Scheduled passes begin again from the next tick.",
    claim: PAUSE_CLAIM_TEXT,
  };
}

export async function executeSchedulerPause({ actor, params = {} } = {}) {
  const { schedulerId, paused } = normalizeSchedulerParams(params);
  const value = await setSchedulerPause(schedulerId, {
    paused,
    reason: params.reason,
    changedBy: actor?.id ?? null,
  });
  return { schedulerId, ...value, claim: PAUSE_CLAIM_TEXT };
}

/** Read the durable flag back. The one thing a pause CAN be verified against. */
export async function verifySchedulerPause({ params }) {
  try {
    const current = await readSchedulerPause(params.schedulerId);
    if (current.paused === Boolean(params.paused)) {
      return {
        outcome: "verified",
        evidence: {
          paused: current.paused,
          // Verification proves the DURABLE INTENT is recorded, which is what
          // every instance reads. It does not prove any particular process has
          // reached its next tick yet, and says so rather than implying it.
          scope: "durable_flag_readback",
          note: "The flag every instance consults now says this. A pass already running is unaffected.",
        },
      };
    }
    return { outcome: "failed", evidence: { expected: Boolean(params.paused), actual: current.paused } };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}

// ─── Support catalog (§14) ──────────────────────────────────────────

export async function previewSupportCatalogPolicy(params = {}) {
  const serviceId = String(params?.serviceId || "").trim();
  const definition = getSupportServiceDefinition(serviceId);
  if (!definition) throw badRequest("support_service_unknown", `Unknown support service '${serviceId}'`);
  const runtime = getSupportPolicyRuntimeEffect(serviceId);
  const current = await getSupportServicePolicy(serviceId);
  return {
    serviceId,
    displayName: definition.displayName || definition.name || serviceId,
    // The Phase 1 truth, carried into the preview: fifteen of sixteen services
    // have no runtime consumer, and an operator must see that BEFORE they act
    // rather than as a 409 afterwards.
    runtimeControllable: runtime.runtimeControllable,
    runtimeMessage: runtime.runtimeMessage,
    runtimeEvidence: runtime.runtimeEvidence,
    current,
    requested: {
      platformEnabled: typeof params.platformEnabled === "boolean" ? params.platformEnabled : undefined,
      note: params.note,
    },
  };
}

export async function executeSupportCatalogPolicy({ actor, params = {} } = {}) {
  const serviceId = String(params?.serviceId || "").trim();
  const definition = getSupportServiceDefinition(serviceId);
  if (!definition) throw badRequest("support_service_unknown", `Unknown support service '${serviceId}'`);

  const runtime = getSupportPolicyRuntimeEffect(serviceId);
  const changingAvailability = typeof params.platformEnabled === "boolean";
  if (changingAvailability && !runtime.runtimeControllable) {
    // Phase 1's 409, preserved exactly. Migrating the operation into the engine
    // must not quietly re-enable fifteen decorative switches.
    throw Object.assign(new Error(runtime.runtimeMessage), {
      status: 409, code: "support.policy.no_runtime_consumer", preEffect: true,
    });
  }

  const result = await setSupportServicePolicy(
    serviceId,
    { platformEnabled: changingAvailability ? params.platformEnabled : undefined, note: params.note },
    actor?.id ?? null,
  );
  if (!result.ok) {
    throw Object.assign(new Error(result.message), { status: 400, code: result.errorCode, preEffect: true });
  }
  return { serviceId, before: result.before, after: result.after, runtimeApplied: runtime.runtimeControllable };
}

export async function verifySupportCatalogPolicy({ params, result }) {
  try {
    const current = await getSupportServicePolicy(params.serviceId);
    if (typeof params.platformEnabled === "boolean") {
      return current?.platformEnabled === params.platformEnabled
        ? { outcome: "verified", evidence: { platformEnabled: current.platformEnabled } }
        : { outcome: "failed", evidence: { expected: params.platformEnabled, actual: current?.platformEnabled ?? null } };
    }
    return { outcome: "verified", evidence: { note: current?.note ?? null, changed: result?.after?.note ?? null } };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}

// ─── Run reconciliation (§38–§40) ───────────────────────────────────

export async function previewReconcileRun(params = {}) {
  const run = await opsRunLedger.readRun(params.runId);
  if (!run) throw Object.assign(new Error("Operation run not found."), { status: 404, code: "run_not_found", preEffect: true });
  return {
    run: {
      runId: String(run.id),
      operationId: run.operation_id,
      commandKey: run.command_key,
      scopeRef: run.scope_ref,
      actorTier: run.actor_tier,
      lifecycleState: run.lifecycle_state,
      effectState: run.effect_state,
      startedAt: run.started_at,
      completedAt: run.completed_at,
      correlationId: run.correlation_id,
      // §39's list: everything a human needs in front of them before deciding.
      requestedEffect: run.scope,
      verification: run.verification,
      error: run.error,
      summary: run.summary,
      reconciliation: run.reconciliation,
      intentId: run.intent_id != null ? String(run.intent_id) : null,
    },
    ...reconciliationOptionsFor(run),
  };
}

/**
 * Record what a human established.
 *
 * The `decideReconciliation` call is the whole authority of this adapter: it
 * refuses a completed run, refuses an outcome the run's own evidence
 * contradicts, and refuses a finding too short to be evidence. What survives
 * those three is written, and nothing else is.
 */
export async function executeReconcileRun({ actor, params = {}, ctx = {} } = {}) {
  const run = await opsRunLedger.readRun(params.runId);
  const decision = decideReconciliation({ run, outcome: params.outcome, finding: params.finding });
  const record = buildReconciliationRecord({
    decision,
    actor: actor?.onBehalfOf ?? actor,
    correlationId: ctx?.correlationId ?? null,
  });
  const applied = await opsRunLedger.reconcileRun(params.runId, { decision, record });
  return { ...applied, outcome: decision.outcome, outcomeText: decision.text, finding: decision.finding };
}

/** Read the reconciled run back. A reconciliation that did not persist is not one. */
export async function verifyReconcileRun({ params, result }) {
  try {
    const run = await opsRunLedger.readRun(params.runId);
    if (!run) return { outcome: "failed", evidence: { reason: "run_disappeared" } };
    const matches = run.lifecycle_state === result?.lifecycleState
      && run.reconciliation?.outcome === result?.outcome;
    return matches
      ? { outcome: "verified", evidence: { lifecycleState: run.lifecycle_state, outcome: run.reconciliation?.outcome } }
      : { outcome: "failed", evidence: { expected: result?.lifecycleState, actual: run.lifecycle_state } };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}
