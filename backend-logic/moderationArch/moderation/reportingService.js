import { resolvePostReportTarget } from "./postReportTarget.js";
/**
 * Reporting Service
 *
 * Handles user-submitted content reports.
 * Performs threshold checks and triggers auto-moderation when report
 * counts exceed policy-defined limits.
 */

import * as repository from "./repository.js";
import * as policyService from "./policyService.js";
import { recordUserEvent, recordSystemEvent } from "../shared/audit.js";
import {
  REPORT_STATUSES,
  MOD_EVENT_TYPES,
  VISIBILITY_STATES,
  DECISION_STATES,
  ALL_REASON_CODES,
  HARD_POLICY_REASONS,
  SUBJECT_TYPES,
  REASON_CODES,
  REPORT_DETAILS_MIN_FOR_OTHER,
} from "../shared/contracts.js";
import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { updateSeedAsset } from "../../verseArch/seedAssetModel.js";

/**
 * Prove the thing being reported exists before a report about it is filed.
 *
 * `submitReport` has never checked. For the seven subject types it already
 * accepted that is survivable — a report naming a nonexistent post is noise in
 * a queue. For `seed_asset` it is not: the id is the primary key of Rora's own
 * curated table, and a report that silently creates a case for an id nobody can
 * resolve gives an operator an item they cannot action and cannot close.
 *
 * Seed assets are resolved here; MAIN-B4 also resolves post coordinates in
 * postReportTarget.js. Other subject types retain their existing behavior.
 *
 * It returns the ORIGIN ARCHITECTURE and the VERSE TYPE from the row rather
 * than trusting the client's. A reporter should not be able to file a seed
 * asset into the Main queue by saying so.
 *
 * It deliberately reads only what it needs to answer "does this exist and where
 * does it belong": no caption, no source payload, no URL. A report must not
 * become a way to read a target.
 */
async function resolveSeedAssetTarget(subjectId) {
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .select("id, verse_type")
    .eq("id", subjectId)
    .maybeSingle();
  if (error) {
    logger.error({ err: error, subjectId, context: "resolveSeedAssetTarget" }, "Seed asset lookup failed");
    // A lookup that failed is not a target that is missing. Refusing with 503
    // keeps a transient database problem from teaching a reporter that curated
    // content does not exist.
    throw Object.assign(new Error("Unable to file this report right now"), { status: 503, code: "report_unavailable" });
  }
  if (!data) throw Object.assign(new Error("That content could not be found"), { status: 404, code: "report_target_not_found" });
  return { originArchitecture: "verse", verseType: data.verse_type || null };
}

/**
 * Submit a content report from a regular user.
 *
 * @param {Object} params
 * @param {number} params.reporterUserId
 * @param {number|null} params.reporterSubaccountId
 * @param {string} params.subjectType
 * @param {string} params.subjectId
 * @param {string} params.originArchitecture
 * @param {string|null} params.verseType
 * @param {string} params.reasonCode
 * @param {string|null} params.details
 * @returns {{ report, autoActioned }}
 */
