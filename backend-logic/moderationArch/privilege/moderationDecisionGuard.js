/**
 * MODERATION DECISION GUARD — restricted child-safety subjects (M10.1).
 *
 * `assertCan` is a static action → tier table with no subject context, so on
 * its own it let any moderator clear or restore a subject held for a
 * child-safety reason, rewrite its reason codes to something ordinary and then
 * "restore their own decision", or batch-clear it without seeing it. This
 * module is the subject-aware second gate, called after `assertCan`:
 *
 *   1. LOWERING a subject (clear, restore, overturn, lift a ban, batch clear)
 *      is refused for every tier while an open child-safety case exists
 *      (409 `child_safety_case_open`): the case workflow decides first.
 *   2. LOWERING a subject that carries any code in the one restricted set
 *      (`CHILD_SAFETY_RESTRICTED_CODES`) needs a safety operator (admin or
 *      root): an ordinary moderator gets 403 `child_safety_restricted`.
 *   3. Restricted codes are never overwritten: any action that replaces
 *      reason codes keeps every restricted code the subject already had.
 *   4. A human may apply `csam`, `csam_uncertain` or the priority band, but
 *      never a specialist `csam_match` or the legacy derived code: those come
 *      only from a specialist capability or history.
 *   5. A decision on a restricted subject is audited fail-closed BEFORE the
 *      state changes (no audit store → no decision); ordinary decisions are
 *      audited with bounded retries rather than fire-and-forget.
 *
 * A failed child-safety lookup fails CLOSED (503): an unknown case state is
 * not "no case".
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as auditService from "./privilegeAuditService.js";
import {
  CHILD_SAFETY_RESTRICTED_CODES,
  EMITTED_REASON_CODES,
  SYSTEM_REASON_CODES,
  PRIVILEGE_TIERS,
  hasRestrictedChildSafetyCode,
  isTierAtLeast,
  reasonCodeList,
} from "../shared/contracts.js";

export class ModerationDecisionGuardError extends Error {
  constructor(code, status, message, details = undefined) {
    super(message || code);
    this.name = "ModerationDecisionGuardError";
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }
}

/** Actions that make a subject more visible or remove a decision. */
export const LOWERING_ACTIONS = Object.freeze(new Set([
  "clear", "restore", "overturn", "lift_ban", "batch_clear", "declassify",
]));

/** The tier that may decide a restricted child-safety subject. */
export const SAFETY_OPERATOR_TIER = PRIVILEGE_TIERS.ADMIN;

/** Codes only a specialist capability (or history) may carry. */
const NOT_HUMAN_APPLICABLE = Object.freeze(new Set([
  SYSTEM_REASON_CODES.CSAM_MATCH,
  // CHILD-SAFETY-L1: only the known-content admission stage writes it.
  SYSTEM_REASON_CODES.CHILD_SAFETY_MATCH,
  SYSTEM_REASON_CODES.CSAM_SUSPECTED_DERIVED,
]));

const OPEN_CASE_EXCLUDED_STATES = ["resolved", "closed_no_escalation"];

/**
 * Open child-safety cases for a subject. Throws 503 on a failed read.
 */
export async function readOpenChildSafetyCases(subjectType, subjectId, { db = supabase } = {}) {
  const { data, error } = await db
    .from("child_safety_cases")
    .select("case_reference, state")
    .eq("subject_type", String(subjectType))
    .eq("subject_id", String(subjectId))
    // MAIN-B5 R6 (iMac review of f7b06040): closed cases are excluded BEFORE
    // the limit, so a long closed history cannot hide the open case.
    .not("state", "in", `(${OPEN_CASE_EXCLUDED_STATES.join(",")})`)
    .limit(20);
  if (error) {
    logger.error({ err: error, context: "moderationDecisionGuard.cases" }, "Child-safety case lookup failed; refusing the decision");
    throw new ModerationDecisionGuardError("child_safety_state_unavailable", 503,
      "Child-safety state could not be checked. Try again.");
  }
  return (data || []).filter((row) => !OPEN_CASE_EXCLUDED_STATES.includes(String(row.state)));
}

