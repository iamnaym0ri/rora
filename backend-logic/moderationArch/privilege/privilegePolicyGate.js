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

  // The enforced classification (metadata.contentClassification), the access
  // decision every read path and the byte fence honour. Raising it is the safe
  // direction and sits with the other content actions at mod; lowering it (a
  // restore after review) can expose material to minors, so it is admin. The
  // database writer applies the same floor (set_post_content_classification_v1).
  classify_content: "mod",
  declassify_content: "admin",

  // Viewing the media of a subject under OPEN review that the public gateway
  // refuses (held, quarantined, removed, private audience). The tier is only
  // the first gate: subjectMediaReviewService also requires an open queue item
  // (not assigned to somebody else), an open report, or an open appeal the
  // actor may action, and never serves child-safety material at any tier.
  review_subject_media: "mod",

  // Report handling
  handle_reports: "mod",
  escalate_report: "mod",
  resolve_report: "mod",

  // ── Child safety ───────────────────────────────────────────────────────
  // A mod can SEE that a case exists and triage the moderation queue, but the
  // case itself is admin-and-above: the database functions refuse any actor
  // that is not an active root/admin, so a mod-tier write would 403 at the
  // database anyway. Granting view to mod and nothing else keeps the panel
  // honest instead of showing buttons that cannot work.
  view_child_safety_cases: "mod",
  open_child_safety_case: "admin",
  assign_child_safety_case: "admin",
  resolve_child_safety_case: "admin",
  preserve_child_safety_evidence: "admin",
  // Recording a referral and its acknowledgment is the act with legal weight.
  record_child_safety_report: "root",
  acknowledge_child_safety_report: "root",

  // User management
  temp_restrict_user_short: "mod",
  temp_restrict_user_long: "mod",
  ban_user: "mod",
  suspend_user: "mod",
  lift_own_ban: "mod",
  lift_any_ban: "admin",
  erase_user: "root",
  // Legacy root review tooling remains restricted. Automatic erasure is
  // followed by verification, available to admin and root.
  review_account_deletion: "root",
  verify_account_deletion: "admin",
  // PS-AGE-API-031: apply the store's revoked-approval list (holds accounts).
  apply_store_age_revocations: "root",
  // Round 2.2.6 S-04: a Cloudflare CSAM Scanning Tool notice (withholds an object, seals, suspends, reports).
  record_cloudflare_csam_notice: "root",
  // PS-SAFE-API-012: TAKE IT DOWN notices (requester contact is personal data).
  view_takedown_requests: "admin",
  decide_takedown_request: "admin",
  // PS-SAFE-API-011: held text (hold tier). The queue shows the held text,
  // DM text included, so it is admin; a release performs the write as the sender.
  view_held_texts: "admin",
  decide_held_text: "admin",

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
  // Aggregate audience figures: signups, activity, retention and the age
  // distribution. Admin and above, and READ ONLY — there is no matching
  // mutation, because nothing on that surface changes anything.
  //
  // Deliberately NOT mod: a moderator's job is the queue in front of them, and
  // platform-wide growth and demographic figures are not part of deciding
  // whether a post stays up.
  view_platform_audience: "admin",
  // Growth: how many accounts exist, how many were created each day, how many
  // are in use. Counts only, computed on read, no birthday involved. Admin and
  // above, read-only, for the same reason as the audience figures above.
  view_platform_growth: "admin",
  lookup_user_contact: "admin",

  // Curated ops commands
  run_ops_reap_embed_jobs: "admin",
  run_ops_cleanup_auth_onboarding: "admin",

  // PHASE 2 — Control-Plane Core.
  // Reading the control-plane registry: which systems exist, what they depend
  // on, which capabilities and operations are declared, and this actor's own
  // authority decision for each. Admin because it is a description of the
  // platform's operational shape, not of anybody's data.
  //
  // Note that this action gates the REGISTRY READ only. Executing a registered
  // operation is gated by that operation's own action key — the control plane
  // dispatches, it does not grant.
  view_control_plane: "admin",

  // PHASE 6 — Intelligence Core economics and provider operations.
  //
  // The tiering follows the same rule stated above for automation: THE SAFE
  // DIRECTION IS CHEAP AND THE DANGEROUS DIRECTION IS EXPENSIVE. Halting a
  // route back to the known-good bootstrap is `mod`, because during an incident
  // the cheap direction must be the safe one. Arming a route is `root`, because
  // arming decides which vendor Rora pays and what its users receive.
  //
  // Reads are admin (root inherits): spend and provider health are operational
  // facts an admin needs. They are aggregate-only and never expose user_id.
  view_intelligence_economics: "admin",
  manage_intelligence_providers: "root",
  manage_intelligence_routing: "root",
  manage_intelligence_model_policy: "root",
  manage_intelligence_pricing: "root",
  revalue_intelligence_calls: "root",
  halt_intelligence_routing: "mod",

  // PHASE 4 — bounded platform operations and the Verse support drawbridge.
  //
  // Every one of these is ALSO gated by a control-plane capability; the two run
  // in series exactly as Phase 2 established. They are listed here because the
  // capability registry's anti-drift contract requires every capability action
  // to exist in this gate, and because a route that forgets the capability
  // still hits a deny-by-default tier check.
  view_verse_envelope: "mod",          // the platform side of a Verse. Never its internals.
  view_platform_jobs: "admin",
  run_ops_retry_embed_jobs: "admin",
  run_ops_scheduler_pause: "admin",
  reconcile_ops_run: "admin",
  request_verse_support: "admin",      // asking is not authority; only the owner grants.
  view_verse_support: "admin",
  // The action a delegate's operations declare. Its TIER is irrelevant — the
  // capability that uses it has `minTier: null` and is satisfied only by an
  // owner grant. It sits at `mod` so that the tier gate never becomes the
  // reason a delegated read is refused: the refusal must come from the grant.
  support_verse_under_grant: "mod",
  // Phase 3 — changes recommendation metadata only. It never issues an
  // execution intent and never dispatches the recommended operation.
  review_observer_recommendations: "admin",

  // PHASE 10B-A3 Task 5 — Rora support catalog admin surface.
  // view_*: every admin can read the catalog and current overlays.
  // patch_*: every admin can flip a single service's platform policy.
  view_support_services: "admin",
  patch_support_service_policy: "admin",

  // PHASE 5 — incidents, automation policy, and Verse platform containment.
  //
  // The tiering follows one rule that is worth stating because it is easy to
  // get backwards: THE SAFE DIRECTION IS CHEAP AND THE DANGEROUS DIRECTION IS
  // EXPENSIVE. Stopping automation is `mod`, because an emergency stop nobody
  // can reach is not an emergency stop. Arming it is `root`, because arming is
  // the decision that lets software act without a person.
  view_platform_incidents: "mod",
  manage_platform_incident: "mod",     // declare, annotate, transition
  close_platform_incident: "admin",    // closing is the record's final word
  view_automation_policies: "admin",
  author_automation_policy: "admin",   // writing one. It is born disabled.
  arm_automation: "root",              // enabling a policy, or resuming globally
  halt_automation: "mod",              // disabling a policy, or the global pause
  // §53 — whole-Verse quarantine deserves stronger authority than ordinary
  // moderation, and it gets it. Restricting and releasing sit at admin because
  // both are narrow and reversible; quarantine is Root's.
  restrict_verse_platform: "admin",
  release_verse_platform: "admin",
  quarantine_verse_platform: "root",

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
  "review_account_deletion",
  "verify_account_deletion",
  "apply_store_age_revocations",
  "record_cloudflare_csam_notice",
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
  // PHASE 5 — arming automation is the decision that lets software act on Rora
  // without a person, and quarantining a Verse suspends the platform's
  // relationship with somebody else's community. Both are Root, deliberate, and
  // re-authenticated.
  "arm_automation",
  "quarantine_verse_platform",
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