export async function submitReport({
  reporterUserId,
  reporterSubaccountId = null,
  subjectType,
  subjectId,
  originArchitecture,
  verseType = null,
  reasonCode,
  details = null,
}) {
  /* eslint-disable no-param-reassign -- the target row, not the client, decides
     where a seed-asset report belongs; see resolveSeedAssetTarget. */
  // ── Validate reason code ──
  if (!ALL_REASON_CODES.includes(reasonCode)) {
    throw Object.assign(new Error("Invalid reason code"), { status: 400, code: "invalid_report_reason" });
  }
  // MAIN-B5 §6 (C5-6.2): "Other" says nothing on its own, so it carries the
  // reporter's words or it is not filed. Same floor the Main client enforces.
  if (reasonCode === REASON_CODES.OTHER && String(details || "").trim().length < REPORT_DETAILS_MIN_FOR_OTHER) {
    throw Object.assign(new Error("Add a few words about what is wrong"), { status: 400, code: "report_details_required" });
  }

  // ── Resolve the target, for the types that can be resolved ──
  if (subjectType === "seed_asset") {
    const resolved = await resolveSeedAssetTarget(subjectId);
    originArchitecture = resolved.originArchitecture;
    verseType = resolved.verseType;
  }

  if (subjectType === "post") {
    const target = await resolvePostReportTarget(subjectId, reporterUserId, reporterSubaccountId);
    subjectId = target.subjectId;
    originArchitecture = target.originArchitecture;
    verseType = target.verseType;
    reporterSubaccountId = target.reporterSubaccountId;
  }

  // ── Check for duplicate report ──
  const alreadyReported = await repository.hasUserReported(
    reporterUserId,
    subjectType,
    subjectId
  );
  if (alreadyReported) {
    throw Object.assign(new Error("You have already reported this content"), { status: 409, code: "report_duplicate" });
  }

  // ── Prevent self-reporting ──
  const existingState = await repository.getSubjectState(subjectType, subjectId);
  if (existingState && Number(existingState.owner_user_id) === Number(reporterUserId)) {
    throw Object.assign(new Error("You cannot report your own content"), { status: 400, code: "report_own_content" });
  }

  // ── Create the report ──
  const report = await repository.createReport({
    reporterUserId,
    reporterSubaccountId,
    subjectType,
    subjectId,
    originArchitecture,
    verseType,
    reasonCode,
    details,
  });

  let autoActioned = false;
  let reviewAutomationPending = false;
  try {
    // ── Audit log ──
    const policyVersionId = await policyService.getActivePolicyId();
    recordUserEvent({
      subjectType,
      subjectId,
      eventType: MOD_EVENT_TYPES.REPORTED,
      userId: reporterUserId,
      reasonCodes: [reasonCode],
      policyVersion: policyVersionId,
    }).catch((err) => {
      logger.error({ err, context: "reportingService.submitReport", subjectType, subjectId }, "Failed to record user report audit event");
    });

    // ── Threshold checks ──
    const origin = { originArchitecture, verseType };

    // Hard policy reports trigger immediate quarantine
    if (HARD_POLICY_REASONS.has(reasonCode)) {
      autoActioned = await escalateToQuarantine(subjectType, subjectId, existingState, [reasonCode], policyVersionId, origin);
    } else {
      // Check report count thresholds
      const openCount = await repository.countOpenReportsForSubject(subjectType, subjectId);
      const quarantineThresholds = await policyService.getAutoQuarantineThresholds();
      const flagThresholds = await policyService.getAutoFlagThresholds();

      if (openCount >= quarantineThresholds.reportCount) {
        autoActioned = await escalateToQuarantine(subjectType, subjectId, existingState, [reasonCode], policyVersionId, origin);
      } else if (openCount >= flagThresholds.reportCount) {
        autoActioned = await escalateToFlagged(subjectType, subjectId, existingState, [reasonCode], policyVersionId, origin);
      }
    }
  } catch (err) {
    // Persistence succeeded. The admin report queue is durable even if an
    // automated policy/escalation dependency failed after the insert.
    reviewAutomationPending = true;
    logger.error({ err, reportId: report.id, subjectType, subjectId, context: "reportingService.postPersistence" },
      "Report saved; automatic review requires attention");
  }

  return { report, autoActioned, reviewAutomationPending };
}

/**
 * Escalate content to quarantined state based on report thresholds.
 */