/**
 * Validate reason codes a person supplied. Unknown codes and specialist-only
 * codes are refused; returns the clean list.
 */
export function validateHumanReasonCodes(reasonCodes) {
  if (reasonCodes == null) return [];
  if (!Array.isArray(reasonCodes) || reasonCodes.length > EMITTED_REASON_CODES.length) {
    throw new ModerationDecisionGuardError("invalid_reason_codes", 400, "Unknown reason code");
  }
  const codes = reasonCodeList(reasonCodes);
  if (codes.length !== reasonCodes.length || codes.some((code) => !EMITTED_REASON_CODES.includes(code))) {
    throw new ModerationDecisionGuardError("invalid_reason_codes", 400, "Unknown reason code");
  }
  const reserved = codes.filter((code) => NOT_HUMAN_APPLICABLE.has(code));
  if (reserved.length) {
    throw new ModerationDecisionGuardError("reason_code_not_human_applicable", 400,
      "That reason code is set only by a specialist check", { codes: reserved });
  }
  return [...new Set(codes)];
}

/**
 * The reason codes to store when an action supplies new ones: the new codes
 * plus every restricted code the subject already carried. With no new codes
 * the stored codes stay as they are.
 */
export function preserveRestrictedCodes(previousCodes, nextCodes) {
  const previous = reasonCodeList(previousCodes);
  const next = reasonCodeList(nextCodes);
  if (!next.length) return previous;
  const kept = previous.filter((code) => CHILD_SAFETY_RESTRICTED_CODES.has(code));
  return [...new Set([...next, ...kept])];
}

/**
 * The subject-aware gate. Call after `assertCan` with the subject's current
 * state. Returns `{ restricted, openCases }`.
 */
export async function assertMayDecideSubject({ actor, action, subjectType, subjectId, state, db = supabase } = {}) {
  const restricted = hasRestrictedChildSafetyCode(state?.reason_codes);
  const lowering = LOWERING_ACTIONS.has(action);
  let openCases = [];
  if (lowering || restricted) {
    openCases = await readOpenChildSafetyCases(subjectType, subjectId, { db });
  }
  if (lowering && openCases.length) {
    throw new ModerationDecisionGuardError("child_safety_case_open", 409,
      "This item has an open child-safety case. Resolve the case through the child-safety workflow first.",
      { caseCount: openCases.length });
  }
  if (lowering && restricted && !isTierAtLeast(actor?.tier, SAFETY_OPERATOR_TIER)) {
    throw new ModerationDecisionGuardError("child_safety_restricted", 403,
      "This item is held for a child-safety reason. Only a safety operator can decide it.");
  }
  return { restricted: restricted || openCases.length > 0, openCases };
}

/**
 * Write a decision audit reliably.
 *   required: fail closed (throws 503 when the audit cannot be written). Use
 *             BEFORE a restricted decision so no such decision is unattributed.
 *   otherwise: awaited, retried a bounded number of times; a final failure is
 *             logged with the attribution fields so it is recoverable from the
 *             log stream, and never turns a completed decision into an error.
 */
export async function recordDecisionAudit(params, { required = false, attempts = 3, audit = auditService } = {}) {
  if (required) return audit.recordAuditEventRequired(params);
  let last = null;
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt += 1) {
    try {
      last = await audit.recordAuditEvent(params);
      if (last?.ok !== false) return last;
    } catch (err) {
      last = { ok: false, error: err };
    }
  }
  logger.error({
    context: "moderationDecisionGuard.audit",
    actionType: params?.actionType,
    actorAccountId: params?.actorAccountId,
    targetType: params?.targetType,
    targetId: params?.targetId,
    sessionId: params?.sessionId,
  }, "Moderation decision audit could not be written after retries");
  return last;
}
