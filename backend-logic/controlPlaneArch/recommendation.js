// RORA CONTROL PLANE — Phase 2, Core O. THE RECOMMENDATION CONTRACT.
//
// §20 keeps four things apart:
//
//     observation → analysis → recommendation → operation
//
// and §35 states the invariant: RECOMMENDATION IS NOT PERMISSION.
//
// Scenario E in the brief is the whole file: the observer says "restart Auth"
// and nothing happens, because a recommendation carries no authority and there
// is no function anywhere that turns one into an execution intent.
//
// ─── HOW THAT IS ENFORCED RATHER THAN PROMISED ──────────────────────────────
//
// A recommendation is a plain record. It has:
//
//   · a recommended operation id, VALIDATED against the registry so it names
//     something real — but validated for legibility, not for permission;
//   · a status that a human moves, and whose transitions are checked;
//   · an `approvedBy` that `makeAttribution` refuses to fill with the same
//     identity that recommended it.
//
// And it does NOT have — anywhere, in any status — an intent token, a step-up
// proof, a session, or a field the operation engine reads. The engine's
// `executeOperation` signature has no recommendation parameter. Promotion is
// impossible not because it is forbidden but because there is no wire.
//
// §20's closing line — "Phase 5 will decide when recommendations may be
// automatically promoted into operations. Do not do that now." — is therefore
// satisfied by construction, and `assertRecommendationCannotExecute` exists so
// a contract test can assert it rather than a reader having to believe it.

import { makeAttribution } from "./actor.js";
import { getOperation, hasOperation } from "./operationRegistry.js";
import { riskPolicy } from "./risk.js";
import { coerceScope, serializeScope } from "./scope.js";

export const RECOMMENDATION_STATUS = Object.freeze({
  /** Submitted. Nobody has looked at it. */
  PROPOSED: "proposed",
  /** A human has read it and taken no action. */
  ACKNOWLEDGED: "acknowledged",
  /** A human has decided not to act on it, with a reason. */
  DISMISSED: "dismissed",
  /**
   * A human approved the IDEA. Still not an authorization: the operator must
   * still perform the operation through its own route, with its own step-up,
   * its own intent, and its own typed acknowledgement. `approved` records a
   * judgement, not a credential.
   */
  APPROVED: "approved",
  /** An operation ran that this recommendation had suggested. Linked by correlation id. */
  ACTED_UPON: "acted_upon",
});

const STATUS_TRANSITIONS = Object.freeze({
  [RECOMMENDATION_STATUS.PROPOSED]: [
    RECOMMENDATION_STATUS.ACKNOWLEDGED,
    RECOMMENDATION_STATUS.DISMISSED,
    RECOMMENDATION_STATUS.APPROVED,
  ],
  [RECOMMENDATION_STATUS.ACKNOWLEDGED]: [RECOMMENDATION_STATUS.DISMISSED, RECOMMENDATION_STATUS.APPROVED],
  [RECOMMENDATION_STATUS.APPROVED]: [RECOMMENDATION_STATUS.ACTED_UPON, RECOMMENDATION_STATUS.DISMISSED],
  [RECOMMENDATION_STATUS.DISMISSED]: [],
  [RECOMMENDATION_STATUS.ACTED_UPON]: [],
});

export class RecommendationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RecommendationError";
    this.code = code;
    this.status = 400;
  }
}

/**
 * Create a recommendation.
 *
 * @param {object} input
 * @param {object} input.actor                  who is recommending (observer/system/human)
 * @param {string|null} input.recommendedOperationId
 * @param {object|string} input.scope           what it is about
 * @param {string} input.rationale              why — required, and not optional prose
 * @param {number} input.confidence             0..1
 * @param {string[]} input.evidenceRefs         observation/run/correlation ids
 */
