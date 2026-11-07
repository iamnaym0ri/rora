/**
 * CHILD-SAFETY CASES, FOR THE ADMIN PANEL.
 *
 * Every write goes through a SECURITY DEFINER function that re-checks the
 * actor itself. `service_role` holds SELECT on `child_safety_cases` and
 * nothing else, so this module cannot write the table directly even if a bug
 * here tried to — the authority lives in the database, and the session tier
 * check in the router is a second gate rather than the only one.
 *
 * ─── WHY THIS EXISTS WHEN A CLI ALREADY DID IT ─────────────────────────────
 *
 * `scripts/childSafetyCase.mjs` argued that acts carrying legal weight "have
 * no business travelling through an HTTP surface that a session can reach".
 * That reasoning held while nobody but a developer could act. It stopped
 * holding when the owner assigned human review to moderators as a function:
 * a workflow only a developer with a shell can run is not a workflow, and
 * routine operations must not depend on somebody running a script.
 *
 * The CLI stays. It is the right tool for a one-off from a controlled machine,
 * and it is the fallback if the portal is down.
 *
 * ─── WHAT IS DELIBERATELY NOT HERE ─────────────────────────────────────────
 *
 * Nothing sends anything to anyone. There is no external submission, no
 * notification and no message. `record-report` records that a human made a
 * referral through the established process; it does not make one. Resolving a
 * case leaves `external_report_status` untouched — proved in the migration's
 * own verification — so no panel button can imply a report was filed.
 *
 * No raw material passes through here. Assessment and evidence references are
 * pointers into the access-restricted operational store; the schema holds no
 * description, filename or URL, and this module adds none.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

/** The columns a panel may read. Deliberately not `select("*")`. */
const CASE_COLUMNS = [
  "case_reference", "subject_type", "subject_id", "state",
  "opened_at", "opened_by", "assigned_to", "assessment_ref",
  "external_report_status", "external_report_reference", "external_reported_at",
  "acknowledgment_reference", "acknowledged_at",
  "resolution", "resolved_at", "updated_at", "origin",
  // Round 2.2.6 S-03 (migration 44): the automated CyberTipline report's state and NCMEC report id (no token, no detail).
  "ncmec_report_state", "ncmec_environment", "ncmec_report_id", "ncmec_updated_at",
].join(", ");

/**
 * CHILD-SAFETY-L1: the case clock. A case is `reportPending` while it awaits an
 * external report that has not been recorded (state awaiting_external_report,
 * external_report_status not_reported): the state a known-content match opens.
 * The portal shows its age from `reportPendingSince`. A blocked upload has no
 * content subject at all (`upload_admission`, subject id = evidence id), and no
 * API path can read its evidence, so `subjectKind` tells the panel to render
 * nothing but metadata.
 */
export function withCaseClock(row) {
  if (!row) return row;
  const reportPending = row.state === "awaiting_external_report" && row.external_report_status === "not_reported";
  return {
    ...row,
    reportPending,
    reportPendingSince: reportPending ? row.opened_at : null,
    subjectKind: row.subject_type === "upload_admission" ? "blocked_upload" : "content",
  };
}

export const CASE_STATES = Object.freeze([
  "open", "assessing", "awaiting_external_report", "resolved", "closed_no_escalation",
]);
export const EXTERNAL_REPORT_STATES = Object.freeze(["not_reported", "reported", "acknowledged"]);

/** Postgres error → HTTP, so a refusal from the database reads as a refusal. */
function translate(error, fallback = "child_safety_operation_failed") {
  const message = String(error?.message || "");
  const known = [
    ["safety_operator_required", 403],
    ["assignee_must_be_a_safety_operator", 400],
    ["case_not_found_or_not_reported", 409],
    ["case_not_found", 404],
    ["external_reference_required", 400],
    ["acknowledgment_reference_required", 400],
    ["assessment_reference_required", 400],
    ["resolution_required", 400],
    ["subject_required", 400],
    ["report_time_must_be_actual", 400],
    ["reviewed_actual_report_required", 400],
  ];
  for (const [code, status] of known) {
    if (message.includes(code)) return Object.assign(new Error(code), { status });
  }
  logger.error({ err: error, context: "childSafetyCaseService" }, "Child-safety operation failed");
  return Object.assign(new Error(fallback), { status: 500 });
}

/**
 * CHILD-SAFETY-L1 (iMac review PS-SAFE-API-712): the owner-alert delivery state
 * of blocked-upload cases (sent, pending with attempts, or failed), so a lost
 * alert is visible where the operator works. State and attempts only.
 */
async function withAlertStates(rows) {
  const refs = rows.filter((r) => r?.subject_type === "upload_admission").map((r) => r.case_reference);
  if (!refs.length) return rows;
  const { data, error } = await supabase.rpc("known_content_alert_states_v1", { p_cases: refs });
  const byRef = new Map((Array.isArray(data) ? data : []).map((a) => [a.case_reference, { state: a.alert_state, attempts: a.attempts }]));
  return rows.map((r) => (r?.subject_type === "upload_admission"
    ? { ...r, ownerAlert: error ? { state: "unknown", attempts: null } : (byRef.get(r.case_reference) || { state: "unknown", attempts: null }) }
    : r));
}

