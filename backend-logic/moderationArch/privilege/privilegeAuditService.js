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
 * Record a privilege audit event. Fire-and-forget safe — never throws.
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
  actorAccountId,
  actorTier,
  actionType,
  targetType = null,
  targetId = null,
  payload = {},
  ipAddress = null,
  sessionId = null,
  stepUpVerified = false,
}) {
  try {
    const { error } = await supabase.from("privilege_audit_log").insert({
      actor_account_id: actorAccountId,
      actor_tier: actorTier,
      action_type: actionType,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      payload,
      ip_address: ipAddress,
      session_id: sessionId,
      step_up_verified: stepUpVerified,
    });

    if (error) {
      logger.error({ err: error, context: 'recordPrivilegeEvent' }, 'Failed to record privilege audit event');
    }
  } catch (err) {
    logger.error({ err, context: 'recordPrivilegeEvent' }, 'Unexpected error in privilege audit');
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
