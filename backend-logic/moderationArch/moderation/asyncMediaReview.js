/**
 * Async Media Review (Phase 7)
 *
 * Queue-based media scanning for higher-cost classification.
 * Content is initially visible, then transitions to quarantined/removed
 * if the async review flags it.
 *
 * Current implementation: queue-ready placeholder.
 * Wire a media scanning service (e.g., cloud moderation API) into
 * processNextInQueue() to activate.
 */

import * as repository from "./repository.js";
import { recordSystemEvent } from "../shared/audit.js";
import * as policyService from "./policyService.js";
import { logger } from "../../shared/logger.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
} from "../shared/contracts.js";

/**
 * Queue a subject for async media review.
 * Called by write-time hooks when content has media attachments.
 *
 * For now, this is a no-op placeholder. When a media scanning service
 * is integrated, this will push to a job queue.
 */
export async function queueForMediaReview(subject) {
  const mediaEnabled = await policyService.isClassifierEnabled("mediaScanning");
  if (!mediaEnabled) return;

  if (!subject.media_payload || (Array.isArray(subject.media_payload) && subject.media_payload.length === 0)) {
    return;
  }

  // TODO: Push to job queue (e.g., Bull, SQS, or Supabase Edge Function)
  // For now, log intent
  logger.info(
    { subjectType: subject.subject_type, subjectId: subject.subject_id },
    "Queued subject for async media review",
  );
}

/**
 * Process async media review result.
 * Called by the media scanning callback/webhook.
 *
 * @param {string} subjectType
 * @param {string} subjectId
 * @param {Object} reviewResult - { flagged, reasonCodes, confidenceScores }
 */
export async function applyMediaReviewResult(subjectType, subjectId, reviewResult) {
  if (!reviewResult.flagged) return;

  const existing = await repository.getSubjectState(subjectType, subjectId);
  if (!existing) return;

  // Don't downgrade from already-removed state
  if (existing.visibility_state === VISIBILITY_STATES.REMOVED) return;

  const policyVersionId = await policyService.getActivePolicyId();
  const previousState = {
    visibility: existing.visibility_state,
    decision: existing.decision_state,
  };

  const newVisibility = reviewResult.confidenceScores?.overall >= 0.9
    ? VISIBILITY_STATES.REMOVED
    : VISIBILITY_STATES.QUARANTINED;

  const newDecision = newVisibility === VISIBILITY_STATES.REMOVED
    ? DECISION_STATES.ACTIONED
    : DECISION_STATES.PENDING_REVIEW;

  await repository.updateSubjectState(subjectType, subjectId, {
    visibility_state: newVisibility,
    decision_state: newDecision,
    reason_codes: mergeReasonCodes(existing.reason_codes, reviewResult.reasonCodes),
    confidence_scores: { ...existing.confidence_scores, ...reviewResult.confidenceScores },
  });

  const eventType = newVisibility === VISIBILITY_STATES.REMOVED
    ? MOD_EVENT_TYPES.AUTO_REMOVED
    : MOD_EVENT_TYPES.AUTO_QUARANTINED;

  recordSystemEvent({
    subjectType,
    subjectId,
    eventType,
    previousState,
    newState: { visibility: newVisibility, decision: newDecision },
    reasonCodes: reviewResult.reasonCodes,
    policyVersion: policyVersionId,
  }).catch((err) => logger.error({ err, context: "moderationAudit" }, "Moderation audit event failed"));
}

function mergeReasonCodes(existing, newCodes) {
  return [...new Set([...(existing || []), ...(newCodes || [])])];
}
