/**
 * Privilege Policy Gate
 *
 * Action-level tier enforcement. Every privileged route and service
 * function calls assertCan(actor, action) before executing.
 *
 * This is a backend check — the UI is not a security boundary.
 * Every rejection is logged to privilege_audit_log.
 */

import * as auditService from "./privilegeAuditService.js";
import { logger } from "../../shared/logger.js";
import {
  isTierAtLeast,
  PRIVILEGE_TIERS,
  PRIV_AUDIT_ACTIONS,
} from "../shared/contracts.js";

// ─── Action → Minimum Tier Mapping ─────────────────────────────────

const ACTION_TIERS = {
  // Content moderation actions
  review_queue: "mod",
  clear_content: "mod",
  soft_hide_content: "mod",
  quarantine_content: "mod",
  remove_content: "mod",
  restore_content_own: "mod",
  restore_content_any: "admin",
  override_decision: "admin",

  // Report handling
  handle_reports: "mod",
  escalate_report: "mod",
  resolve_report: "mod",

  // User management
  temp_restrict_user_short: "mod",
  temp_restrict_user_long: "mod",
  ban_user: "mod",
  suspend_user: "mod",
  lift_own_ban: "mod",
  lift_any_ban: "admin",
  erase_user: "root",

  // User detail
  view_user_history: "mod",

  // User case notes (operator-only continuity notes)
  view_user_case_notes: "mod",
  add_user_case_note: "mod",
  pin_user_case_note: "mod",
  delete_user_case_note: "admin",

  // Queue management
  assign_queue_items: "admin",
  batch_action: "mod",

  // Appeals — mods can action appeals on their own decisions; admins can action any
  review_appeals: "mod",
  action_appeal_own: "mod",
  action_appeal: "admin",

  // Bug reports
  review_bug_reports: "admin",
  escalate_bug_to_root: "admin",
  comment_on_bug: "admin",
  mark_bug_resolved: "admin",

  // Feedback
  review_feedback: "admin",
  respond_to_feedback: "admin",
  close_feedback: "admin",

  // Transparency
  generate_transparency_report: "admin",

  // Mod performance
  view_mod_performance: "admin",

  // Reverse decisions
  reverse_mod_decision: "admin",
  reverse_admin_decision: "root",

  // Account management
  promote_mod: "admin",
  revoke_mod: "admin",
  promote_admin: "root",
  revoke_admin: "root",
  manage_mods: "admin",
  manage_admins: "root",
  reset_privileged_credentials: "admin",

  // Audit access
  view_own_audit: "mod",
  view_mod_audit: "admin",
  view_full_audit: "root",
  view_admin_root_audit: "root",

  // Policy management
  adjust_policy_thresholds: "admin",
  create_policy_version: "root",
  activate_policy: "root",

  // Platform controls
  platform_kill_switch: "root",
  configure_portal_path: "root",
  configure_signup_mode: "root",
  configure_waitlist_url: "root",
  configure_backer_claim_mode: "root",
  configure_email_sender_mode: "root",
  send_test_email: "root",
  set_ip_allowlist: "admin",
  mass_session_revoke: "root",
  force_account_suspend: "admin",
  revoke_sessions: "admin",
  export_audit: "root",
  backfill_moderation: "root",

  // Root-only fulfillment blasts / generation
  execute_username_confirmation_blast: "root",
  execute_username_reopen_blast: "root",
  generate_backer_code_batch: "root",

  // Admin + root fulfillment / support ops
  execute_username_import: "admin",
  execute_username_processing: "admin",
  view_username_reservations: "admin",
  reissue_username_claim_code: "admin",
  execute_username_release_sweep: "admin",
  view_backer_fulfillment: "admin",
  revoke_backer_code: "admin",
  cleanup_backer_code_reservations: "admin",
  grant_backer_badge_manual: "admin",
  view_platform_health: "admin",

  // Curated ops commands
  run_ops_reap_embed_jobs: "admin",
  run_ops_cleanup_auth_onboarding: "admin",

  // PHASE 10B-A3 Task 5 — Rora support catalog admin surface.
  // view_*: every admin can read the catalog and current overlays.
  // patch_*: every admin can flip a single service's platform policy.
  view_support_services: "admin",
  patch_support_service_policy: "admin",

  // View endpoints
  view_moderation_stats: "mod",
  view_user_mod_record: "admin",
  view_platform_config: "root",
};

