/**
 * Privilege Safety Guard — shared preflight for dangerous mutations.
 *
 * The policy gate (privilegePolicyGate.js) answers "does this actor's tier
 * allow this action?". That is necessary but not sufficient for many
 * privileged mutations: we also need to enforce:
 *
 *   - target-tier asymmetry (admin cannot act on admin/root targets even
 *     though the action is "admin allowed")
 *   - self-target prevention (cannot suspend / revoke / reset yourself)
 *   - self-session-revoke prevention (cannot DoS your own in-flight session)
 *   - structured denial reasons for audit
 *
 * Those rules lived scattered through privilegeManagementService and
 * privilegeRouter. This module centralizes them so every new high-blast
 * mutation can opt in with a single call, and so a future Codex rollout
 * can apply them consistently without hand-re-implementing the logic in
 * each route.
 *
 * This module does NOT replace privilegePolicyGate.assertCan — call that
 * FIRST for the tier check, then this module for mutation-specific guards.
 *
 * It also owns the *central mechanism* for privileged-session invalidation
 * when privilege-relevant state changes on a target account. The mechanism
 * is exposed as `invalidatePrivilegedSessionsFor`; naturally-touched sites
 * (session revoke, IP allowlist edit, credential reset, suspend, revoke,
 * demote) all call through this seam so future rollout — TOTP reset,
 * password reset, role downgrade events not yet in the portal — has one
 * canonical hook to bind into.
 */

import { logger } from "../../shared/logger.js";
import * as authService from "./privilegeAuthService.js";
import * as auditService from "./privilegeAuditService.js";
import { PRIVILEGE_TIERS, isTierAtLeast } from "../shared/contracts.js";

// ─── Structured denial ──────────────────────────────────────────────

export class PrivilegeSafetyError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "PrivilegeSafetyError";
    this.code = code;
    this.status = 403;
    this.details = details;
  }
}

function deny(code, message, details = {}) {
  return new PrivilegeSafetyError(code, message, details);
}

function idsEqual(left, right) {
  return left != null && right != null && String(left) === String(right);
}

// ─── Target-tier asymmetry ──────────────────────────────────────────
//
// An actor may be allowed to perform action X by tier (e.g., admin can
// run "revoke_sessions"), but should only be allowed to perform it on
// targets at or below their authority boundary. Root can target any tier;
// admin can only target mod; mod cannot target admin/root.
//
// This is the central contract. Individual call sites in the past duplicated
// the `if (actor.tier === ADMIN && target.tier !== MOD) deny` check; this
// function owns it.

export function assertTargetTierAsymmetry({ actor, target, action }) {
  if (!actor?.tier) throw deny("actor_tier_missing", "Actor tier missing", { action });
  if (!target?.tier) throw deny("target_tier_missing", "Target tier missing", { action });

  // Root can act on any tier.
  if (actor.tier === PRIVILEGE_TIERS.ROOT) return;

  // Admin cannot target admin or root.
  if (actor.tier === PRIVILEGE_TIERS.ADMIN) {
    if (target.tier === PRIVILEGE_TIERS.ROOT || target.tier === PRIVILEGE_TIERS.ADMIN) {
      throw deny("target_tier_too_high", "Target tier exceeds actor authority", {
        action,
        actorTier: actor.tier,
        targetTier: target.tier,
      });
    }
    return;
  }

  // Mod cannot target anyone above themselves (or themselves at equal tier
  // for these high-blast actions — covered separately).
  if (actor.tier === PRIVILEGE_TIERS.MOD) {
    if (!isTierAtLeast(actor.tier, target.tier)) {
      throw deny("target_tier_too_high", "Target tier exceeds actor authority", {
        action,
        actorTier: actor.tier,
        targetTier: target.tier,
      });
    }
  }
}

// ─── Self-target prevention ─────────────────────────────────────────
//
// For actions that would disable the acting account itself (suspend,
// revoke, demote, reset credentials), reject the self-case up front with
// a specific code so the audit trail distinguishes "tried to self-DoS"
// from "target unauthorized". The existing code enforces this in-line for
// suspend/revoke; we centralize and extend.

export function assertNoSelfTarget({ actor, targetAccountId, action }) {
  if (!actor?.id) throw deny("actor_missing", "Actor missing", { action });
  if (targetAccountId == null) throw deny("target_missing", "Target missing", { action });
  if (idsEqual(actor.id, targetAccountId)) {
    throw deny("self_target_forbidden", "Action cannot target the acting account", {
      action,
      actorId: actor.id,
    });
  }
}

// ─── Self-session-revoke prevention ─────────────────────────────────
//
// An operator revoking their own in-flight session would log themselves
// out mid-request. Low-blast, but surprising, and the audit event should
// explicitly distinguish this case from a generic revoke failure.

export function assertNoSelfSessionRevoke({ actor, currentSessionId, targetSessionId }) {
  if (!currentSessionId || !targetSessionId) return;
  if (idsEqual(currentSessionId, targetSessionId)) {
    throw deny("self_session_revoke_forbidden", "Cannot revoke the in-flight session", {
      actorId: actor?.id || null,
      sessionId: currentSessionId,
    });
  }
}

