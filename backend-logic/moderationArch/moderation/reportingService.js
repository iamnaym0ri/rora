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
} from "../shared/contracts.js";
import { logger } from "../../shared/logger.js";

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
  // ── Validate reason code ──
  if (!ALL_REASON_CODES.includes(reasonCode)) {
    throw Object.assign(new Error("Invalid reason code"), { status: 400 });
  }

  // ── Check for duplicate report ──
  const alreadyReported = await repository.hasUserReported(
    reporterUserId,
    subjectType,
    subjectId
  );
  if (alreadyReported) {
    throw Object.assign(new Error("You have already reported this content"), { status: 409 });
  }

  // ── Prevent self-reporting ──
  const existingState = await repository.getSubjectState(subjectType, subjectId);
  if (existingState && Number(existingState.owner_user_id) === Number(reporterUserId)) {
    throw Object.assign(new Error("You cannot report your own content"), { status: 400 });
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
  let autoActioned = false;

  // Hard policy reports trigger immediate quarantine
  if (HARD_POLICY_REASONS.has(reasonCode)) {
    await escalateToQuarantine(subjectType, subjectId, existingState, [reasonCode], policyVersionId);
    autoActioned = true;
  } else {
    // Check report count thresholds
    const openCount = await repository.countOpenReportsForSubject(subjectType, subjectId);
    const quarantineThresholds = await policyService.getAutoQuarantineThresholds();
    const flagThresholds = await policyService.getAutoFlagThresholds();

    if (openCount >= quarantineThresholds.reportCount) {
      await escalateToQuarantine(subjectType, subjectId, existingState, [reasonCode], policyVersionId);
      autoActioned = true;
    } else if (openCount >= flagThresholds.reportCount) {
      await escalateToFlagged(subjectType, subjectId, existingState, [reasonCode], policyVersionId);
      autoActioned = true;
    }
  }

  return { report, autoActioned };
}

/**
 * Escalate content to quarantined state based on report thresholds.
 */
async function escalateToQuarantine(subjectType, subjectId, existingState, reasonCodes, policyVersionId) {
  const currentVisibility = existingState?.visibility_state || VISIBILITY_STATES.VISIBLE;

  // Don't downgrade from removed
  if (currentVisibility === VISIBILITY_STATES.REMOVED) return;

  const previousState = existingState
    ? { visibility: existingState.visibility_state, decision: existingState.decision_state }
    : null;

  await repository.updateSubjectState(subjectType, subjectId, {
    visibility_state: VISIBILITY_STATES.QUARANTINED,
    decision_state: DECISION_STATES.PENDING_REVIEW,
    reason_codes: mergeReasonCodes(existingState?.reason_codes, reasonCodes),
  });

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
}

/**
 * Escalate content to flagged state based on report thresholds.
 */
async function escalateToFlagged(subjectType, subjectId, existingState, reasonCodes, policyVersionId) {
  const currentDecision = existingState?.decision_state || DECISION_STATES.CLEAN;

  // Don't downgrade from pending_review or actioned
  if (currentDecision === DECISION_STATES.PENDING_REVIEW || currentDecision === DECISION_STATES.ACTIONED) return;

  const previousState = existingState
    ? { visibility: existingState.visibility_state, decision: existingState.decision_state }
    : null;

  await repository.updateSubjectState(subjectType, subjectId, {
    decision_state: DECISION_STATES.FLAGGED,
    reason_codes: mergeReasonCodes(existingState?.reason_codes, reasonCodes),
  });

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
}

// ─── Helpers ────────────────────────────────────────────────────────

function mergeReasonCodes(existing, newCodes) {
  const merged = new Set([...(existing || []), ...(newCodes || [])]);
  return [...merged];
}
