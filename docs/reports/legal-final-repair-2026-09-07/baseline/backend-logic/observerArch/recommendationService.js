import {
  makeRecommendation,
  transitionRecommendation,
  assertRecommendationCannotExecute,
  RECOMMENDATION_STATUS,
} from "../controlPlaneArch/recommendation.js";
import { fingerprint } from "./fingerprint.js";

export const HUMAN_RECOMMENDATION_ACTION = Object.freeze({
  ACKNOWLEDGE: "acknowledge",
  APPROVE: "approve",
  DISMISS: "dismiss",
});

function fromRow(row) {
  return {
    recommendedOperationId: row.recommended_operation_id,
    operationRisk: row.operation_risk,
    operationRequirements: row.operation_requirements,
    scopeRef: row.scope_ref,
    rationale: row.rationale,
    confidence: Number(row.confidence),
    evidenceRefs: row.evidence_refs || [],
    analysisTier: row.analysis_tier,
    recommendedBy: row.recommended_by,
    recommendedAt: row.recommended_at,
    status: row.status,
    approvedBy: row.approved_by,
    resolvedAt: row.resolved_at,
    resolutionReason: row.resolution_reason,
    executable: false,
    authorizes: null,
  };
}

function storagePatch(recommendation) {
  return {
    status: recommendation.status,
    approved_by: recommendation.approvedBy,
    resolved_at: recommendation.resolvedAt,
    resolution_reason: recommendation.resolutionReason,
    executable: false,
    authorizes: null,
  };
}

export async function persistRecommendation({ model, actor, anomaly, analysis, rationale, confidence, evidenceRefs, recommendedOperationId = null }) {
  const recommendation = makeRecommendation({
    actor,
    recommendedOperationId,
    scope: `system:${anomaly.system_id}`,
    rationale,
    confidence,
    evidenceRefs,
    analysisTier: analysis.tier,
  });
  if (assertRecommendationCannotExecute(recommendation).length) {
    throw Object.assign(new Error("Recommendation unexpectedly carried execution authority"), { code: "recommendation_execution_wire" });
  }
  return model.createRecommendation({
    fingerprint: fingerprint({ anomalyId: anomaly.id, operationId: recommendation.recommendedOperationId, scopeRef: recommendation.scopeRef, rationale: recommendation.rationale }),
    anomaly_id: anomaly.id,
    analysis_id: analysis.id,
    recommended_operation_id: recommendation.recommendedOperationId,
    operation_risk: recommendation.operationRisk,
    operation_requirements: recommendation.operationRequirements,
    scope_ref: recommendation.scopeRef,
    rationale: recommendation.rationale,
    confidence: recommendation.confidence,
    evidence_refs: recommendation.evidenceRefs,
    analysis_tier: recommendation.analysisTier,
    recommended_by: recommendation.recommendedBy,
    recommended_at: recommendation.recommendedAt,
    status: recommendation.status,
    approved_by: null,
    resolved_at: null,
    resolution_reason: null,
    executable: false,
    authorizes: null,
  });
}

export async function reviewRecommendation({ model, row, action, approver, reason = null, now = new Date() }) {
  const nextStatus = {
    [HUMAN_RECOMMENDATION_ACTION.ACKNOWLEDGE]: RECOMMENDATION_STATUS.ACKNOWLEDGED,
    [HUMAN_RECOMMENDATION_ACTION.APPROVE]: RECOMMENDATION_STATUS.APPROVED,
    [HUMAN_RECOMMENDATION_ACTION.DISMISS]: RECOMMENDATION_STATUS.DISMISSED,
  }[action];
  if (!nextStatus) throw Object.assign(new Error("Unknown recommendation review action"), { code: "recommendation_review_action_unknown", status: 400 });
  const transitioned = transitionRecommendation(fromRow(row), nextStatus, { approver, reason, at: now });
  if (assertRecommendationCannotExecute(transitioned).length) {
    throw Object.assign(new Error("Recommendation review attempted to create execution authority"), { code: "recommendation_execution_wire" });
  }
  return model.updateRecommendation(row.id, storagePatch(transitioned));
}