// ─── Execution-intent eligibility whitelist ─────────────────────────
//
// A small set of actions are declared action-bound — the route MUST consume
// an execution intent before doing the mutation. This is additive to the
// existing step-up requirement.
//
// Codex should extend this list as the rollout pattern is fanned out.
// Keep the list explicit; do NOT infer from STEP_UP_REQUIRED.

export const EXECUTION_INTENT_REQUIRED = new Set([
  // Platform-wide runtime mode switches and policy controls.
  "configure_signup_mode",
  "configure_waitlist_url",
  "configure_backer_claim_mode",
  "configure_email_sender_mode",
  "create_policy_version",
  // Intelligence Core. Each of these changes what Rora pays or what its users
  // receive: arming a route switches provider mid-flight, a pricing revision
  // rewrites what every subsequent call is worth, and a revaluation restates
  // historical spend. `halt_intelligence_routing` is deliberately ABSENT — the
  // safe direction stays cheap.
  "manage_intelligence_routing",
  "manage_intelligence_pricing",
  "revalue_intelligence_calls",
  "activate_policy",
  "platform_kill_switch",
  "mass_session_revoke",
  "erase_user",
  // PS-DEL-API-008: opening the review, record decisions and the attestation.
  "review_account_deletion", "verify_account_deletion",
  // PS-AGE-API-031: the store's revoked-approval list holds every matched account.
  "apply_store_age_revocations",
  // Round 2.2.6 S-04: a Cloudflare CSAM notice withholds an object and suspends its owner.
  "record_cloudflare_csam_notice",
  // Bulk fulfillment with external email side-effects.
  "execute_username_confirmation_blast",
  "execute_username_reopen_blast",
  // Credential generation with badge/grant side-effects.
  "generate_backer_code_batch",
  // Privileged-account security mutations.
  "promote_admin",
  "revoke_admin",
  "reset_privileged_credentials",
  "revoke_sessions",
  "set_ip_allowlist",
  // PHASE 5 — the two decisions that let software act on Rora without a person,
  // and the one that suspends the platform's relationship with a community.
  // Their control-plane risk levels already demand an intent; listing them here
  // is what closes the loop, so the Phase 1 issuance path will actually mint one
  // rather than the engine demanding a token nothing can produce.
  "arm_automation",
  "quarantine_verse_platform",
  "restrict_verse_platform",
  // CLOSURE PHASE — `platform.runs.reconcile` is `sensitive_mutation`, so the
  // engine demands an intent for it. Phase 2 and Phase 4 both surfaced that as
  // a NOTE rather than a failure, which meant the engine would ask for a token
  // Phase 1's issuance path had no reason to mint. Listing it closes the loop.
  "reconcile_ops_run",
]);

// Phase 1 risk classification. These mutations require action-bound approval
// and a durable ops-run row before effect. Low-risk reads and ordinary queue
// work retain best-effort audit semantics.
export const CRITICAL_PRIVILEGED_ACTIONS = EXECUTION_INTENT_REQUIRED;

export function privilegedActionRisk(action) {
  return CRITICAL_PRIVILEGED_ACTIONS.has(action) ? "critical" : "standard";
}

export function requiresExecutionIntent(action) {
  return EXECUTION_INTENT_REQUIRED.has(action);
}

// ─── Privileged-session invalidation hook ───────────────────────────
//
// The single seam through which any privilege-relevant state change on a
// target account invalidates that account's active portal sessions. The
// current batch wires the naturally-touched call sites (session revoke,
// IP allowlist edit); Codex can extend coverage by routing role-downgrade,
// TOTP reset, and password reset events through this same call so the
// invalidation contract stays authoritative in one place.
//
// `reason` is required and shows up in the audit log so post-hoc incident
// review can correlate the invalidation with its cause.

export async function invalidatePrivilegedSessionsFor({
  targetAccountId,
  reason,
  actor,
  session,
  ipAddress = null,
  exceptSessionId = null,
}) {
  if (!targetAccountId) throw deny("target_missing", "Target missing", { reason });
  if (!reason || typeof reason !== "string") {
    throw deny("reason_required", "Invalidation requires a reason", { targetAccountId });
  }

  try {
    if (exceptSessionId) {
      // Targeted "all but this one" is currently exposed only as
      // invalidateAllSessionsExcept on authService at the global level;
      // for an account-scoped variant we iterate: list, then invalidate
      // everything except the passthrough id. Kept simple — callers who
      // don't need the exception use the mass path below.
      const activeSessions = await authService.listActiveSessions({ accountId: targetAccountId });
      for (const s of activeSessions) {
        if (String(s.id) === String(exceptSessionId)) continue;
        await authService.invalidateSession(s.id);
      }
    } else {
      await authService.invalidateAllSessions(targetAccountId);
    }

    auditService.recordAuditEvent({
      actorAccountId: actor?.id || null,
      actorTier: actor?.tier || null,
      actionType: "privileged_sessions_invalidated",
      targetType: "privileged_account",
      targetId: String(targetAccountId),
      payload: { reason, exceptSessionId: exceptSessionId || null },
      ipAddress,
      sessionId: session?.id || null,
    }).catch((err) => logger.error({ err, context: "privilegeSafety" }, "Audit event write failed"));
  } catch (err) {
    logger.error(
      { err, targetAccountId, reason, context: "privilegeSafety" },
      "invalidatePrivilegedSessionsFor failed",
    );
    throw err;
  }
}
