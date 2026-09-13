/**
 * Ops Run Ledger Service — persistent lifecycle record for privileged runs.
 *
 * Audit events are one-shot: "this action happened at time T". A run is a
 * lifecycle: started, executing, completed-with-summary or failed-with-error.
 * This service owns the lifecycle persistence so privileged commands can
 * surface history, debug incidents, and be reasoned about by an on-call
 * operator without scraping logs.
 *
 * Typical execute flow:
 *
 *   const run = await startRun({ commandKey, actor, session, scope, ... })
 *   try {
 *     const result = await doTheThing(scope)
 *     await completeRun(run.id, result)
 *     return result
 *   } catch (err) {
 *     await failRun(run.id, err)
 *     throw err
 *   }
 *
 * Runs are never mutated after `completeRun` or `failRun`. They form an
 * append-only history.
 */

import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { hashScope, hashPreviewFingerprint, attachIntentToRun } from "./executionIntentService.js";
import {
  EFFECT_STATE,
  LIFECYCLE_STATE,
  assertConsistent,
  assertTransition,
  toLegacyStatus,
} from "../../controlPlaneArch/runState.js";

// ─── Correlation id ─────────────────────────────────────────────────
//
// Cheap idempotency key: sha256 of (commandKey + actorId + scopeHash +
// minute-bucket). Two requests from the same actor for the same command
// with the same scope in the same minute produce the same correlation id,
// so a duplicate history row is easy to spot even when the upstream didn't
// use an intent (e.g., dry-run preview).

function correlationIdFor({ commandKey, actorId, scopeHash }) {
  const bucket = Math.floor(Date.now() / 60_000);
  return crypto
    .createHash("sha256")
    .update(`${commandKey}|${actorId}|${scopeHash}|${bucket}`)
    .digest("hex")
    .slice(0, 32);
}

// ─── Start ───────────────────────────────────────────────────────────

/**
 * Record the start of a privileged run. Returns { id, correlationId, startedAt }.
 *
 * @param {Object} args
 * @param {string} args.commandKey         - stable action/command identifier
 * @param {Object} args.actor              - req.privilegedActor
 * @param {Object} args.session            - req.privilegedSession
 * @param {Object} args.scope              - parameter/scope snapshot
 * @param {boolean} args.dryRun            - is this a dry-run
 * @param {number|null} args.intentId      - execution intent id, if any
 * @param {*}      args.previewPayload     - preview payload (will be fingerprinted)
 * @param {string|null} args.ipAddress
 */
