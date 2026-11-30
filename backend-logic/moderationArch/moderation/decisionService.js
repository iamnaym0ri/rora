import { dispatchMediaInvalidation } from '../../mediaArch/mediaInvalidation.js';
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
  // Owner decision, 25 Nov 2026 (textSafety/textPolicy.js): the text of a DM or
  // of an invite-only Verse is not matched at all (no hard-policy pattern, no
  // blocklist); a DM is not rate-flagged either. Media review is queued by the
  // caller as before.
  const privateText = options && options.privateText === true;
  const skipRateChecks = options && options.skipRateChecks === true;
  const policyVersionId = await policyService.getActivePolicyId();
  const result = {
    decision: DECISION_STATES.CLEAN,
    visibility: VISIBILITY_STATES.VISIBLE,
    reasonCodes: [],
    confidenceScores: {},
    policyVersionId,
  };

  // ── 1. Hard policy checks (immediate removal) ──────────────────
  const hardResult = privateText ? { triggered: false } : await checkHardPolicies(subject);
  if (hardResult.triggered) {
    result.decision = DECISION_STATES.ACTIONED;
    result.visibility = VISIBILITY_STATES.REMOVED;
    result.reasonCodes = hardResult.reasonCodes;
    result.confidenceScores = hardResult.confidenceScores;
    return result;
  }

  // ── 2. Text pattern matching ───────────────────────────────────
  const textEnabled = await policyService.isClassifierEnabled("textPatternMatching");
  if (!platformFloorOnly && !privateText && textEnabled && subject.text_payload) {
    // #2840: identity text passes a filter, so the blocklist applies only to
    // the entries its levels don't cover (textSafety/identityText.js).
    const filter = typeof options?.blocklistFilter === "function" ? options.blocklistFilter : null;
    const textResult = await checkTextPatterns(subject.text_payload, filter);
    if (textResult.flagged) {
      mergeInto(result, textResult);
    }
  }

  // ── 3. Rate / abuse heuristics ─────────────────────────────────
  const rateEnabled = !skipRateChecks && await policyService.isClassifierEnabled("rateLimitChecks");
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
    automatic: true,
  });

  if (!stateRow) return repository.getSubjectState(subject.subject_type, subject.subject_id);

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

  if ([VISIBILITY_STATES.REMOVED, VISIBILITY_STATES.QUARANTINED, 'soft_hidden'].includes(decision.visibility)) {
    // Suppression and its purge obligation are one database transaction. The
    // scheduler retries failures without needing another moderation decision.
    await dispatchMediaInvalidation();
  }
  return stateRow;
}

/**
 * Full write-time moderation pipeline:
 * normalize → evaluate → apply → return decision.
 *
 * Returns the decision so the caller knows whether to proceed or reject.
 */
export async function moderateAtWriteTime(subject, options = {}) {
  // The insert trigger already persisted this publication decision. A later
  // text-only evaluation cannot complete the required media/human checks, nor
  // replace a decision a moderator made while this hook was waiting.
  const publicationHold = subject.metadata_snapshot?.metadata?.moderationGate?.hold;
  if (subject.subject_type === 'post' && publicationHold != null && publicationHold !== false) {
    const state = await repository.getSubjectState(subject.subject_type, subject.subject_id);
    if (!state) throw new Error('Publication hold state is unavailable');
    return {
      decision: state.decision_state,
      visibility: state.visibility_state,
      reasonCodes: state.reason_codes || [],
      confidenceScores: state.confidence_scores || {},
      policyVersionId: state.policy_version || null,
    };
  }
  // A message inserted under a private media admission (contract §3.3) already
  // carries its hold, created by the insert trigger in the same transaction.
  // The text pass still runs, but it may only make the hold STRICTER: a clean
  // text verdict must not write a clean baseline over the hold, and a
  // non-clean one escalates the hold so the media release cannot publish
  // offending text alongside cleared media.
  const admission = subject.metadata_snapshot?.media_admission || subject.metadata_snapshot?.meta?.mediaAdmission;
  if (subject.subject_type !== 'post' && admission && typeof admission === 'object' && admission.state !== 'released') {
    return moderateAdmissionHeldMessage(subject, options);
  }
  const decision = await evaluate(subject, options);
  const skipCleanBaseline = options && options.skipCleanBaseline === true;
  let persisted;

  // Only persist state if content needs tracking
  if (decision.decision !== DECISION_STATES.CLEAN) {
    persisted = await applyDecision(subject, decision);
  } else if (!skipCleanBaseline) {
    // Still register clean content so read filter has a baseline
    persisted = await repository.upsertSubjectState({
      subjectType: subject.subject_type,
      subjectId: subject.subject_id,
      originArchitecture: subject.origin_architecture,
      verseType: subject.verse_type,
      ownerUserId: subject.user_id,
      ownerSubaccountId: subject.verse_subaccount_id,
      visibilityState: VISIBILITY_STATES.VISIBLE,
      decisionState: DECISION_STATES.CLEAN,
      policyVersion: decision.policyVersionId,
      automatic: true,
    });
    if (!persisted) persisted = await repository.getSubjectState(subject.subject_type, subject.subject_id);
  }

  if (persisted?.visibility_state) return {
    decision: persisted.decision_state, visibility: persisted.visibility_state,
    reasonCodes: persisted.reason_codes || [], confidenceScores: persisted.confidence_scores || {},
    policyVersionId: persisted.policy_version || null,
  };
  return decision;
}

