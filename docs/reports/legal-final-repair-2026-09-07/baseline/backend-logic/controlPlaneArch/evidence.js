// RORA CONTROL PLANE — Phase 2, Core J. THE EVIDENCE CORRELATION CONTRACT.
//
// §15 is explicit that the answer is NOT one giant table. Rora already has five
// related evidence concepts and each earns its place:
//
//     privilege_audit_log            what an operator did, one row per event
//     privileged_execution_intents   what was approved, and once
//     privileged_ops_runs            what a run got to, and what it may have done
//     domain history/events          what the domain recorded
//     logs                           everything else
//
// Merging them would lose the properties that make each useful — the audit log
// is insert-only, the intent table is single-claim, the run table is a mutable
// lifecycle. What was missing is not a table. It is a JOIN KEY.
//
//     GIVEN ONE OPERATION, AN OPERATOR CAN RECONSTRUCT WHAT HAPPENED.
//
// This file mints that key and defines where it must appear.
//
// ─── WHY NOT REUSE THE EXISTING `correlation_id` ────────────────────────────
//
// `opsRunLedgerService` already computes one: sha256(commandKey | actorId |
// scopeHash | minute-bucket). It is a cheap IDEMPOTENCY hint — two identical
// requests in the same minute collide ON PURPOSE, so a duplicate is easy to
// spot. That is a different job from correlation, and reusing it would mean two
// genuinely distinct operations in the same minute could not be told apart in
// evidence. So the run keeps its idempotency id and gains a separate
// `control_plane_correlation` that is unique per invocation.
//
// ─── WHAT MUST CARRY THE KEY ────────────────────────────────────────────────
//
//   the ops-run row          `correlation_id`  (control-plane value)
//   every audit event        `correlation_id`
//   the execution intent     via `consumed_by_run_id` → run → correlation
//   the HTTP response        so an operator can copy it out of the console
//
// The intent deliberately links THROUGH the run rather than carrying the key
// itself: an intent is issued before a run exists, and a column that is null at
// insert and filled later is a column that is null forever when the fill fails.

import crypto from "crypto";

/** One invocation's identity. Unique per call, unlike the run ledger's idempotency id. */
export function newCorrelationId() {
  return `cp_${crypto.randomBytes(16).toString("hex")}`;
}

/**
 * The mutable record of an operation's evidence trail.
 *
 * Built at the start of the lifecycle and filled in as each artefact appears,
 * so the trail exists even when the operation fails at step two — which is the
 * case where a trail matters most.
 */
export function beginEvidence({ operationId, capabilityId, actor, scopeRef, requestId = null }) {
  return {
    correlationId: newCorrelationId(),
    operationId,
    capabilityId,
    scopeRef,
    requestId,
    actorKind: actor?.kind ?? null,
    actorId: actor?.id ?? null,
    actorTier: actor?.tier ?? null,
    sessionId: actor?.sessionId ?? null,
    previewFingerprint: null,
    intentId: null,
    runId: null,
    auditEvents: [],
    startedAt: new Date().toISOString(),
  };
}

export function noteIntent(evidence, intentId) {
  evidence.intentId = intentId ?? null;
  return evidence;
}

export function noteRun(evidence, runId) {
  evidence.runId = runId ?? null;
  return evidence;
}

export function notePreview(evidence, previewFingerprint) {
  evidence.previewFingerprint = previewFingerprint ?? null;
  return evidence;
}

export function noteAudit(evidence, actionType, ok) {
  evidence.auditEvents.push({ actionType, ok, at: new Date().toISOString() });
  return evidence;
}

/**
 * The trail an operator (or Phase 3) can follow.
 *
 * `complete` states whether every link that SHOULD exist does. A trail with a
 * run but no audit row is not a trail with nine tenths of the information; it
 * is a run nobody can attribute, and the surface should say so rather than
 * rendering the nine tenths confidently.
 */
export function projectEvidence(evidence, { expectRun = false, expectIntent = false } = {}) {
  const missing = [];
  if (expectRun && !evidence.runId) missing.push("run");
  if (expectIntent && !evidence.intentId) missing.push("intent");
  if (!evidence.auditEvents.some((event) => event.ok)) missing.push("audit");
  return {
    correlationId: evidence.correlationId,
    operationId: evidence.operationId,
    capabilityId: evidence.capabilityId,
    scopeRef: evidence.scopeRef,
    actor: {
      kind: evidence.actorKind,
      id: evidence.actorId,
      tier: evidence.actorTier,
      sessionId: evidence.sessionId,
    },
    previewFingerprint: evidence.previewFingerprint,
    intentId: evidence.intentId,
    runId: evidence.runId,
    auditEvents: [...evidence.auditEvents],
    startedAt: evidence.startedAt,
    complete: missing.length === 0,
    missingLinks: missing,
  };
}
