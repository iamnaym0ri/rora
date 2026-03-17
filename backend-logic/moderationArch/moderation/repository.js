/**
 * Moderation Repository
 *
 * All reads/writes to moderation tables. Single data-access layer
 * for moderation_subject_state, content_reports, and moderation_policy_versions.
 *
 * Never called directly by routes — only by moderation services.
 */

import { supabase } from "../../shared/db.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  REPORT_STATUSES,
} from "../shared/contracts.js";

// ─── Subject State ──────────────────────────────────────────────────

/**
 * Get moderation state for a subject. Returns null if no record exists.
 */
export async function getSubjectState(subjectType, subjectId) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Batch-get moderation states for multiple subjects of the same type.
 * Returns a Map of subjectId -> state row.
 */
export async function getSubjectStatesBatch(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Map();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) throw error;

  const map = new Map();
  for (const row of data || []) {
    map.set(row.subject_id, row);
  }
  return map;
}

/**
 * Upsert a moderation subject state record.
 * Creates if not exists, updates if exists.
 */
export async function upsertSubjectState({
  subjectType,
  subjectId,
  originArchitecture,
  verseType = null,
  ownerUserId,
  ownerSubaccountId = null,
  visibilityState = VISIBILITY_STATES.VISIBLE,
  decisionState = DECISION_STATES.CLEAN,
  reasonCodes = [],
  confidenceScores = {},
  policyVersion = null,
  actionedBy = null,
}) {
  const row = {
    subject_type: subjectType,
    subject_id: String(subjectId),
    origin_architecture: originArchitecture,
    verse_type: verseType,
    owner_user_id: ownerUserId,
    owner_subaccount_id: ownerSubaccountId,
    visibility_state: visibilityState,
    decision_state: decisionState,
    reason_codes: reasonCodes,
    confidence_scores: confidenceScores,
    policy_version: policyVersion,
    actioned_by: actionedBy,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("moderation_subject_state")
    .upsert(row, { onConflict: "subject_type,subject_id" })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Update visibility and decision state for a subject.
 * Used by moderation actions (clear, soft_hide, quarantine, remove, restore).
 */
export async function updateSubjectState(subjectType, subjectId, updates) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * List subjects by decision state (for review queue).
 */
export async function listByDecisionState(
  decisionState,
  { limit = 50, offset = 0, subjectType = null, verseType = null, assignedTo = null } = {}
) {
  let query = supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("decision_state", decisionState)
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (subjectType) query = query.eq("subject_type", subjectType);
  if (verseType) query = query.eq("verse_type", verseType);
  if (assignedTo) query = query.eq("assigned_to", assignedTo);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * List subjects by visibility state (for moderation dashboard).
 */
export async function listByVisibilityState(
  visibilityState,
  { limit = 50, offset = 0 } = {}
) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("visibility_state", visibilityState)
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Count subjects by decision state (for dashboard stats).
 */
export async function countByDecisionState(decisionState) {
  const { count, error } = await supabase
    .from("moderation_subject_state")
    .select("*", { count: "exact", head: true })
    .eq("decision_state", decisionState);

  if (error) throw error;
  return count || 0;
}

/**
 * Get moderation state for the read filter — returns IDs that are NOT visible.
 * Optimized for batch filtering: returns Set of subject_ids that should be hidden.
 */
export async function getNonVisibleSubjectIds(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Set();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("subject_id, visibility_state")
    .eq("subject_type", subjectType)
    .in("subject_id", ids)
    .neq("visibility_state", VISIBILITY_STATES.VISIBLE);

  if (error) {
    console.error("[moderation-repo] getNonVisibleSubjectIds error:", error.message);
    return new Set();
  }

  return new Set((data || []).map((r) => r.subject_id));
}

/**
 * Get detailed moderation states for the read filter.
 * Returns Map of subjectId -> { visibility_state, decision_state, reason_codes }.
 */
export async function getSubjectModerationMap(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Map();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("subject_id, visibility_state, decision_state, reason_codes, owner_user_id")
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) {
    console.error("[moderation-repo] getSubjectModerationMap error:", error.message);
    return new Map();
  }

  const map = new Map();
  for (const row of data || []) {
    map.set(row.subject_id, row);
  }
  return map;
}

// ─── Content Reports ────────────────────────────────────────────────

/**
 * Create a content report.
 */
export async function createReport({
  reporterUserId,
  reporterSubaccountId = null,
  subjectType,
  subjectId,
  originArchitecture,
  verseType = null,
  reasonCode,
  details = null,
}) {
  const { data, error } = await supabase
    .from("content_reports")
    .insert({
      reporter_user_id: reporterUserId,
      reporter_subaccount_id: reporterSubaccountId,
      subject_type: subjectType,
      subject_id: String(subjectId),
      origin_architecture: originArchitecture,
      verse_type: verseType,
      reason_code: reasonCode,
      details,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Check if a user has already reported a specific subject.
 */
export async function hasUserReported(reporterUserId, subjectType, subjectId) {
  const { count, error } = await supabase
    .from("content_reports")
    .select("*", { count: "exact", head: true })
    .eq("reporter_user_id", reporterUserId)
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId));

  if (error) throw error;
  return (count || 0) > 0;
}

/**
 * Count open reports for a subject (for threshold checks).
 */
export async function countOpenReportsForSubject(subjectType, subjectId) {
  const { count, error } = await supabase
    .from("content_reports")
    .select("*", { count: "exact", head: true })
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .in("status", [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW, REPORT_STATUSES.ESCALATED]);

  if (error) throw error;
  return count || 0;
}

/**
 * List reports (for review queue).
 */
export async function listReports({
  status = null,
  limit = 50,
  offset = 0,
  subjectType = null,
} = {}) {
  let query = supabase
    .from("content_reports")
    .select("*")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq("status", status);
  if (subjectType) query = query.eq("subject_type", subjectType);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Get a single report by ID.
 */
export async function getReport(reportId) {
  const { data, error } = await supabase
    .from("content_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Update report status.
 */
export async function updateReportStatus(reportId, { status, resolvedBy = null }) {
  const updates = { status };
  if (resolvedBy) {
    updates.resolved_by = resolvedBy;
    updates.resolved_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("content_reports")
    .update(updates)
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * List reports for a specific subject.
 */
export async function listReportsForSubject(subjectType, subjectId, { limit = 50 } = {}) {
  const { data, error } = await supabase
    .from("content_reports")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

/**
 * Batch check which subjects have been reported by a specific user.
 * Returns Set of subject_ids that this user has already reported.
 */
export async function getUserReportedSubjectIds(reporterUserId, subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Set();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("content_reports")
    .select("subject_id")
    .eq("reporter_user_id", reporterUserId)
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) {
    console.error("[moderation-repo] getUserReportedSubjectIds error:", error.message);
    return new Set();
  }

  return new Set((data || []).map((r) => r.subject_id));
}

// ─── Policy Versions ────────────────────────────────────────────────

/**
 * Get the currently active policy version.
 */
export async function getActivePolicy() {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Create a new policy version (Root only).
 */
export async function createPolicyVersion({ version, policyConfig, createdBy }) {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .insert({
      version,
      policy_config: policyConfig,
      created_by: createdBy,
      is_active: false,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Activate a policy version (deactivates others automatically via unique index).
 */
export async function activatePolicyVersion(policyId) {
  // Deactivate current
  await supabase
    .from("moderation_policy_versions")
    .update({ is_active: false })
    .eq("is_active", true);

  // Activate target
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .update({ is_active: true, activated_at: new Date().toISOString() })
    .eq("id", policyId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * List all policy versions.
 */
export async function listPolicyVersions({ limit = 20 } = {}) {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

// ─── Platform Emergency State ───────────────────────────────────────

/**
 * Get current platform emergency state.
 */
export async function getEmergencyState() {
  const { data, error } = await supabase
    .from("platform_emergency_state")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Update platform emergency state.
 */
export async function updateEmergencyState({ state, activatedBy = null, message = null }) {
  const updates = {
    state,
    updated_at: new Date().toISOString(),
  };
  if (state !== "normal") {
    updates.activated_by = activatedBy;
    updates.activated_at = new Date().toISOString();
    updates.message = message;
  } else {
    updates.activated_by = null;
    updates.activated_at = null;
    updates.message = null;
  }

  const { data, error } = await supabase
    .from("platform_emergency_state")
    .update(updates)
    .eq("id", 1)
    .select()
    .single();

  if (error) throw error;
  return data;
}