export async function startRun({
  commandKey,
  actor,
  session,
  scope = {},
  dryRun = false,
  intentId = null,
  previewPayload = undefined,
  ipAddress = null,
  // PHASE 2 (Core G / Core J). All optional: a Phase 1 caller that passes none
  // of them gets exactly the row it got before, plus `lifecycle_state:
  // 'started'` and `effect_state: 'no_effect'`, which is a truthful
  // description of a run that has not called its adapter yet.
  operationId = null,
  scopeRef = null,
  controlPlaneCorrelationId = null,
  // PHASE 5 (§29, §34). A run performed by automation, attributed to the POLICY
  // that authorized it. `actor` is null on this path and the column shape is
  // enforced by `privileged_ops_runs_actor_shape_check`, so a row that claims
  // automation while carrying an operator id is unwritable rather than merely
  // discouraged.
  automation = null,
  incidentId = null,
}) {
  if (!commandKey) throw new Error("startRun requires commandKey");
  if (!automation && !actor?.id) throw new Error("startRun requires actor");
  if (automation && !automation.policyId) throw new Error("startRun requires automation.policyId");
  if (automation && actor?.id) throw new Error("a run is performed by an operator or by automation, never both");
  if (automation && intentId) {
    // §31. An execution intent is a HUMAN's proof of deliberate intent.
    // Automation does not get one, and it does not get a substitute.
    throw new Error("automation runs carry no execution intent");
  }

  const scope_hash = hashScope(scope);
  const preview_fingerprint = hashPreviewFingerprint(previewPayload);
  // The idempotency-hint id stays the default. A control-plane invocation
  // supplies its own unique correlation id instead, because a hint that
  // collides on purpose cannot also be a join key. See controlPlaneArch/evidence.js.
  const correlation_id = controlPlaneCorrelationId
    || correlationIdFor({ commandKey, actorId: actor?.id ?? automation.identity, scopeHash: scope_hash });

  const { data: row, error } = await supabase
    .from("privileged_ops_runs")
    .insert({
      command_key: commandKey,
      actor_kind: automation ? "automation" : "privileged_account",
      actor_account_id: automation ? null : actor.id,
      actor_tier: automation ? null : actor.tier,
      automation_policy_id: automation?.policyId ?? null,
      automation_policy_version: automation?.policyVersion ?? null,
      automation_identity: automation?.identity ?? null,
      incident_id: incidentId,
      scope,
      scope_hash,
      preview_fingerprint,
      intent_id: intentId,
      dry_run: !!dryRun,
      ip_address: minimizeStoredAddress(ipAddress),
      session_id: session?.id ?? null,
      correlation_id,
      status: "running",
      operation_id: operationId,
      scope_ref: scopeRef,
      lifecycle_state: LIFECYCLE_STATE.STARTED,
      effect_state: EFFECT_STATE.NO_EFFECT,
    })
    .select("id, started_at, correlation_id")
    .single();

  if (error) throw error;

  if (intentId) {
    attachIntentToRun(intentId, row.id).catch(() => {});
  }

  return {
    id: row.id,
    correlationId: row.correlation_id,
    startedAt: row.started_at,
    lifecycleState: LIFECYCLE_STATE.STARTED,
    effectState: EFFECT_STATE.NO_EFFECT,
  };
}

// ─── Phase 2 lifecycle transitions ───────────────────────────────────────────
//
// Every one of these writes BOTH axes and validates the pair before touching
// the database, so an inconsistent pair fails in a unit test with a named error
// rather than becoming a row a CHECK rejects at 3am.

async function writeRunState(runId, {
  from,
  lifecycleState,
  effectState,
  summary = undefined,
  error = undefined,
  verification = undefined,
  reconciliation = undefined,
  completed = false,
}) {
  if (from) assertTransition(from, lifecycleState);
  assertConsistent(lifecycleState, effectState);

  const patch = {
    lifecycle_state: lifecycleState,
    effect_state: effectState,
    status: toLegacyStatus(lifecycleState),
  };
  if (completed) patch.completed_at = new Date().toISOString();
  if (summary !== undefined) patch.summary = summary;
  if (error !== undefined) patch.error = error;
  if (verification !== undefined) patch.verification = verification;
  if (reconciliation !== undefined) patch.reconciliation = reconciliation;

  const { error: writeErr } = await supabase.from("privileged_ops_runs").update(patch).eq("id", runId);
  if (writeErr) {
    logger.error({ err: writeErr, runId, lifecycleState, context: "opsRunLedger" }, "run state write failed");
    throw writeErr;
  }
  return { lifecycleState, effectState };
}

/**
 * Mark, BEFORE the adapter runs, that an effect may occur.
 *
 * The engine calls this only for non-idempotent operations. It is the single
 * write that makes a process killed mid-effect leave behind a row that already
 * says so — which is the whole point of the effect axis. A row that learns its
 * effect state only from code that runs AFTER the effect learns nothing when
 * that code never runs.
 */
export async function markEffectPossible(runId) {
  if (!runId) return null;
  return writeRunState(runId, {
    lifecycleState: LIFECYCLE_STATE.STARTED,
    effectState: EFFECT_STATE.EFFECT_POSSIBLE,
  });
}

/** The adapter returned. Not yet a claim that the intended state holds. */
export async function markExecuted(runId, summary = null) {
  if (!runId) return null;
  return writeRunState(runId, {
    from: LIFECYCLE_STATE.STARTED,
    lifecycleState: LIFECYCLE_STATE.EXECUTED,
    effectState: EFFECT_STATE.EFFECT_APPLIED,
    summary,
  });
}

