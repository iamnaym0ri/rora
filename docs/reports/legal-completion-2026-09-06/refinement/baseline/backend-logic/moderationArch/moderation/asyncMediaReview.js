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
import { supabase } from "../../shared/db.js";
import { recordSystemEvent } from "../shared/audit.js";
import * as policyService from "./policyService.js";
import { logger } from "../../shared/logger.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
} from "../shared/contracts.js";

/**
 * Queue a subject's media for async safety review.
 *
 * This was a no-op placeholder that logged intent and returned. Combined with
 * the normalizer dropping `media_url` (verse chat stores media there, not in
 * `attachments`), it meant no image posted in any Verse chat was ever examined —
 * the text of a message was scanned while the picture attached to it was not.
 *
 * Rows land in `moderation_media_jobs`, which the embed worker polls. The Vision
 * SafeSearch scan already existed there but only ran inside the post-embedding
 * job, so it reached feed posts and nothing else.
 *
 * Enqueue failures are swallowed deliberately: this is called from a write-time
 * hook that is already fire-and-forget, and a queue outage must not fail the
 * member's message send. The cost is a missed scan, which is what the situation
 * was before this existed at all.
 */
export async function queueForMediaReview(subject) {
  const mediaEnabled = await policyService.isClassifierEnabled("mediaScanning");
  if (!mediaEnabled) return;

  const media = Array.isArray(subject.media_payload)
    ? subject.media_payload
    : subject.media_payload
      ? [subject.media_payload]
      : [];
  if (!media.length) return;

  const rows = media
    .map((item) => (typeof item === "string" ? { url: item } : item || {}))
    .map((item) => String(item.url || item.media_url || "").trim())
    .filter(Boolean)
    .map((url, i) => ({
      subject_type: subject.subject_type,
      subject_id: String(subject.subject_id),
      media_url: url,
      media_type: String(
        (Array.isArray(subject.media_payload) ? subject.media_payload[i]?.type : null) || "image"
      ),
      verse_type: subject.verse_type || null,
      channel_key: subject.metadata_snapshot?.channel_key || subject.metadata_snapshot?.chat_id || null,
      user_id: Number.isFinite(Number(subject.user_id)) ? Number(subject.user_id) : null,
      subaccount_id: Number.isFinite(Number(subject.verse_subaccount_id))
        ? Number(subject.verse_subaccount_id)
        : null,
    }));
  if (!rows.length) return;

  try {
    // Ignore duplicates: the partial unique index already guarantees one pending
    // job per (subject, url), so a re-send or an edit re-running the hook is a
    // no-op rather than a second scan of the same image.
    const { error } = await supabase
      .from("moderation_media_jobs")
      .upsert(rows, { onConflict: "subject_type,subject_id,media_url", ignoreDuplicates: true });
    if (error) throw error;

    logger.info(
      { subjectType: subject.subject_type, subjectId: subject.subject_id, count: rows.length },
      "Queued media for safety review",
    );
  } catch (err) {
    logger.error(
      { err, subjectType: subject.subject_type, subjectId: subject.subject_id },
      "Media review enqueue failed; the send is unaffected but this image goes unscanned",
    );
  }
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
