/**
 * Existing media queue, consumed by the embed worker's per-format scanner.
 * Posts that need screening stay under their publication hold until a complete
 * current-source assessment or an authorized human decision resolves it.
 */

import * as repository from "./repository.js";
import { supabase } from "../../shared/db.js";
import { recordSystemEvent } from "../shared/audit.js";
import * as policyService from "./policyService.js";
import { logger } from "../../shared/logger.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
} from "../shared/contracts.js";

/**
 * A WHOLE profile: an account (`user_profile:<id>`) or a Verse persona
 * (`verse_profile:<subaccountId>`), not one of its picture slots
 * (`<id>:<column>`, screened by admission). #2708: the persona hook
 * (verseModel.js, moderateVerseProfile) held a persona the same way.
 */
export function isAccountProfileSubject(subject) {
  return (subject?.subject_type === "user_profile" || subject?.subject_type === "verse_profile")
    && !String(subject?.subject_id ?? "").includes(":");
}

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
export async function queueForMediaReview(subject, { throwOnError = false } = {}) {
  // 2.2.19z (#2693, #2708): an account's own profile (`user_profile:<id>`) or
  // a Verse persona (`verse_profile:<subaccountId>`) is never queued as one
  // subject. Each picture is screened as its own slot subject (`<id>:<column>`,
  // profileMediaAdmission.js / verseProfileMediaAdmission.js) when it is
  // uploaded, and the live values hold only released pictures. Queued here, the account's live
  // pictures went down the worker's legacy path, which held the WHOLE profile
  // on `screening_unavailable` for a legacy-host picture and silenced every
  // push to and from the account (28, 22 Nov). Covers the profile-update hook
  // and the recovery sweep; the profile's text decision is unchanged.
  if (isAccountProfileSubject(subject)) return;
  const mediaEnabled = await policyService.isClassifierEnabled("mediaScanning");
  // Disabling media scanning in policy never approves media (D-005). Items
  // admitted under a hold simply stay held for a person; nothing is released.
  if (!mediaEnabled) return;

  // Main stores { visualMedia: [url, ...] }; Verse/chat also use arrays or
  // single objects. Keep each URL and its declared type together while filtering.
  const payload = subject.media_payload?.visualMedia ?? subject.media_payload;
  const media = Array.isArray(payload)
    ? payload
    : payload
      ? [payload]
      : [];
  if (!media.length) return;

  const rows = media
    .map((item, index) => (typeof item === "string" ? { url: item,
      type: subject.media_payload?.visualMedia
        ? subject.metadata_snapshot?.metadata?.storageObjects?.[index]?.type : undefined } : item || {}))
    .map((item) => ({ url: String(item.url || item.media_url || item.image || item.src || "").trim(), type: item.type || item.kind }))
    .filter((item) => item.url)
    .map(({ url, type }) => ({
      subject_type: subject.subject_type,
      subject_id: String(subject.subject_id),
      media_url: url,
      media_type: String(type || (/\.(mp4|webm|mov|m4v|avi|mkv)(?:\?|$)/i.test(url) ? "video"
        : /\.(mp3|wav|m4a|aac|ogg|flac)(?:\?|$)/i.test(url) ? "audio"
          : /\.(jpe?g|png|webp|gif|bmp)(?:\?|$)/i.test(url) ? "image" : "unknown")).split('/')[0],
      verse_type: subject.verse_type || null,
      channel_key: subject.metadata_snapshot?.channel_key || subject.metadata_snapshot?.chat_id || null,
      user_id: Number.isFinite(Number(subject.user_id)) ? Number(subject.user_id) : null,
      subaccount_id: Number.isFinite(Number(subject.verse_subaccount_id))
        ? Number(subject.verse_subaccount_id)
        : null,
    }));
  if (!rows.length) return;

  try {
    // The total unique index guarantees one row per subject/URL. The worker
    // re-reads the current whole post; an old per-object result cannot release it.
    const { error } = await supabase
      .from("moderation_media_jobs")
      .upsert(rows, { onConflict: "subject_type,subject_id,media_url", ignoreDuplicates: true });
    if (error) throw error;

    logger.info(
      { subjectType: subject.subject_type, subjectId: subject.subject_id, count: rows.length },
      "Queued media for safety review",
    );
    // Contract §4.4: wake the worker after the job commits instead of waiting
    // for its 60 s sweep. Best effort; the sweep remains the recovery path.
    requestMediaWorkerDispatch();
  } catch (err) {
    logger.error(
      { err, subjectType: subject.subject_type, subjectId: subject.subject_id },
      "Media review enqueue failed; the send is unaffected but this image goes unscanned",
    );
    // The recovery sweep (PS-SAFE-API-002) needs to know: it reports the failure.
    if (throwOnError) throw err;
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

  const changed = await repository.updateAutomatedSubjectState(subjectType, subjectId, existing, {
    visibility_state: newVisibility,
    decision_state: newDecision,
    reason_codes: mergeReasonCodes(existing.reason_codes, reviewResult.reasonCodes),
    confidence_scores: { ...existing.confidence_scores, ...reviewResult.confidenceScores },
  });
  if (!changed) return;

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
