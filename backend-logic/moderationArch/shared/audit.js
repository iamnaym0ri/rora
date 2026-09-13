/**
 * Moderation Audit — Write-Only Event Logger
 *
 * Creates immutable records in `moderation_events`.
 * Used by the moderation engine, reporting service, and privilege system
 * whenever content state changes.
 *
 * NEVER updates or deletes rows. Append-only by design.
 */

import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import { supabase } from "../../shared/db.js";
import { MOD_EVENT_TYPES, ACTOR_TYPES } from "./contracts.js";
import { logger } from "../../shared/logger.js";

/**
 * Record a moderation event (immutable, append-only).
 *
 * @param {Object} params
 * @param {string} params.subjectType   - Subject type (post, comment, etc.)
 * @param {string} params.subjectId     - Subject row ID
 * @param {string} params.eventType     - One of MOD_EVENT_TYPES
 * @param {string} params.actorType     - One of ACTOR_TYPES
 * @param {string|null} params.actorId  - Actor identifier (user ID or privileged account ID)
 * @param {Object|null} params.previousState - Snapshot of state before action
 * @param {Object|null} params.newState - Snapshot of state after action
 * @param {string[]} params.reasonCodes - Array of reason codes
 * @param {string|null} params.ipAddress - IP for privileged actor actions
 * @param {string|null} params.sessionId - Session ID for privileged actor actions
 * @param {string|null} params.policyVersion - UUID of active policy version
 */
export async function recordModerationEvent({
  subjectType,
  subjectId,
  eventType,
  actorType,
  actorId = null,
  previousState = null,
  newState = null,
  reasonCodes = [],
  ipAddress = null,
  sessionId = null,
  policyVersion = null,
}) {
  const row = {
    subject_type: subjectType,
    subject_id: String(subjectId),
    event_type: eventType,
    actor_type: actorType,
    actor_id: actorId ? String(actorId) : null,
    previous_state: previousState,
    new_state: newState,
    reason_codes: reasonCodes,
    // Network prefix only; see shared/ipMinimization.js.
    ip_address: minimizeStoredAddress(ipAddress),
    session_id: sessionId,
    policy_version: policyVersion,
  };

  const { error } = await supabase
    .from("moderation_events")
    .insert(row);

  if (error) {
    // Audit writes must not crash the calling flow — log and swallow
    logger.error({ err: error, row, context: 'recordModerationEvent' }, 'Failed to record moderation event');
  }
}

/**
 * Record a system-initiated moderation event (auto-flag, auto-remove, etc.)
 */
export async function recordSystemEvent({
  subjectType,
  subjectId,
  eventType,
  previousState = null,
  newState = null,
  reasonCodes = [],
  policyVersion = null,
}) {
  return recordModerationEvent({
    subjectType,
    subjectId,
    eventType,
    actorType: ACTOR_TYPES.SYSTEM,
    actorId: null,
    previousState,
    newState,
    reasonCodes,
    policyVersion,
  });
}

/**
 * Record a user-initiated moderation event (report submission).
 */
export async function recordUserEvent({
  subjectType,
  subjectId,
  eventType,
  userId,
  reasonCodes = [],
  policyVersion = null,
}) {
  return recordModerationEvent({
    subjectType,
    subjectId,
    eventType,
    actorType: ACTOR_TYPES.USER,
    actorId: String(userId),
    reasonCodes,
    policyVersion,
  });
}

/**
 * Record a privileged-actor moderation event (mod/admin/root review action).
 */
export async function recordPrivilegedEvent({
  subjectType,
  subjectId,
  eventType,
  actor, // { id, tier } from req.privilegedActor
  previousState = null,
  newState = null,
  reasonCodes = [],
  ipAddress = null,
  sessionId = null,
  policyVersion = null,
}) {
  return recordModerationEvent({
    subjectType,
    subjectId,
    eventType,
    actorType: actor.tier, // "mod", "admin", or "root"
    actorId: actor.id,
    previousState,
    newState,
    reasonCodes,
    ipAddress,
    sessionId,
    policyVersion,
  });
}

/**
 * Fetch audit trail for a specific subject (read-only, for review UI).
 */
export async function getSubjectAuditTrail(subjectType, subjectId, { limit = 50 } = {}) {
  const { data, error } = await supabase
    .from("moderation_events")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: 'getAuditTrail' }, 'Failed to fetch audit trail');
    return [];
  }

  return data || [];
}
