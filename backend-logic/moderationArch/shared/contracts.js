/**
 * Moderation + Privilege System — Shared Contracts
 *
 * Single source of truth for all enums, constants, and type shapes
 * used across the moderation engine, privilege system, and integration hooks.
 *
 * Imported by: moderationArch/*, roraArch/*, verseArch/*
 */

// ─── Subject Types ──────────────────────────────────────────────────
// Maps 1:1 to source tables

export const SUBJECT_TYPES = {
  POST: "post",
  COMMENT: "comment",
  MAIN_DM_MESSAGE: "main_dm_message",
  VERSE_DM_MESSAGE: "verse_dm_message",
  VERSE_CHAT_MESSAGE: "verse_chat_message",
  USER_PROFILE: "user_profile",
  VERSE_PROFILE: "verse_profile",
};

export const ALL_SUBJECT_TYPES = Object.values(SUBJECT_TYPES);

// ─── Visibility States ──────────────────────────────────────────────

export const VISIBILITY_STATES = {
  VISIBLE: "visible",
  SOFT_HIDDEN: "soft_hidden",
  QUARANTINED: "quarantined",
  REMOVED: "removed",
};

// ─── Decision States ────────────────────────────────────────────────

export const DECISION_STATES = {
  CLEAN: "clean",
  FLAGGED: "flagged",
  PENDING_REVIEW: "pending_review",
  ACTIONED: "actioned",
};

// ─── Reason Codes ───────────────────────────────────────────────────
// Used consistently across reports and moderation events

export const REASON_CODES = {
  ILLEGAL_CONTENT: "illegal_content",
  CSAM: "csam",
  CREDIBLE_THREAT: "credible_threat",
  DOXXING: "doxxing",
  TARGETED_HARASSMENT: "targeted_harassment",
  SPAM: "spam",
  COORDINATED_ABUSE: "coordinated_abuse",
  SELF_HARM: "self_harm",
  MISINFORMATION: "misinformation",
  ADULT_POLICY_VIOLATION: "adult_policy_violation",
  IMPERSONATION: "impersonation",
  COPYRIGHT: "copyright",
  OTHER: "other",
};

export const ALL_REASON_CODES = Object.values(REASON_CODES);

// Hard-policy reason codes that trigger immediate action (synchronous)
export const HARD_POLICY_REASONS = new Set([
  REASON_CODES.CSAM,
  REASON_CODES.CREDIBLE_THREAT,
  REASON_CODES.ILLEGAL_CONTENT,
]);

// ─── Report Statuses ────────────────────────────────────────────────

export const REPORT_STATUSES = {
  OPEN: "open",
  UNDER_REVIEW: "under_review",
  RESOLVED_ACTION: "resolved_action",
  RESOLVED_NO_ACTION: "resolved_no_action",
  ESCALATED: "escalated",
};

// ─── Moderation Event Types ─────────────────────────────────────────

export const MOD_EVENT_TYPES = {
  AUTO_FLAGGED: "auto_flagged",
  AUTO_REMOVED: "auto_removed",
  AUTO_QUARANTINED: "auto_quarantined",
  REPORTED: "reported",
  REVIEWED: "reviewed",
  CLEARED: "cleared",
  SOFT_HIDDEN: "soft_hidden",
  QUARANTINED: "quarantined",
  REMOVED: "removed",
  ESCALATED: "escalated",
  APPEALED: "appealed",
  RESTORED: "restored",
  ACCOUNT_RESTRICTED: "account_restricted",
  ACCOUNT_BANNED: "account_banned",
};

// ─── Actor Types ────────────────────────────────────────────────────

export const ACTOR_TYPES = {
  SYSTEM: "system",
  USER: "user",
  MOD: "mod",
  ADMIN: "admin",
  ROOT: "root",
};

// ─── Origin Architecture ────────────────────────────────────────────

export const ORIGIN_ARCH = {
  MAIN: "main",
  VERSE: "verse",
};

// ─── Privilege Tiers ────────────────────────────────────────────────

export const PRIVILEGE_TIERS = {
  ROOT: "root",
  ADMIN: "admin",
  MOD: "mod",
};

export const TIER_HIERARCHY = { root: 3, admin: 2, mod: 1 };

export function isTierAtLeast(actorTier, requiredTier) {
  return (TIER_HIERARCHY[actorTier] || 0) >= (TIER_HIERARCHY[requiredTier] || 0);
}

// ─── Privilege Account Statuses ─────────────────────────────────────

export const PRIV_ACCOUNT_STATUSES = {
  ACTIVE: "active",
  SUSPENDED: "suspended",
  REVOKED: "revoked",
};

// ─── Privilege Audit Action Types ───────────────────────────────────