/** Executed and (where a verifier exists) verified. The only clean terminal. */
export async function completeVerifiedRun(runId, { summary = null, verification = null, effectState = EFFECT_STATE.EFFECT_APPLIED } = {}) {
  if (!runId) return null;
  return writeRunState(runId, {
    from: LIFECYCLE_STATE.EXECUTED,
    lifecycleState: LIFECYCLE_STATE.COMPLETED,
    effectState,
    summary,
    verification,
    completed: true,
  });
}

/** Refused, invalid or unauthorized. Provably nothing happened. */
export async function failBeforeEffect(runId, err) {
  if (!runId) return null;
  return writeRunState(runId, {
    from: LIFECYCLE_STATE.STARTED,
    lifecycleState: LIFECYCLE_STATE.FAILED_BEFORE_EFFECT,
    effectState: EFFECT_STATE.NO_EFFECT,
    error: errorPayload(err),
    completed: true,
  });
}

/**
 * The adapter threw. The effect may or may not have landed.
 *
 * `effectState` defaults to `effect_possible` — the honest answer — and a
 * caller who KNOWS the effect applied may say so. It may never say `no_effect`;
 * `assertConsistent` refuses that pair, because "failed after effect, nothing
 * happened" is the exact sentence this whole axis exists to make unwritable.
 */
export async function failAfterEffect(runId, err, { effectState = EFFECT_STATE.EFFECT_POSSIBLE, from = LIFECYCLE_STATE.STARTED } = {}) {
  if (!runId) return null;
  return writeRunState(runId, {
    from,
    lifecycleState: LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
    effectState,
    error: errorPayload(err),
    completed: true,
  });
}

/** Verification ran and DETERMINED the intended state does not hold. */
export async function markVerificationFailed(runId, verification) {
  if (!runId) return null;
  return writeRunState(runId, {
    from: LIFECYCLE_STATE.EXECUTED,
    lifecycleState: LIFECYCLE_STATE.VERIFICATION_FAILED,
    effectState: EFFECT_STATE.EFFECT_POSSIBLE,
    verification,
    completed: true,
  });
}

/** Open, terminal for this run, waiting for a human. Scenario H's landing state. */
export async function requireReconciliation(runId, { reason, verification = null, from = LIFECYCLE_STATE.EXECUTED, effectState = EFFECT_STATE.EFFECT_POSSIBLE } = {}) {
  if (!runId) return null;
  return writeRunState(runId, {
    from,
    lifecycleState: LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    effectState,
    verification,
    reconciliation: { status: "required", reason, requiredAt: new Date().toISOString() },
    completed: true,
  });
}

/**
 * PHASE 4 — record a human reconciliation on an open run.
 *
 * The self-loop is the interesting case and the reason this is not just another
 * `writeRunState` caller. Three of the six reconciliation outcomes leave the
 * run OPEN — `still_unknown` most of all — which means writing
 * `reconciliation_required` onto a run that is already in that state.
 * `assertTransition` has no self-edge for it, correctly: a state machine that
 * permits X→X permits a run to be "advanced" forever without moving.
 *
 * So the self-loop is handled here, explicitly, and only here: the state is
 * unchanged, the FINDING is what is new, and `completed_at` is deliberately not
 * touched because the run is not finished.
 */