export async function listCases({ state = null, externalReportStatus = null, assignedTo = null,
  reportPending = false, limit = 50, offset = 0 } = {}) {
  let query = supabase
    .from("child_safety_cases")
    .select(CASE_COLUMNS, { count: "exact" });
  if (reportPending) {
    // The report-pending queue: oldest first, because age is what matters.
    query = query.eq("state", "awaiting_external_report").eq("external_report_status", "not_reported")
      .order("opened_at", { ascending: true });
  } else {
    // Open work first, then most recently touched. An operator opening this
    // screen is looking for what still needs doing.
    query = query.order("resolved_at", { ascending: true, nullsFirst: true })
      .order("updated_at", { ascending: false });
  }
  query = query.range(offset, offset + limit - 1);

  if (state) query = query.eq("state", state);
  if (externalReportStatus) query = query.eq("external_report_status", externalReportStatus);
  if (assignedTo) query = query.eq("assigned_to", assignedTo);

  const { data, error, count } = await query;
  if (error) throw translate(error, "child_safety_list_failed");
  return { cases: await withAlertStates((data || []).map(withCaseClock)), total: count ?? (data || []).length };
}

export async function getCase(caseReference) {
  const { data, error } = await supabase
    .from("child_safety_cases").select(CASE_COLUMNS).eq("case_reference", caseReference).maybeSingle();
  if (error) throw translate(error, "child_safety_read_failed");
  if (!data) return null;

  // Evidence holds belong to the case view: a hold is what stops a purge, and
  // an operator deciding on a case needs to see one exists. Object keys are
  // included because an operator acts on them; bytes never are.
  const { data: holds } = await supabase
    .from("safety_media_holds")
    .select("bucket, object_key, reported_at, expires_at, review_at")
    .eq("case_reference", caseReference);

  const [withAlert] = await withAlertStates([withCaseClock(data)]);
  return { ...withAlert, evidenceHolds: holds || [] };
}

export async function openCase({ actorId, subjectType, subjectId, assessmentRef }) {
  const { data, error } = await supabase.rpc("open_child_safety_case_v1", {
    p_actor: actorId, p_subject_type: subjectType, p_subject_id: String(subjectId),
    p_assessment: assessmentRef,
  });
  if (error) throw translate(error);
  // Idempotent per subject: a second report on the same content returns the
  // existing reference rather than multiplying irreversible action.
  return { caseReference: data };
}

export async function assignCase({ actorId, caseReference, assigneeId }) {
  const { data, error } = await supabase.rpc("assign_child_safety_case_v1", {
    p_case: caseReference, p_actor: actorId, p_assignee: assigneeId,
  });
  if (error) throw translate(error);
  return { state: data };
}

/**
 * Record that a referral was ACTUALLY made, by a human, through the
 * established process. The database refuses a future timestamp and demands a
 * real reference; this does not submit anything anywhere.
 */
export async function recordExternalReport({ actorId, caseReference, externalReference, reportedAt }) {
  const { data, error } = await supabase.rpc("record_child_safety_report_v1", {
    p_case: caseReference, p_actor: actorId,
    p_reference: externalReference, p_reported: reportedAt,
  });
  if (error) throw translate(error);
  return { externalReportStatus: "reported", reportedAt: data };
}

export async function acknowledgeReport({ actorId, caseReference, acknowledgmentReference }) {
  const { data, error } = await supabase.rpc("acknowledge_child_safety_report_v1", {
    p_case: caseReference, p_actor: actorId, p_reference: acknowledgmentReference,
  });
  if (error) throw translate(error);
  return { externalReportStatus: "acknowledged", acknowledgedAt: data };
}

/**
 * `escalated` selects the terminal state and means the case was escalated
 * INTERNALLY. It does not mean a report was filed, and the response says so
 * in words because the two are routinely conflated.
 */
export async function resolveCase({ actorId, caseReference, resolution, escalated = false }) {
  const { data, error } = await supabase.rpc("resolve_child_safety_case_v1", {
    p_case: caseReference, p_actor: actorId,
    p_resolution: resolution, p_escalated: Boolean(escalated),
  });
  if (error) throw translate(error);
  return {
    state: data,
    note: "resolving a case does not report it; external_report_status is unchanged",
  };
}

/**
 * Preserve an object as evidence. Retention is derived by the database from
 * the recorded report date (`reported_at + 1 year`), so there is no period to
 * choose here — and a case with no recorded report has no date to derive from,
 * which is why the existing function refuses one.
 */
export async function preserveEvidence({ actorId, caseReference, objectId, assessmentRef, reviewAt }) {
  const existing = await getCase(caseReference);
  if (!existing) throw Object.assign(new Error("case_not_found"), { status: 404 });
  if (existing.external_report_status === "not_reported") {
    throw Object.assign(
      new Error("preserve_requires_a_recorded_report"),
      { status: 409 },
    );
  }
  const { data, error } = await supabase.rpc("preserve_safety_media_v1", {
    p_case: caseReference, p_actor: actorId, p_object: objectId,
    p_assessment: assessmentRef,
    p_report: existing.external_report_reference,
    p_reported: existing.external_reported_at,
    p_review: reviewAt,
  });
  if (error) throw translate(error);
  return { held: true, expiresAt: data };
}
