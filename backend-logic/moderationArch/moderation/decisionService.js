/**
 * Moderation Decision Service
 *
 * Evaluates a NormalizedSubject and returns a moderation decision.
 * Runs synchronously at write time for text checks and rate heuristics.
 * Queues async work for media scanning and expensive classifiers.
 *
 * Decision outcomes:
 *   - CLEAN       → content proceeds normally
 *   - FLAGGED     → content is created but flagged for review
 *   - QUARANTINED → content is hidden pending review
 *   - REMOVED     → content is immediately suppressed (hard policy violations)
 */

import * as policyService from "./policyService.js";
import * as repository from "./repository.js";
import { recordSystemEvent } from "../shared/audit.js";
import { purgeMediaReferences } from "../../mediaArch/cdnPurge.js";
import { mintObjectReference, resolveOwnMediaUrl } from "../../mediaArch/mediaReference.js";
import { logger } from "../../shared/logger.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
  HARD_POLICY_REASONS,
  REASON_CODES,
} from "../shared/contracts.js";

/**
 * Evaluate a normalized subject at write time.
 * Returns { decision, visibility, reasonCodes, confidenceScores, policyVersionId }.
 *
 * @param {NormalizedSubject} subject - Output of subjectNormalizer.normalize()
 * @returns {Promise<ModerationDecision>}
 */
export async function evaluate(subject, options = {}) {
  const platformFloorOnly = options && options.platformFloorOnly === true;
  const policyVersionId = await policyService.getActivePolicyId();
  const result = {
    decision: DECISION_STATES.CLEAN,
    visibility: VISIBILITY_STATES.VISIBLE,
    reasonCodes: [],
    confidenceScores: {},
    policyVersionId,
  };

  // ── 1. Hard policy checks (immediate removal) ──────────────────
  const hardResult = await checkHardPolicies(subject);
  if (hardResult.triggered) {
    result.decision = DECISION_STATES.ACTIONED;
    result.visibility = VISIBILITY_STATES.REMOVED;
    result.reasonCodes = hardResult.reasonCodes;
    result.confidenceScores = hardResult.confidenceScores;
    return result;
  }

  // ── 2. Text pattern matching ───────────────────────────────────
  const textEnabled = await policyService.isClassifierEnabled("textPatternMatching");
  if (!platformFloorOnly && textEnabled && subject.text_payload) {
    const textResult = await checkTextPatterns(subject.text_payload);
    if (textResult.flagged) {
      mergeInto(result, textResult);
    }
  }

  // ── 3. Rate / abuse heuristics ─────────────────────────────────
  const rateEnabled = await policyService.isClassifierEnabled("rateLimitChecks");
  if (rateEnabled) {
    const rateResult = await checkRateAbuse(subject);
    if (rateResult.flagged) {
      mergeInto(result, rateResult);
    }
  }

  // ── 4. Determine final decision from accumulated signals ───────
  if (result.reasonCodes.length > 0) {
    const maxConfidence = Math.max(
      ...Object.values(result.confidenceScores).map(Number).filter(Number.isFinite),
      0
    );

    const quarantineThresholds = await policyService.getAutoQuarantineThresholds();
    const flagThresholds = await policyService.getAutoFlagThresholds();

    if (maxConfidence >= quarantineThresholds.confidenceScore) {
      result.decision = DECISION_STATES.PENDING_REVIEW;
      result.visibility = VISIBILITY_STATES.QUARANTINED;
    } else if (maxConfidence >= flagThresholds.confidenceScore) {
      result.decision = DECISION_STATES.FLAGGED;
      result.visibility = VISIBILITY_STATES.VISIBLE; // flagged but still visible until review
    } else {
      // Low confidence — flag for review but don't hide
      result.decision = DECISION_STATES.FLAGGED;
      result.visibility = VISIBILITY_STATES.VISIBLE;
    }
  }

  return result;
}

/**
 * Apply a moderation decision to the database.
 * Creates or updates the moderation_subject_state row and logs audit event.
 *
 * @param {NormalizedSubject} subject
 * @param {ModerationDecision} decision - Output of evaluate()
 */