export const PRIV_AUDIT_ACTIONS = {
  LOGIN: "login",
  LOGOUT: "logout",
  SESSION_REVOKED: "session_revoked",
  ACCOUNT_CREATED: "account_created",
  ACCOUNT_PROMOTED: "account_promoted",
  ACCOUNT_DEMOTED: "account_demoted",
  ACCOUNT_SUSPENDED: "account_suspended",
  ACCOUNT_REVOKED: "account_revoked",
  CONTENT_CLEARED: "content_cleared",
  CONTENT_SOFT_HIDDEN: "content_soft_hidden",
  CONTENT_QUARANTINED: "content_quarantined",
  CONTENT_REMOVED: "content_removed",
  CONTENT_RESTORED: "content_restored",
  DECISION_OVERRIDDEN: "decision_overridden",
  USER_RESTRICTED: "user_restricted",
  USER_BANNED: "user_banned",
  USER_BAN_LIFTED: "user_ban_lifted",
  REPORT_RESOLVED: "report_resolved",
  REPORT_ESCALATED: "report_escalated",
  POLICY_VERSION_CREATED: "policy_version_created",
  POLICY_ACTIVATED: "policy_activated",
  POLICY_THRESHOLD_ADJUSTED: "policy_threshold_adjusted",
  PORTAL_PATH_CHANGED: "portal_path_changed",
  IP_ALLOWLIST_CHANGED: "ip_allowlist_changed",
  PLATFORM_KILL_SWITCH_ACTIVATED: "platform_kill_switch_activated",
  PLATFORM_KILL_SWITCH_DEACTIVATED: "platform_kill_switch_deactivated",
  SESSION_FORCE_REVOKED: "session_force_revoked",
  STEP_UP_AUTH_COMPLETED: "step_up_auth_completed",
  STEP_UP_AUTH_FAILED: "step_up_auth_failed",
  EXPORT_REQUESTED: "export_requested",
};

// ─── Privilege Audit Target Types ───────────────────────────────────

export const PRIV_AUDIT_TARGETS = {
  PRIVILEGED_ACCOUNT: "privileged_account",
  USER: "user",
  CONTENT: "content",
  POLICY: "policy",
  PLATFORM: "platform",
  SESSION: "session",
};

// ─── Platform Emergency States ──────────────────────────────────────

export const EMERGENCY_STATES = {
  NORMAL: "normal",
  WRITES_DISABLED: "writes_disabled",
  FULL_LOCKDOWN: "full_lockdown",
};

// ─── Session Limits (milliseconds) ─────────────────────────────────

export const SESSION_LIMITS = {
  root: { inactivityMs: 4 * 60 * 60 * 1000, maxDurationMs: 8 * 60 * 60 * 1000 },
  admin: { inactivityMs: 4 * 60 * 60 * 1000, maxDurationMs: 8 * 60 * 60 * 1000 },
  mod: { inactivityMs: 2 * 60 * 60 * 1000, maxDurationMs: 4 * 60 * 60 * 1000 },
};

// ─── Rate Limit Config ──────────────────────────────────────────────

export const AUTH_RATE_LIMIT = {
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000, // 15 minutes
};

// ─── Password Policy ────────────────────────────────────────────────

export const PASSWORD_POLICY = {
  minLength: 16,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSymbols: true,
};

export function validatePasswordPolicy(password) {
  const errors = [];
  if (!password || password.length < PASSWORD_POLICY.minLength) {
    errors.push(`Password must be at least ${PASSWORD_POLICY.minLength} characters`);
  }
  if (PASSWORD_POLICY.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push("Password must contain an uppercase letter");
  }
  if (PASSWORD_POLICY.requireLowercase && !/[a-z]/.test(password)) {
    errors.push("Password must contain a lowercase letter");
  }
  if (PASSWORD_POLICY.requireNumbers && !/[0-9]/.test(password)) {
    errors.push("Password must contain a number");
  }
  if (PASSWORD_POLICY.requireSymbols && !/[^A-Za-z0-9]/.test(password)) {
    errors.push("Password must contain a symbol");
  }
  return { valid: errors.length === 0, errors };
}

// ─── Content Packet Moderation Extensions ───────────────────────────
// Fields added to content packets for moderation-aware rendering

export const MODERATION_PACKET_FIELDS = {
  moderationState: "visible",   // default
  reportable: true,             // default
  reportTarget: null,           // populated per-content
  viewerVisibility: "full",     // what current viewer sees
  removalReasonCode: null,      // only for owner/mod contexts
};

// ─── Normalized Subject Shape (for documentation) ───────────────────
/**
 * @typedef {Object} NormalizedSubject
 * @property {string} subject_type      - One of SUBJECT_TYPES
 * @property {string} subject_id        - Row ID from source table
 * @property {string} origin_architecture - "main" or "verse"
 * @property {string|null} verse_type   - Verse key if verse-origin
 * @property {number} user_id           - Owner user ID
 * @property {number|null} verse_subaccount_id - Subaccount if applicable
 * @property {string} content_kind      - Friendly content kind label
 * @property {string|null} text_payload - Text content for analysis
 * @property {Array|null} media_payload - Media references for analysis
 * @property {Object} metadata_snapshot - Full metadata snapshot at time of normalization
 * @property {string} created_at        - ISO timestamp
 */
