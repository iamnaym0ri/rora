/**
 * Privilege Audit Service
 *
 * Write-only audit event writer for privilege_audit_log.
 * Critical paths require durable evidence; legacy callers can be best-effort.
 * Routine actions append. Reviewed privacy redaction uses separate authority.
 * Separate from moderation_events — this tracks operator actions.
 */

import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import { minimizeAuditPayload } from '../../shared/minimizeAuditPayload.js';
import { supabase } from "../../shared/db.js";
// Routine audit views use metadata only. Payload assessment/delivery is root task-bound.
const AUDIT_VIEW_FIELDS = "id,actor_kind,actor_account_id,actor_tier,action_type,target_type,target_id,created_at,step_up_verified,correlation_id,operation_id";
import { logger } from "../../shared/logger.js";
import { requirePrivilegeDatabaseResult } from "./privilegeAuthFailure.js";

/**
 * Record a privilege audit event. Best-effort compatibility path — never throws.
 *
 * @param {Object} params
 * @param {string} params.actorAccountId - UUID of the privileged account
 * @param {string} params.actorTier      - Tier at time of action
 * @param {string} params.actionType     - One of PRIV_AUDIT_ACTIONS
 * @param {string|null} params.targetType - Target type enum
 * @param {string|null} params.targetId  - Target identifier
 * @param {Object} params.payload        - Necessary action details, not an unrestricted snapshot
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
  await requirePrivilegeDatabaseResult(supabase.from("privilege_audit_log").insert({
    ...actor,
    action_type: actionType,
    target_type: targetType,
    target_id: targetId ? String(targetId) : null,
    payload: minimizeAuditPayload(payload),
    // Network prefix only; see shared/ipMinimization.js.
    ip_address: minimizeStoredAddress(ipAddress),
    session_id: sessionId,
    step_up_verified: stepUpVerified,
    // PHASE 2 (Core J). `target_type` keeps its live six-value CHECK and its
    // existing meaning; the control-plane scope rides in its own column rather
    // than widening a security constraint to hold a second spelling of the
    // same concept.
    correlation_id: correlationId,
    operation_id: operationId,
    scope_ref: scopeRef,
    control_plane_actor: minimizeAuditPayload(controlPlaneActor),
  })).catch((error) => {
    throw new PrivilegedAuditPersistenceError(undefined, { cause: error });
  });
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
export async function getAuditByActor(actorAccountId, {
  limit = 50, offset = 0, actionType = null, targetType = null, targetId = null,
  correlationId = null, since = null, until = null,
} = {}) {
  let query = supabase
    .from("privilege_audit_log")
    .select(AUDIT_VIEW_FIELDS, { count: "exact" })
    .eq("actor_account_id", actorAccountId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (actionType) query = query.eq("action_type", actionType);
  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", targetId);
  if (correlationId) query = query.eq("correlation_id", correlationId);
  if (since) query = query.gte("created_at", since);
  if (until) query = query.lte("created_at", until);

  const { data, error, count } = await query;
  if (error) throw error;
  return { events: data || [], total: typeof count === "number" ? count : null };
}

/**
 * Get audit events by action type.
 *
 * R3 — this was written, indexed and never called from anywhere; the route
 * filtered in the browser instead. `getAuditEvents({ actionType })` is now the
 * one path and reaches the same index, so this remains only for callers that
 * want the narrow form.
 */
export async function getAuditByAction(actionType, { limit = 50, offset = 0 } = {}) {
  const { data, error } = await supabase
    .from("privilege_audit_log")
    .select(AUDIT_VIEW_FIELDS)
    .eq("action_type", actionType)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Get all audit events (for Root export and full audit view).
 */
/**
 * R3 / F-16 — THE AUDIT LOG, ACTUALLY QUERYABLE.
 *
 * This function already accepted `actionType` and `actorTier` and the route
 * never passed them, so the portal reimplemented both in the browser over the
 * hundred rows it happened to have. `getAuditByAction` existed and was called
 * from nowhere. Meanwhile PostgreSQL carries four dedicated indexes on this
 * table — `(action_type, created_at DESC)`, `(actor_account_id, created_at
 * DESC)`, `(target_type, target_id) WHERE target_id IS NOT NULL` and
 * `(correlation_id) WHERE correlation_id IS NOT NULL` — and nothing reached
 * any of them.
 *
 * Every filter below matches one of those indexes. The ordering carries `id`
 * as a tie-breaker so two events written in the same millisecond cannot swap
 * pages, and the count is the size of the MATCHING set rather than the page.
 *
 * @returns {{ events: object[], total: number|null }}
 */
export async function getAuditEvents({
  limit = 100,
  offset = 0,
  actionType = null,
  actorTier = null,
  actorAccountId = null,
  targetType = null,
  targetId = null,
  correlationId = null,
  since = null,
  until = null,
} = {}) {
  let query = supabase
    .from("privilege_audit_log")
    .select(AUDIT_VIEW_FIELDS, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (actionType) query = query.eq("action_type", actionType);
  if (actorTier) query = query.eq("actor_tier", actorTier);
  if (actorAccountId) query = query.eq("actor_account_id", actorAccountId);
  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", targetId);
  if (correlationId) query = query.eq("correlation_id", correlationId);
  if (since) query = query.gte("created_at", since);
  if (until) query = query.lte("created_at", until);

  const { data, error, count } = await query;
  if (error) throw error;
  return { events: data || [], total: typeof count === "number" ? count : null };
}

/**
 * Get moderation-related audit events (for Admin visibility).
 * Excludes Root-level management events that Admin shouldn't see.
 */
/**
 * The action slice an admin may read. Exported so the route can offer exactly
 * these as filter options: a facet list that named actions this scope cannot
 * return would advertise records the tier may not read.
 */
export const MODERATION_AUDIT_ACTIONS = Object.freeze([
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
]);

export async function getModerationAuditEvents({
  limit = 100, offset = 0, actionType = null, targetType = null, targetId = null,
  correlationId = null, since = null, until = null,
} = {}) {
  const moderationActions = MODERATION_AUDIT_ACTIONS;

  // An admin may narrow within the moderation slice, but never widen out of
  // it: an `actionType` outside the slice yields nothing rather than reaching
  // an action this tier may not read.
  const scoped = actionType && moderationActions.includes(actionType) ? [actionType] : moderationActions;

  let query = supabase
    .from("privilege_audit_log")
    .select(AUDIT_VIEW_FIELDS, { count: "exact" })
    .in("action_type", actionType && !moderationActions.includes(actionType) ? ["__none__"] : scoped)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", targetId);
  if (correlationId) query = query.eq("correlation_id", correlationId);
  if (since) query = query.gte("created_at", since);
  if (until) query = query.lte("created_at", until);

  const { data, error, count } = await query;

  if (error) throw error;
  return { events: data || [], total: typeof count === "number" ? count : null };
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