// ─── Actions requiring step-up re-authentication (Root only) ────────

const STEP_UP_REQUIRED = new Set([
  "platform_kill_switch",
  "activate_policy",
  "create_policy_version",
  "promote_admin",
  "revoke_admin",
  "configure_portal_path",
  "set_ip_allowlist",
  "mass_session_revoke",
  "export_audit",
  "erase_user",
  // Platform-wide runtime mode switches — global blast radius.
  "configure_signup_mode",
  "configure_waitlist_url",
  "configure_backer_claim_mode",
  "configure_email_sender_mode",
  // Bulk external-impact execution paths — emails / generated codes.
  "execute_username_confirmation_blast",
  "execute_username_reopen_blast",
  "generate_backer_code_batch",
  "reset_privileged_credentials",
]);

/**
 * Assert that the actor has permission for the given action.
 * Throws with 403 if not permitted. Logs all rejections.
 *
 * @param {Object} actor - { id, username, tier } from req.privilegedActor
 * @param {string} action - Action key from ACTION_TIERS
 * @param {Object} opts - { ipAddress, sessionId, targetTier }
 * @throws {Error} with status 403 if not permitted
 */
export function assertCan(actor, action, opts = {}) {
  const requiredTier = ACTION_TIERS[action];

  if (!requiredTier) {
    // Unknown action — deny by default
    logRejection(actor, action, "unknown_action", opts);
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }

  if (!isTierAtLeast(actor.tier, requiredTier)) {
    logRejection(actor, action, "insufficient_tier", opts);
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }

  // Additional cross-tier checks
  if (action === "force_account_suspend" && opts.targetTier) {
    // Admin can only suspend Mods
    if (actor.tier === PRIVILEGE_TIERS.ADMIN && opts.targetTier !== PRIVILEGE_TIERS.MOD) {
      logRejection(actor, action, "admin_cannot_suspend_non_mod", opts);
      throw Object.assign(new Error("Forbidden"), { status: 403 });
    }
  }

  if (action === "revoke_sessions" && opts.targetTier) {
    // Admin can only revoke Mod sessions
    if (actor.tier === PRIVILEGE_TIERS.ADMIN && opts.targetTier !== PRIVILEGE_TIERS.MOD) {
      logRejection(actor, action, "admin_cannot_revoke_non_mod_sessions", opts);
      throw Object.assign(new Error("Forbidden"), { status: 403 });
    }
  }
}

/**
 * Check if an action requires step-up authentication.
 */
export function requiresStepUp(action) {
  return STEP_UP_REQUIRED.has(action);
}

/**
 * Check permission without throwing (for UI hints, though UI is not the security boundary).
 */
export function canDo(actor, action) {
  const requiredTier = ACTION_TIERS[action];
  if (!requiredTier) return false;
  return isTierAtLeast(actor.tier, requiredTier);
}

/**
 * Get all actions available to a specific tier (for portal UI rendering).
 */
export function getAvailableActions(tier) {
  const actions = [];
  for (const [action, requiredTier] of Object.entries(ACTION_TIERS)) {
    if (isTierAtLeast(tier, requiredTier)) {
      actions.push(action);
    }
  }
  return actions;
}

// ─── Internal ───────────────────────────────────────────────────────

function logRejection(actor, action, reason, opts) {
  auditService.recordAuditEvent({
    actorAccountId: actor.id,
    actorTier: actor.tier,
    actionType: `permission_denied`,
    payload: { action, reason, ...opts },
    ipAddress: opts.ipAddress || null,
    sessionId: opts.sessionId || null,
  }).catch((err) => logger.error({ err, context: 'privilegePolicyGate' }, 'Audit event write failed'));
}