export async function applyDecision(subject, decision) {
  const previousState = await repository.getSubjectState(
    subject.subject_type,
    subject.subject_id
  );

  const stateRow = await repository.upsertSubjectState({
    subjectType: subject.subject_type,
    subjectId: subject.subject_id,
    originArchitecture: subject.origin_architecture,
    verseType: subject.verse_type,
    ownerUserId: subject.user_id,
    ownerSubaccountId: subject.verse_subaccount_id,
    visibilityState: decision.visibility,
    decisionState: decision.decision,
    reasonCodes: decision.reasonCodes,
    confidenceScores: decision.confidenceScores,
    policyVersion: decision.policyVersionId,
  });

  // Log audit event if decision is not clean
  if (decision.decision !== DECISION_STATES.CLEAN) {
    const eventType =
      decision.visibility === VISIBILITY_STATES.REMOVED
        ? MOD_EVENT_TYPES.AUTO_REMOVED
        : decision.visibility === VISIBILITY_STATES.QUARANTINED
          ? MOD_EVENT_TYPES.AUTO_QUARANTINED
          : MOD_EVENT_TYPES.AUTO_FLAGGED;

    recordSystemEvent({
      subjectType: subject.subject_type,
      subjectId: subject.subject_id,
      eventType,
      previousState: previousState
        ? { visibility: previousState.visibility_state, decision: previousState.decision_state }
        : null,
      newState: { visibility: decision.visibility, decision: decision.decision },
      reasonCodes: decision.reasonCodes,
      policyVersion: decision.policyVersionId,
    }).catch((err) => logger.error({ err, context: "moderationAudit" }, "Moderation audit event failed")); // fire-and-forget
  }

  // Hiding a subject in the database does not stop the CDN serving its
  // pictures. Until this call existed, a removed image stayed retrievable from
  // the edge at its public URL for as long as its cache lifetime allowed —
  // moderation could suppress the post and not the bytes.
  //
  // Only on a TRANSITION into a non-visible state: re-applying the same
  // decision (a rescan, a retry) must not spend the zone's purge budget again.
  const nowHidden = decision.visibility === VISIBILITY_STATES.REMOVED
    || decision.visibility === VISIBILITY_STATES.QUARANTINED;
  const wasHidden = previousState?.visibility_state === VISIBILITY_STATES.REMOVED
    || previousState?.visibility_state === VISIBILITY_STATES.QUARANTINED;
  if (nowHidden && !wasHidden) {
    // Fire-and-forget for the same reason the audit event above is: this runs
    // inside a write-time hook, and a Cloudflare outage must not fail the
    // moderation decision. purgeMediaReferences never throws and reports every
    // outcome itself, including "not configured".
    purgeMediaReferences(subjectMediaReferences(subject), { context: "moderationRemoval" })
      .catch((err) => logger.error({ err, context: "moderationPurge" }, "CDN purge dispatch failed"));
  }

  return stateRow;
}

/**
 * The Rora media references attached to a subject, for invalidation.
 *
 * Reads `media_payload` the same way the async media review does, because that
 * is where verse chat stores images — the normalizer does not lift them into
 * `attachments`. Anything that is not one of this backend's own media URLs is
 * dropped rather than guessed at: purging a prefix we do not own would evict a
 * stranger's cache entry, and a provider URL is not ours to invalidate.
 */
function subjectMediaReferences(subject) {
  const payload = Array.isArray(subject?.media_payload)
    ? subject.media_payload
    : subject?.media_payload
      ? [subject.media_payload]
      : [];

  const references = [];
  for (const item of payload) {
    const url = String(
      (typeof item === "string" ? item : item?.url || item?.media_url) || "",
    ).trim();
    if (!url) continue;
    const own = resolveOwnMediaUrl(url);
    if (!own) continue;
    const reference = mintObjectReference({ bucket: own.bucket, objectKey: own.objectKey });
    if (reference) references.push(reference);
  }
  return references;
}

/**
 * Full write-time moderation pipeline:
 * normalize → evaluate → apply → return decision.
 *
 * Returns the decision so the caller knows whether to proceed or reject.
 */
export async function moderateAtWriteTime(subject, options = {}) {
  const decision = await evaluate(subject, options);
  const skipCleanBaseline = options && options.skipCleanBaseline === true;

  // Only persist state if content needs tracking
  if (decision.decision !== DECISION_STATES.CLEAN) {
    await applyDecision(subject, decision);
  } else if (!skipCleanBaseline) {
    // Still register clean content so read filter has a baseline
    await repository.upsertSubjectState({
      subjectType: subject.subject_type,
      subjectId: subject.subject_id,
      originArchitecture: subject.origin_architecture,
      verseType: subject.verse_type,
      ownerUserId: subject.user_id,
      ownerSubaccountId: subject.verse_subaccount_id,
      visibilityState: VISIBILITY_STATES.VISIBLE,
      decisionState: DECISION_STATES.CLEAN,
      policyVersion: decision.policyVersionId,
    });
  }

  return decision;
}

