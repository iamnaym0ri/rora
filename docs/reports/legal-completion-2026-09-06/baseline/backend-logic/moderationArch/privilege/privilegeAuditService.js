/**
 * Privilege Audit Service
 *
 * Write-only audit event writer for privilege_audit_log.
 * Every privileged action is logged here. Never update, only insert.
 * Separate from moderation_events — this tracks operator actions.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

/**
 * Record a privilege audit event. Best-effort compatibility path — never throws.
 *
 * @param {Object} params
 * @param {string} params.actorAccountId - UUID of the privileged account
 * @param {string} params.actorTier      - Tier at time of action
 * @param {string} params.actionType     - One of PRIV_AUDIT_ACTIONS
 * @param {string|null} params.targetType - Target type enum
 * @param {string|null} params.targetId  - Target identifier
 * @param {Object} params.payload        - Full snapshot of what changed
 * @param {string|null} params.ipAddress - Actor's IP
 * @param {string|null} params.sessionId - Session UUID
 * @param {boolean} params.stepUpVerified - Whether step-up auth was completed
 */
export async function recordAuditEvent({
  actorKind = null,
  actorAccountId,
  actorTier,
  actionType,
  targetType = null,
  targetId = null,
  payload = {},
  ipAddress = null,
  sessionId = null,
  stepUpVerified = false,
  // PHASE 2 (Core J) — optional correlation fields. Every one defaults to null,
  // so the ~90 existing call sites are unchanged and keep writing exactly the
  // rows they wrote before.
  correlationId = null,
  operationId = null,
  scopeRef = null,
  controlPlaneActor = null,
}) {
  try {
    await insertAuditEvent({
      actorKind,
      actorAccountId,
      actorTier,
      actionType,
      targetType,
      targetId,
      payload,
      ipAddress,
      sessionId,
      stepUpVerified,
      correlationId,
      operationId,
      scopeRef,
      controlPlaneActor,
    });
    return { ok: true };
  } catch (err) {
    logger.error({ err, context: 'recordPrivilegeEvent' }, 'Unexpected error in privilege audit');
    return { ok: false, error: err };
  }
}

export class PrivilegedAuditPersistenceError extends Error {
  constructor(message = "Privileged audit evidence could not be persisted.", options = {}) {
    super(message, options);
    this.name = "PrivilegedAuditPersistenceError";
    this.code = "privilege_audit_unavailable";
    this.status = 503;
  }
}

function normalizeActor({ actorKind, actorAccountId, actorTier }) {
  const kind = actorKind || (actorAccountId && actorTier ? "privileged_account" : null);
  if (kind === "privileged_account" && (!actorAccountId || !actorTier)) {
    throw new PrivilegedAuditPersistenceError("Authenticated audit actors require account id and tier.");
  }
  if (["unauthenticated", "system"].includes(kind)) {
    if (actorAccountId != null || actorTier != null) {
      throw new PrivilegedAuditPersistenceError(`${kind} audit actors cannot carry privileged identity fields.`);
    }
    return { actor_kind: kind, actor_account_id: null, actor_tier: null };
  }
  if (kind !== "privileged_account") {
    throw new PrivilegedAuditPersistenceError("Audit actor kind is missing or invalid.");
  }
  return { actor_kind: kind, actor_account_id: actorAccountId, actor_tier: actorTier };
}

async function insertAuditEvent({
  actorKind = null,
  actorAccountId = null,
  actorTier = null,
  actionType,
  targetType = null,
  targetId = null,
  payload = {},
  ipAddress = null,
  sessionId = null,
  stepUpVerified = false,
  correlationId = null,
  operationId = null,
  scopeRef = null,
  controlPlaneActor = null,
}) {
  const actor = normalizeActor({ actorKind, actorAccountId, actorTier });
  const { error } = await supabase.from("privilege_audit_log").insert({
    ...actor,
    action_type: actionType,
    target_type: targetType,
    target_id: targetId ? String(targetId) : null,
    payload,
    ip_address: ipAddress,
    session_id: sessionId,
    step_up_verified: stepUpVerified,
    // PHASE 2 (Core J). `target_type` keeps its live six-value CHECK and its
    // existing meaning; the control-plane scope rides in its own column rather
    // than widening a security constraint to hold a second spelling of the
    // same concept.
    correlation_id: correlationId,
    operation_id: operationId,
    scope_ref: scopeRef,
    control_plane_actor: controlPlaneActor,
  });
  if (error) throw new PrivilegedAuditPersistenceError(undefined, { cause: error });
}

/**
 * Fail-closed writer for login evidence and critical privileged control paths.
 * Callers must await this before returning a successful response.
 */
export async function recordAuditEventRequired(params) {
  try {
    await insertAuditEvent(params);
    return { ok: true };
  } catch (error) {
    if (error instanceof PrivilegedAuditPersistenceError) throw error;
    throw new PrivilegedAuditPersistenceError(undefined, { cause: error });
  }
}

/**
 * Get audit events for a specific actor.
 */
export async function getAuditByActor(actorAccountId, { limit = 50, offset = 0 } = {}) {
  const { data, error } = await supabase
    .from("privilege_audit_log")
    .select("*")
    .eq("actor_account_id", actorAccountId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Get audit events by action type.
 */
export async function getAuditByAction(actionType, { limit = 50, offset = 0 } = {}) {
  const { data, error } = await supabase
    .from("privilege_audit_log")
    .select("*")
    .eq("action_type", actionType)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Get all audit events (for Root export and full audit view).
 */
export async function getAuditEvents({
  limit = 100,
  offset = 0,
  actionType = null,
  actorTier = null,
  since = null,
} = {}) {
  let query = supabase
    .from("privilege_audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (actionType) query = query.eq("action_type", actionType);
  if (actorTier) query = query.eq("actor_tier", actorTier);
  if (since) query = query.gte("created_at", since);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Get moderation-related audit events (for Admin visibility).
 * Excludes Root-level management events that Admin shouldn't see.
 */
export async function getModerationAuditEvents({ limit = 100, offset = 0 } = {}) {
  const moderationActions = [
    "content_cleared",
    "content_soft_hidden",
    "content_quarantined",
    "content_removed",
    "content_restored",
    "decision_overridden",
    "user_restricted",
    "user_banned",
    "user_ban_lifted",
    "report_resolved",
    "report_escalated",
  ];

  const { data, error } = await supabase
    .from("privilege_audit_log")
    .select("*")
    .in("action_type", moderationActions)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Count audit events (for dashboard stats).
 */
export async function countAuditEvents({ since = null, actionType = null } = {}) {
  let query = supabase
    .from("privilege_audit_log")
    .select("*", { count: "exact", head: true });

  if (since) query = query.gte("created_at", since);
  if (actionType) query = query.eq("action_type", actionType);

  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
}