function decisionFromState(state) {
  return {
    decision: state.decision_state,
    visibility: state.visibility_state,
    reasonCodes: state.reason_codes || [],
    confidenceScores: state.confidence_scores || {},
    policyVersionId: state.policy_version || null,
  };
}

/**
 * The text half of an admission-held message. Never lowers the hold, never
 * writes a clean baseline, never releases. A non-clean verdict escalates the
 * hold to quarantine (or removal for a hard-policy hit) through the optimistic
 * automated writer, so a moderator's concurrent decision is not overwritten.
 */
async function moderateAdmissionHeldMessage(subject, options = {}) {
  const state = await repository.getSubjectState(subject.subject_type, subject.subject_id);
  // The insert trigger writes the hold in the insert's transaction, so a
  // missing row means the admission trigger is absent: fail closed rather than
  // writing a visible baseline for unscreened media.
  if (!state) throw new Error('Media admission hold state is unavailable');
  const decision = await evaluate(subject, options);
  // Any non-clean text verdict (flagged included) goes to a person: the media
  // release would otherwise publish the text with the flag erased, which is
  // the same rule the publication gate applies to a post's text hit.
  if (decision.decision === DECISION_STATES.CLEAN) return decisionFromState(state);
  const removed = decision.visibility === VISIBILITY_STATES.REMOVED;
  const updates = {
    visibility_state: removed ? VISIBILITY_STATES.REMOVED : VISIBILITY_STATES.QUARANTINED,
    decision_state: removed ? DECISION_STATES.ACTIONED : DECISION_STATES.PENDING_REVIEW,
    reason_codes: [...new Set([...(state.reason_codes || []), ...(decision.reasonCodes || [])])],
    confidence_scores: { ...(state.confidence_scores || {}), ...(decision.confidenceScores || {}) },
    policy_version: decision.policyVersionId || state.policy_version || null,
    metadata: { ...(state.metadata || {}), admissionTextEscalatedAt: new Date().toISOString() },
  };
  const changed = await repository.updateAutomatedSubjectState(subject.subject_type, subject.subject_id, state, updates);
  if (!changed) return decisionFromState(await repository.getSubjectState(subject.subject_type, subject.subject_id) || state);
  recordSystemEvent({
    subjectType: subject.subject_type,
    subjectId: subject.subject_id,
    eventType: removed ? MOD_EVENT_TYPES.AUTO_REMOVED : MOD_EVENT_TYPES.AUTO_QUARANTINED,
    previousState: { visibility: state.visibility_state, decision: state.decision_state },
    newState: { visibility: updates.visibility_state, decision: updates.decision_state, admission: 'text_escalation' },
    reasonCodes: decision.reasonCodes,
    policyVersion: decision.policyVersionId,
  }).catch((err) => logger.error({ err, context: "moderationAudit" }, "Moderation audit event failed"));
  await dispatchMediaInvalidation();
  return decisionFromState(changed);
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
async function checkTextPatterns(textPayload, filter = null) {
  const result = { flagged: false, reasonCodes: [], confidenceScores: {} };
  const text = textPayload.toLowerCase();

  const listed = await policyService.getTextBlocklist();
  const blocklist = filter ? (listed || []).filter(filter) : listed;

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