export async function reconcileRun(runId, { decision, record }) {
  if (!runId) throw new Error("reconcileRun requires a runId");

  const { data: current, error: readErr } = await supabase
    .from("privileged_ops_runs")
    .select("id, lifecycle_state, effect_state, reconciliation")
    .eq("id", runId)
    .maybeSingle();
  if (readErr) throw readErr;
  if (!current) throw Object.assign(new Error("Operation run not found."), { status: 404, code: "run_not_found" });

  const staying = current.lifecycle_state === decision.lifecycleState;
  assertConsistent(decision.lifecycleState, decision.effectState);
  if (!staying) assertTransition(current.lifecycle_state, decision.lifecycleState);

  // The findings ACCUMULATE. A run looked at three times over a week carries
  // three findings, because "we checked twice and still could not tell" is a
  // materially different operational fact from "we checked once".
  const history = Array.isArray(current.reconciliation?.history) ? current.reconciliation.history : [];
  const reconciliation = { ...record, history: [...history, record].slice(-20) };

  const patch = {
    lifecycle_state: decision.lifecycleState,
    effect_state: decision.effectState,
    status: toLegacyStatus(decision.lifecycleState),
    reconciliation,
  };
  if (decision.terminal) patch.completed_at = new Date().toISOString();

  const { error } = await supabase.from("privileged_ops_runs").update(patch).eq("id", runId);
  if (error) {
    logger.error({ err: error, runId, context: "opsRunLedger" }, "reconcileRun write failed");
    throw error;
  }
  return {
    runId: String(runId),
    from: current.lifecycle_state,
    lifecycleState: decision.lifecycleState,
    effectState: decision.effectState,
    terminal: decision.terminal,
    reconciliation,
  };
}