async function escalateToQuarantine(subjectType, subjectId, existingState, reasonCodes, policyVersionId, origin) {
  const currentVisibility = existingState?.visibility_state || VISIBILITY_STATES.VISIBLE;

  // Don't downgrade from removed
  if (currentVisibility === VISIBILITY_STATES.REMOVED) return false;

  const previousState = existingState
    ? { visibility: existingState.visibility_state, decision: existingState.decision_state }
    : null;

  const changed = await writeAutomatedState(subjectType, subjectId, existingState, policyVersionId, origin, {
    visibility_state: VISIBILITY_STATES.QUARANTINED,
    decision_state: DECISION_STATES.PENDING_REVIEW,
    reason_codes: mergeReasonCodes(existingState?.reason_codes, reasonCodes),
  });
  if (!changed) return false;

  // A seed asset carries its state in TWO places, and the curated feed reads
  // the other one. `verse_seed_assets.feed_eligible` is what decides whether an
  // asset is served; `moderation_subject_state` is what the read filter and the
  // admin queue look at. `seedAssetModerationService` keeps them in step for an
  // operator action, and nothing kept them in step here — so a user report that
  // quarantined a seed asset would have hidden it from the queue's point of
  // view while the feed carried on serving it. Making seed assets reportable is
  // what turns that latent split into a live one, so it is closed here.
  if (subjectType === SUBJECT_TYPES.SEED_ASSET) {
    try {
      await updateSeedAsset(subjectId, { moderation_status: "review", feed_eligible: false });
    } catch (err) {
      // Not fatal to the report: the quarantine above already stands, and a
      // failure here must not lose the reporter's report. It IS logged loudly,
      // because the two records are now out of step until someone repairs it.
      logger.error({ err, subjectId, context: "reportingService.escalateToQuarantine.seedAsset" },
        "Seed asset quarantined in moderation state but still feed-eligible");
    }
  }

  recordSystemEvent({
    subjectType,
    subjectId,
    eventType: MOD_EVENT_TYPES.AUTO_QUARANTINED,
    previousState,
    newState: {
      visibility: VISIBILITY_STATES.QUARANTINED,
      decision: DECISION_STATES.PENDING_REVIEW,
    },
    reasonCodes,
    policyVersion: policyVersionId,
  }).catch((err) => {
    logger.error({ err, context: "reportingService.escalateToQuarantine", subjectType, subjectId }, "Failed to record system quarantine event");
  });
  return true;
}

/**
 * Escalate content to flagged state based on report thresholds.
 */
async function escalateToFlagged(subjectType, subjectId, existingState, reasonCodes, policyVersionId, origin) {
  const currentDecision = existingState?.decision_state || DECISION_STATES.CLEAN;

  // Don't downgrade from pending_review or actioned
  if (currentDecision === DECISION_STATES.PENDING_REVIEW || currentDecision === DECISION_STATES.ACTIONED) return false;

  const previousState = existingState
    ? { visibility: existingState.visibility_state, decision: existingState.decision_state }
    : null;

  const changed = await writeAutomatedState(subjectType, subjectId, existingState, policyVersionId, origin, {
    decision_state: DECISION_STATES.FLAGGED,
    reason_codes: mergeReasonCodes(existingState?.reason_codes, reasonCodes),
  });
  if (!changed) return false;

  recordSystemEvent({
    subjectType,
    subjectId,
    eventType: MOD_EVENT_TYPES.AUTO_FLAGGED,
    previousState,
    newState: {
      visibility: existingState?.visibility_state || VISIBILITY_STATES.VISIBLE,
      decision: DECISION_STATES.FLAGGED,
    },
    reasonCodes,
    policyVersion: policyVersionId,
  }).catch((err) => {
    logger.error({ err, context: "reportingService.escalateToFlagged", subjectType, subjectId }, "Failed to record system flagged event");
  });
  return true;
}

// ─── Helpers ────────────────────────────────────────────────────────

// Content reported before anything moderated it has no state row, and the
// guarded update matches nothing — so a hard-policy report could never
// quarantine it. Insert instead; a row created concurrently by a trigger or a
// person is never replaced. No owner is known here, so no owner notice is sent,
// the same as the update path.
function writeAutomatedState(subjectType, subjectId, existingState, policyVersionId, origin, updates) {
  if (existingState) {
    return repository.updateAutomatedSubjectState(subjectType, subjectId, existingState, updates);
  }
  return repository.upsertSubjectState({
    subjectType,
    subjectId,
    originArchitecture: origin.originArchitecture,
    verseType: origin.verseType,
    ownerUserId: null,
    visibilityState: updates.visibility_state,
    decisionState: updates.decision_state,
    reasonCodes: updates.reason_codes,
    policyVersion: policyVersionId,
    automatic: true,
  });
}

function mergeReasonCodes(existing, newCodes) {
  const merged = new Set([...(existing || []), ...(newCodes || [])]);
  return [...merged];
}