export function makeRecommendation({
  actor,
  recommendedOperationId = null,
  scope,
  rationale,
  confidence = 0,
  evidenceRefs = [],
  analysisTier = null,
  at = new Date(),
}) {
  if (!actor?.kind) {
    throw new RecommendationError("recommendation_actor_required", "A recommendation must be attributable.");
  }
  if (!rationale || !String(rationale).trim()) {
    // §20: recommendations are attributable to actor, evidence, reason,
    // confidence and time. A recommendation with no reason is an opinion, and
    // an operator cannot evaluate one.
    throw new RecommendationError("recommendation_rationale_required", "A recommendation must carry its reason.");
  }
  if (recommendedOperationId && !hasOperation(recommendedOperationId)) {
    throw new RecommendationError("recommendation_operation_unknown",
      `A recommendation may only name a registered operation: ${recommendedOperationId}`);
  }

  const resolvedScope = coerceScope(scope);
  const operation = recommendedOperationId ? getOperation(recommendedOperationId) : null;

  return Object.freeze({
    recommendedOperationId,
    // Carried so the surface can show what acting on this would COST before
    // anyone approves it — the risk level and its requirements are the honest
    // price tag on a suggestion.
    operationRisk: operation?.risk ?? null,
    operationRequirements: operation
      ? {
        requiresExecutionIntent: riskPolicy(operation.risk).requiresExecutionIntent,
        requiresTypedAck: riskPolicy(operation.risk).requiresTypedAck,
        requiresReason: riskPolicy(operation.risk).requiresReason,
        typedAck: operation.typedAck,
      }
      : null,
    scopeRef: serializeScope(resolvedScope),
    rationale: String(rationale).slice(0, 4000),
    confidence: Math.min(1, Math.max(0, Number(confidence) || 0)),
    evidenceRefs: (evidenceRefs || []).slice(0, 64).map(String),
    analysisTier,
    recommendedBy: { kind: actor.kind, id: actor.id ?? null, label: actor.label ?? null },
    recommendedAt: (at instanceof Date ? at : new Date(at)).toISOString(),
    status: RECOMMENDATION_STATUS.PROPOSED,
    approvedBy: null,
    resolvedAt: null,
    resolutionReason: null,
    // The two fields that say what this object is, in the object itself.
    executable: false,
    authorizes: null,
  });
}

/**
 * Move a recommendation's status.
 *
 * `APPROVED` requires a HUMAN approver, and `makeAttribution` refuses an
 * approver who is the same identity as the recommender. An observer approving
 * its own recommendation is the exact collapse §14.1 warns about, expressed as
 * an exception rather than as a code review comment.
 */
export function transitionRecommendation(recommendation, nextStatus, { approver = null, reason = null, at = new Date() } = {}) {
  const allowed = STATUS_TRANSITIONS[recommendation.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new RecommendationError("recommendation_transition_invalid",
      `Illegal recommendation transition ${recommendation.status} → ${nextStatus}`);
  }
  if (nextStatus === RECOMMENDATION_STATUS.APPROVED) {
    if (!approver) {
      throw new RecommendationError("recommendation_approver_required", "Approval requires a human operator.");
    }
    makeAttribution({
      observer: { kind: recommendation.recommendedBy.kind, id: recommendation.recommendedBy.id },
      approver,
    });
  }
  if (nextStatus === RECOMMENDATION_STATUS.DISMISSED && !String(reason || "").trim()) {
    throw new RecommendationError("recommendation_dismissal_reason_required",
      "Dismissing a recommendation requires a reason, so the next operator knows it was considered.");
  }

  return Object.freeze({
    ...recommendation,
    status: nextStatus,
    approvedBy: nextStatus === RECOMMENDATION_STATUS.APPROVED
      ? { kind: approver.kind, id: approver.id, tier: approver.tier ?? null }
      : recommendation.approvedBy,
    resolvedAt: (at instanceof Date ? at : new Date(at)).toISOString(),
    resolutionReason: reason || recommendation.resolutionReason,
    executable: false,
    authorizes: null,
  });
}

/**
 * The assertion a contract test makes.
 *
 * Returns the list of ways this recommendation could authorize something. It is
 * always empty, and the test asserts that — so if someone later adds an
 * `intentToken` field to a recommendation, the test names it rather than the
 * field quietly working.
 */
export function assertRecommendationCannotExecute(recommendation) {
  const executable = [];
  const dangerous = ["intentToken", "intent_token", "stepUpToken", "step_up_token", "sessionId", "authorization"];
  for (const field of dangerous) {
    if (Object.prototype.hasOwnProperty.call(recommendation, field)) executable.push(field);
  }
  if (recommendation.executable !== false) executable.push("executable");
  if (recommendation.authorizes !== null) executable.push("authorizes");
  // Even an APPROVED recommendation authorizes nothing. Approval is a
  // judgement recorded against a proposal; the operator still performs the
  // operation through its own route with its own fresh intent.
  return executable;
}