/** One run, with everything an operator needs to reconcile it (§39). */
export async function readRun(runId) {
  const { data, error } = await supabase
    .from("privileged_ops_runs")
    .select("id, command_key, operation_id, scope_ref, actor_account_id, actor_tier, scope, scope_hash, preview_fingerprint, intent_id, dry_run, status, lifecycle_state, effect_state, started_at, completed_at, summary, error, verification, reconciliation, correlation_id, ip_address, session_id")
    .eq("id", Number(runId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/** Every run an operator still has to look at. */
export async function openRuns({ limit = 50 } = {}) {
  const capped = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 50));
  const { data, error } = await supabase
    .from("privileged_ops_runs")
    .select("id, command_key, operation_id, scope_ref, actor_account_id, actor_tier, lifecycle_state, effect_state, started_at, completed_at, verification, reconciliation, correlation_id")
    .in("lifecycle_state", [
      LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
      LIFECYCLE_STATE.VERIFICATION_FAILED,
      LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    ])
    .order("started_at", { ascending: false })
    .limit(capped);
  if (error) throw error;
  return data || [];
}

function errorPayload(err) {
  return err && typeof err === "object"
    ? { message: err.message || String(err), code: err.code || null, status: err.status || null }
    : { message: String(err) };
}

// ─── Complete ────────────────────────────────────────────────────────

export async function completeRun(runId, summary = null) {
  if (!runId) return;
  // PHASE 1 CONTRACT, UNCHANGED: still throws when completion evidence cannot
  // be persisted, so a critical effect still cannot return success without it.
  // PHASE 2 adds the lifecycle pair to the same write — a Phase 1 caller that
  // never learned about the state machine still leaves a `completed` /
  // `effect_applied` row rather than a row with a null lifecycle.
  const { error } = await supabase
    .from("privileged_ops_runs")
    .update({
      status: "success",
      completed_at: new Date().toISOString(),
      summary: summary ?? null,
      lifecycle_state: LIFECYCLE_STATE.COMPLETED,
      effect_state: EFFECT_STATE.EFFECT_APPLIED,
    })
    .eq("id", runId);
  if (error) {
    logger.error({ err: error, runId, context: "opsRunLedger" }, "completeRun failed");
    throw error;
  }
}

// ─── Fail ────────────────────────────────────────────────────────────

export async function failRun(runId, err) {
  if (!runId) return;
  const payload = errorPayload(err);
  // The CONSERVATIVE default, and the reason `failRun` is not simply mapped to
  // `failed_before_effect`. This helper is called from Phase 1 routes at a
  // point where the adapter has already been invoked, so the honest answer is
  // that an effect MAY have occurred. Recording `no_effect` here would be the
  // reassuring guess; `failed_after_effect` + `effect_possible` is the true
  // one, and a caller that knows better calls `failBeforeEffect` explicitly.
  const { error } = await supabase
    .from("privileged_ops_runs")
    .update({
      status: "failed",
      completed_at: new Date().toISOString(),
      error: payload,
      lifecycle_state: LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
      effect_state: EFFECT_STATE.EFFECT_POSSIBLE,
    })
    .eq("id", runId);
  if (error) {
    logger.error({ err: error, runId, context: "opsRunLedger" }, "failRun failed");
  }
}

// ─── Recent / query ──────────────────────────────────────────────────

const RUN_COLUMNS =
  "id, command_key, operation_id, scope_ref, actor_account_id, actor_tier, dry_run, status, "
  + "lifecycle_state, effect_state, started_at, completed_at, summary, error, verification, "
  + "reconciliation, correlation_id";

/**
 * R5 — RUN HISTORY WITH REAL DIMENSIONS AND STABLE PAGINATION.
 *
 * This accepted only `commandKey` and `limit`, so "what has this operation
 * done", "what did this operator run" and "what happened during that incident"
 * were all unanswerable from the ledger — and with no offset, the second page
 * did not exist.
 *
 * Ordering carries `id` as a tie-breaker for the same reason the queue does:
 * two runs starting in the same millisecond could otherwise appear on two pages
 * or on neither, which is the failure pagination hides.
 *
 * Every filter is an equality on a column the ledger already stores. `scopeRef`
 * is how an incident, a Verse or a system narrows the history — it is the
 * ledger's own scope key, not a free-text search.
 *
 * @returns {{ runs: object[], total: number|null }} `total` is null, not 0,
 *   when the store did not supply a count.
 */
export async function recentRuns({
  commandKey = null,
  operationId = null,
  actorAccountId = null,
  scopeRef = null,
  correlationId = null,
  lifecycleState = null,
  effectState = null,
  since = null,
  until = null,
  limit = 50,
  offset = 0,
} = {}) {
  const capped = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 50));
  const from = Math.max(0, Number.parseInt(offset, 10) || 0);

  let query = supabase
    .from("privileged_ops_runs")
    .select(RUN_COLUMNS, { count: "exact" })
    .order("started_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + capped - 1);

  if (commandKey) query = query.eq("command_key", commandKey);
  if (operationId) query = query.eq("operation_id", operationId);
  if (actorAccountId) query = query.eq("actor_account_id", actorAccountId);
  if (scopeRef) query = query.eq("scope_ref", scopeRef);
  if (correlationId) query = query.eq("correlation_id", correlationId);
  if (lifecycleState) query = query.eq("lifecycle_state", lifecycleState);
  if (effectState) query = query.eq("effect_state", effectState);
  if (since) query = query.gte("started_at", since);
  if (until) query = query.lte("started_at", until);

  const { data, error, count } = await query;
  if (error) throw error;
  return { runs: data || [], total: typeof count === "number" ? count : null };
}

/**
 * One run by its exact id.
 *
 * Separate from the filtered list because an exact lookup is a different
 * question: "run 8843" either exists or does not, and answering it with an
 * empty list would read as "no runs match", which is a different claim.
 */
export async function getRunById(runId) {
  const id = Number.parseInt(runId, 10);
  if (!Number.isInteger(id) || id <= 0) return null;
  const { data, error } = await supabase
    .from("privileged_ops_runs")
    .select(RUN_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Every run sharing a correlation id — the chain a single authorised act
 * produced. Bounded, because a correlation id is issued per act and a chain
 * that long is a defect rather than a page to scroll.
 */
export async function runsByCorrelation(correlationId, { limit = 100 } = {}) {
  if (!correlationId) return [];
  const capped = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 100));
  const { data, error } = await supabase
    .from("privileged_ops_runs")
    .select(RUN_COLUMNS)
    .eq("correlation_id", correlationId)
    .order("started_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(capped);
  if (error) throw error;
  return data || [];
}