// ─── Internal Classifiers ───────────────────────────────────────────

/**
 * Hard policy checks — CSAM, credible threats, illegal content.
 * These trigger immediate removal with no review queue.
 */
async function checkHardPolicies(subject) {
  const result = { triggered: false, reasonCodes: [], confidenceScores: {} };
  const text = (subject.text_payload || "").toLowerCase();

  const autoRemovePatterns = await policyService.getAutoRemovePatterns();

  for (const patternStr of autoRemovePatterns) {
    try {
      const regex = new RegExp(patternStr, "i");
      if (regex.test(text)) {
        result.triggered = true;
        result.reasonCodes.push(REASON_CODES.ILLEGAL_CONTENT);
        result.confidenceScores.autoRemovePattern = 1.0;
        return result;
      }
    } catch {
      // Invalid regex in policy — skip
    }
  }

  return result;
}

/**
 * Text pattern matching against blocklist.
 */
async function checkTextPatterns(textPayload) {
  const result = { flagged: false, reasonCodes: [], confidenceScores: {} };
  const text = textPayload.toLowerCase();

  const blocklist = await policyService.getTextBlocklist();

  for (const entry of blocklist) {
    const term = typeof entry === "string" ? entry : entry.term;
    const reason = (typeof entry === "object" && entry.reason) || REASON_CODES.OTHER;
    const confidence = (typeof entry === "object" && entry.confidence) || 0.7;

    if (term && text.includes(term.toLowerCase())) {
      result.flagged = true;
      if (!result.reasonCodes.includes(reason)) {
        result.reasonCodes.push(reason);
      }
      result.confidenceScores[`blocklist_${term}`] = confidence;
    }
  }

  return result;
}

/**
 * Rate / abuse heuristics.
 * Checks recent post volume by this user against policy rate limits.
 */
async function checkRateAbuse(subject) {
  const result = { flagged: false, reasonCodes: [], confidenceScores: {} };

  // Rate check is based on content_kind and user_id
  // We check how many moderation_subject_state records this user has created recently
  const rateLimits = await policyService.getRateLimits();

  let limitKey = null;
  let maxPerWindow = null;
  let windowMs = 60 * 60 * 1000; // 1 hour default

  switch (subject.content_kind) {
    case "post":
      limitKey = "postsPerHour";
      maxPerWindow = rateLimits.postsPerHour;
      break;
    case "comment":
      limitKey = "commentsPerHour";
      maxPerWindow = rateLimits.commentsPerHour;
      break;
    case "main_dm":
    case "verse_dm":
    case "verse_chat":
      limitKey = "messagesPerMinute";
      maxPerWindow = rateLimits.messagesPerMinute;
      windowMs = 60 * 1000; // 1 minute for messages
      break;
    default:
      return result;
  }

  if (!maxPerWindow) return result;

  // Count recent entries from this user
  const since = new Date(Date.now() - windowMs).toISOString();

  // Use supabase directly for this specialized query
  const { supabase } = await import("../../shared/db.js");
  const { count, error } = await supabase
    .from("moderation_subject_state")
    .select("*", { count: "exact", head: true })
    .eq("owner_user_id", subject.user_id)
    .eq("subject_type", subject.subject_type)
    .gte("created_at", since);

  if (error) {
    logger.error({ err: error, context: "checkRateAbuse" }, "Moderation rate check failed");
    return result;
  }

  if ((count || 0) >= maxPerWindow) {
    result.flagged = true;
    result.reasonCodes.push(REASON_CODES.SPAM);
    result.confidenceScores.rateAbuse = 0.8;
  }

  return result;
}

// ─── Helpers ────────────────────────────────────────────────────────

function mergeInto(target, source) {
  for (const rc of source.reasonCodes) {
    if (!target.reasonCodes.includes(rc)) {
      target.reasonCodes.push(rc);
    }
  }
  Object.assign(target.confidenceScores, source.confidenceScores);
}
