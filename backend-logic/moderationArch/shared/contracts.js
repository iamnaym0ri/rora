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
  SEED_ASSET: "seed_asset",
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
  // PLATFORM-SWEEP CS-3 (owner, 31 Oct; PS-SAFE-API-908): grooming or enticement of a child. A child-safety
  // report like csam: the child-safety queue, a case, and the conversation preserved under the 1-year hold
  // (migration 18). Restricted below, so the reported member is never told the reason.
  // `content_reports_reason_code_check` accepts it from migration 18.
  CHILD_GROOMING: "child_grooming",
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
  // MAIN-B5 §6 (C5-6.1). Two report categories the owner's list names and the
  // older vocabulary had no honest code for. Neither is hard policy: a gore
  // report is not a credible threat, and must not quarantine on arrival.
  // `content_reports_reason_code_check` must accept both before a backend that
  // offers them is deployed (MAIN_B5 report-reason migration).
  HATE_SPEECH: "hate_speech",
  VIOLENT_CONTENT: "violent_content",
  OTHER: "other",
};

// The REPORTABLE vocabulary: what a member may choose when filing a report and
// what a moderator may attach by hand. `content_reports.reason_code` carries a
// CHECK over these values, so a system-only code below must never be added
// here — a member must not be able to file a report "as" a specialist match.
export const ALL_REASON_CODES = Object.values(REASON_CODES);

/**
 * MAIN-B5 §6 (C5-6.1): the Report overlay's reasons, in the owner's order.
 * Labels are what the member reads; codes are what is stored and filtered.
 * Older codes outside this list (credible_threat, doxxing, …) stay valid for
 * every existing caller and for moderators; this is the list Main offers.
 */
export const REPORT_DETAILS_MIN_FOR_OTHER = 4;
export const MAIN_REPORT_REASONS = Object.freeze([
  { code: REASON_CODES.SPAM, label: "Spam" },
  { code: REASON_CODES.TARGETED_HARASSMENT, label: "Harassment or bullying" },
  { code: REASON_CODES.HATE_SPEECH, label: "Hate speech" },
  { code: REASON_CODES.VIOLENT_CONTENT, label: "Violence or gore" },
  { code: REASON_CODES.ADULT_POLICY_VIOLATION, label: "Nudity or sexual content" },
  { code: REASON_CODES.CSAM, label: "Child sexual abuse material (CSAM)" },
  { code: REASON_CODES.CHILD_GROOMING, label: "A child is being groomed or exploited" },
  { code: REASON_CODES.SELF_HARM, label: "Self-harm or suicide" },
  { code: REASON_CODES.COPYRIGHT, label: "Copyright or intellectual property" },
  { code: REASON_CODES.MISINFORMATION, label: "Misinformation" },
  { code: REASON_CODES.OTHER, label: "Other", detailsRequired: true },
].map((reason) => Object.freeze({ detailsRequired: false, ...reason })));

// ─── System-emitted reason codes (media safety, contract §2) ────────────────
// Written by the screening worker, the publication gate and the admission
// ledger, never chosen by a member. They live in
// `moderation_subject_state.reason_codes` (jsonb, no CHECK) and in
// `moderation_events.reason_codes`. The Python mirror is
// `embed-worker/media_policy.py`; keep the spellings identical.
export const SYSTEM_REASON_CODES = Object.freeze({
  // Classifier output for violence. Replaces the old violence → credible_threat
  // mapping: `credible_threat` stays a user-report and text reason only.
  VIOLENT_IMAGERY: "violent_imagery",
  // Operational, not a policy finding: the item is held because a check could
  // not be completed, not because anything was found.
  SCREENING_UNAVAILABLE: "screening_unavailable",
  COVERAGE_INCOMPLETE: "coverage_incomplete",
  UNSUPPORTED_MEDIA_CLASS: "unsupported_media_class",
  REQUIRED_CAPABILITY_UNAVAILABLE: "required_capability_unavailable",
  EXTERNAL_MEDIA_UNVERIFIED: "external_media_unverified",
  // Child safety. Only a specialist capability (PhotoDNA, CSAI Match, Content
  // Safety API) or a person may produce these; a general classifier never does.
  CHILD_SAFETY_REVIEW_PRIORITY: "child_safety_review_priority",
  CSAM_MATCH: "csam_match",
  // CHILD-SAFETY-L1: a known-content matcher (Arachnid Shield, PhotoDNA)
  // matched an upload at admission; written beside csam_match on the
  // uploader's suspension by record_known_content_match_v1.
  CHILD_SAFETY_MATCH: "child_safety_match",
  CSAM_UNCERTAIN: "csam_uncertain",
  // LEGACY, NEVER EMITTED AGAIN. It was raised from a general adult-content
  // score, which is not a child-safety finding. Historic holds keep it, so it
  // stays in the restricted and floor sets and nothing about them is relabelled.
  CSAM_SUSPECTED_DERIVED: "csam_suspected_derived",
});

/** Codes that exist only for historic rows. A writer emitting one is a defect. */
export const LEGACY_REASON_CODES = Object.freeze(new Set([
  SYSTEM_REASON_CODES.CSAM_SUSPECTED_DERIVED,
]));

/**
 * Every reason code the system can store or emit: the reportable vocabulary
 * plus the system codes. Queue and audit FILTERS use this, so filtering by a
 * worker-emitted code is never silently refused as "unknown".
 */
export const EMITTED_REASON_CODES = Object.freeze([
  ...new Set([...ALL_REASON_CODES, ...Object.values(SYSTEM_REASON_CODES)]),
]);

/**
 * THE ONE RESTRICTED CHILD-SAFETY SET (contract §2).
 *
 * The worker, the queue filters, the clear/restore guards and byte withholding
 * all read this set. A subject carrying any of these codes:
 *   - is never served as bytes to anyone, at any tier, through the ordinary
 *     review viewer;
 *   - cannot be cleared or restored by an ordinary moderator;
 *   - is handled through the child-safety case workflow only.
 */
export const CHILD_SAFETY_RESTRICTED_CODES = Object.freeze(new Set([
  REASON_CODES.CSAM,
  REASON_CODES.CHILD_GROOMING,
  SYSTEM_REASON_CODES.CSAM_MATCH,
  SYSTEM_REASON_CODES.CHILD_SAFETY_MATCH,
  SYSTEM_REASON_CODES.CSAM_UNCERTAIN,
  SYSTEM_REASON_CODES.CSAM_SUSPECTED_DERIVED,
  SYSTEM_REASON_CODES.CHILD_SAFETY_REVIEW_PRIORITY,
]));

/**
 * MAIN-B5 C5-6.7 (owner option A): the uploader is never told. A restricted
 * child-safety code is shown only to privileged viewers; the owner of removed
 * or held content sees no reason code (null) instead.
 */
export function ownerSafeReasonCode(code) {
  return code == null || CHILD_SAFETY_RESTRICTED_CODES.has(String(code)) ? null : code;
}

/** Reason codes, from any jsonb shape a state row stores, as a clean string list. */
export function reasonCodeList(value) {
  let codes = value;
  if (typeof codes === "string") {
    try { codes = JSON.parse(codes); } catch { codes = [codes]; }
  }
  if (!Array.isArray(codes)) return [];
  return codes.map((code) => String(code ?? "").trim()).filter(Boolean);
}

/** True when any stored code is in the restricted child-safety set. */
export function hasRestrictedChildSafetyCode(reasonCodes) {
  return reasonCodeList(reasonCodes).some((code) => CHILD_SAFETY_RESTRICTED_CODES.has(code));
}

/**
 * Codes that mean "held because a check could not complete", which a person
 * may resolve, as opposed to a policy finding. Shown to operators as such.
 */
export const OPERATIONAL_HOLD_CODES = Object.freeze(new Set([
  SYSTEM_REASON_CODES.SCREENING_UNAVAILABLE,
  SYSTEM_REASON_CODES.COVERAGE_INCOMPLETE,
  SYSTEM_REASON_CODES.UNSUPPORTED_MEDIA_CLASS,
  SYSTEM_REASON_CODES.REQUIRED_CAPABILITY_UNAVAILABLE,
  SYSTEM_REASON_CODES.EXTERNAL_MEDIA_UNVERIFIED,
]));

// Hard-policy reason codes that trigger immediate action (synchronous)
export const HARD_POLICY_REASONS = new Set([
  REASON_CODES.CSAM,
  REASON_CODES.CREDIBLE_THREAT,
  REASON_CODES.ILLEGAL_CONTENT,
]);

// ─── Media admission (contract §3.1 / §4.3) ─────────────────────────────────

/** `media_admissions.state` (DB CHECK). */
export const ADMISSION_STATES = Object.freeze({
  CHECKING: "checking",
  AWAITING_REVIEW: "awaiting_review",
  REFUSED: "refused",
  RELEASED: "released",
  CANCELLED: "cancelled",
  SUPERSEDED: "superseded",
  // PLATFORM-SWEEP 20 (CS-6 G2): a message whose checks could not be completed after the automatic retries.
  FAILED: "failed",
});

/**
 * Admission subject types beyond the moderation subject types. The media
 * admission ledger's `subject_type` CHECK is the moderation subject types plus
 * these slot-replacement surfaces (contract §3.1, DB migration 01).
 */
export const ADMISSION_EXTRA_SUBJECT_TYPES = Object.freeze({
  BOARD_COVER: "board_cover",
  VERSE_VISUAL: "verse_visual",
  VERSE_RESOURCE: "verse_resource",
  MAIN_GROUP_AVATAR: "main_group_avatar",
});

/** Every `media_admissions.subject_type` (the ledger's CHECK, exactly). */
export const ADMISSION_SUBJECT_TYPES = Object.freeze([
  ...Object.values(SUBJECT_TYPES),
  ...Object.values(ADMISSION_EXTRA_SUBJECT_TYPES),
]);

/**
 * Subjects whose admission installs into a live field on release (a
 * `pending_target`): the live row keeps its released value meanwhile, so the
 * held object is named by the admission, not by the row.
 */
export const SLOT_ADMISSION_SUBJECT_TYPES = Object.freeze([
  SUBJECT_TYPES.USER_PROFILE,
  SUBJECT_TYPES.VERSE_PROFILE,
  ...Object.values(ADMISSION_EXTRA_SUBJECT_TYPES),
]);

/** Media classes (contract §1), decided from the authoritative stage MIME. */
export const MEDIA_CLASSES = Object.freeze({
  IMAGE: "image",
  ANIMATED_IMAGE: "animated_image",
  VIDEO: "video",
  AUDIO: "audio",
  PDF: "pdf",
  TEXT: "text",
  EXTERNAL: "external",
  UNKNOWN: "unknown",
});

/** Capabilities the launch policy `mediaSafety.v1` requires per class. */
export const MEDIA_CAPABILITIES = Object.freeze({
  SUITABILITY_IMAGE: "suitability.image",
  SUITABILITY_VIDEO: "suitability.video",
  KNOWN_IMAGE: "child_safety.known_image",
  KNOWN_VIDEO: "child_safety.known_video",
  CHILD_SAFETY_PRIORITY: "child_safety.priority",
});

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
  ACCOUNT_ERASED: "account_erased",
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
  LOGIN_FAILED: "login_failed",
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
  USER_ERASED: "user_erased",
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
  // V2 additions
  BUG_REPORT_RECEIVED: "bug_report_received",
  BUG_SEVERITY_OVERRIDDEN: "bug_severity_overridden",
  BUG_ASSIGNED: "bug_assigned",
  BUG_STATUS_CHANGED: "bug_status_changed",
  BUG_RESOLVED: "bug_resolved",
  BUG_COMMENT_ADDED: "bug_comment_added",
  FEEDBACK_RECEIVED: "feedback_received",
  FEEDBACK_ASSIGNED: "feedback_assigned",
  FEEDBACK_RESPONDED: "feedback_responded",
  FEEDBACK_CLOSED: "feedback_closed",
  APPEAL_SUBMITTED: "appeal_submitted",
  APPEAL_REVIEWED: "appeal_reviewed",
  APPEAL_UPHELD: "appeal_upheld",
  APPEAL_OVERTURNED: "appeal_overturned",
  APPEAL_ESCALATED: "appeal_escalated",
  BATCH_ACTION_EXECUTED: "batch_action_executed",
  QUEUE_ITEM_ASSIGNED: "queue_item_assigned",
  OWNER_NOTIFIED: "owner_notified",
  TRANSPARENCY_REPORT_GENERATED: "transparency_report_generated",
  SIGNUP_MODE_CHANGED: "signup_mode_changed",
  WAITLIST_URL_CHANGED: "waitlist_url_changed",
  BACKER_CLAIM_MODE_CHANGED: "backer_claim_mode_changed",
  EMAIL_SENDER_MODE_CHANGED: "email_sender_mode_changed",
  TEST_EMAIL_SENT: "test_email_sent",
  USERNAME_IMPORT_EXECUTED: "username_import_executed",
  USERNAME_PROCESSING_EXECUTED: "username_processing_executed",
  USERNAME_CONFIRMATION_BLAST_EXECUTED: "username_confirmation_blast_executed",
  USERNAME_REOPEN_BLAST_EXECUTED: "username_reopen_blast_executed",
  USERNAME_RELEASE_SWEEP_EXECUTED: "username_release_sweep_executed",
  USERNAME_CLAIM_CODE_REISSUED: "username_claim_code_reissued",
  BACKER_CODE_BATCH_GENERATED: "backer_code_batch_generated",
  BACKER_CODE_REVOKED: "backer_code_revoked",
  BACKER_CODE_RESERVATIONS_CLEANED: "backer_code_reservations_cleaned",
  BACKER_BADGE_GRANTED_MANUAL: "backer_badge_granted_manual",
  // PHASE 2 — Control-Plane Core.
  //
  // Three, not thirty. The control plane deliberately does NOT mint one audit
  // action per registered operation: the operation's canonical identity now
  // lives in its own `operation_id` column, so encoding it a second time in
  // `action_type` would give every future operation a vocabulary entry nobody
  // reads and two places to spell the same fact.
  //
  // A migrated operation that already HAS a specific action keeps it — full
  // lockdown still writes `platform_kill_switch_activated`. These three cover
  // the operations whose evidence is new.
  CONTROL_PLANE_OPERATION: "control_plane_operation",
  CONTROL_PLANE_OPERATION_DENIED: "control_plane_operation_denied",
  CONTROL_PLANE_SENSITIVE_READ: "control_plane_sensitive_read",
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

// ─── Bug Report Enums ────────────────────────────────────────────────

export const BUG_CATEGORIES = {
  // Level 1 — Critical (Root only)
  SECURITY_VULNERABILITY: "security_vulnerability",
  DATA_INTEGRITY: "data_integrity",
  AUTHENTICATION_ISSUE: "authentication_issue",
  DATABASE_ERROR: "database_error",
  ARCHITECTURE_FAILURE: "architecture_failure",
  ALGORITHM_FAILURE: "algorithm_failure",
  PERFORMANCE_PLATFORM_WIDE: "performance_platform_wide",
  // Level 2 — Moderate (Admin)
  FEATURE_BROKEN: "feature_broken",
  INTEGRATION_FAILURE: "integration_failure",
  CONTENT_DISPLAY_ERROR: "content_display_error",
  NOTIFICATION_FAILURE: "notification_failure",
  SEARCH_FAILURE: "search_failure",
  VERSE_BEHAVIOR: "verse_behavior",
  DM_FAILURE: "dm_failure",
  // Level 3 — Minor (Admin)
  VISUAL_GLITCH: "visual_glitch",
  COPY_ERROR: "copy_error",
  MINOR_INTERACTION: "minor_interaction",
  EDGE_CASE: "edge_case",
  PERFORMANCE_MINOR: "performance_minor",
};

export const ALL_BUG_CATEGORIES = Object.values(BUG_CATEGORIES);

export const LEVEL_1_CATEGORIES = new Set([
  BUG_CATEGORIES.SECURITY_VULNERABILITY,
  BUG_CATEGORIES.DATA_INTEGRITY,
  BUG_CATEGORIES.AUTHENTICATION_ISSUE,
  BUG_CATEGORIES.DATABASE_ERROR,
  BUG_CATEGORIES.ARCHITECTURE_FAILURE,
  BUG_CATEGORIES.ALGORITHM_FAILURE,
  BUG_CATEGORIES.PERFORMANCE_PLATFORM_WIDE,
]);

export const LEVEL_2_CATEGORIES = new Set([
  BUG_CATEGORIES.FEATURE_BROKEN,
  BUG_CATEGORIES.INTEGRATION_FAILURE,
  BUG_CATEGORIES.CONTENT_DISPLAY_ERROR,
  BUG_CATEGORIES.NOTIFICATION_FAILURE,
  BUG_CATEGORIES.SEARCH_FAILURE,
  BUG_CATEGORIES.VERSE_BEHAVIOR,
  BUG_CATEGORIES.DM_FAILURE,
]);

export const LEVEL_1_KEYWORDS = [
  "sql", "injection", "auth bypass", "data loss", "schema", "migration",
  "ranking algorithm", "feed algorithm", "rpc", "sharedmodels",
  "race condition", "data corruption",
];

export const BUG_SEVERITY_LEVELS = {
  CRITICAL: "critical",
  MODERATE: "moderate",
  MINOR: "minor",
};

export const BUG_STATUSES = {
  OPEN: "open",
  IN_PROGRESS: "in_progress",
  NEEDS_INFO: "needs_info",
  RESOLVED: "resolved",
  CLOSED: "closed",
  ESCALATED: "escalated",
};

export const BUG_EVENT_TYPES = {
  SUBMITTED: "submitted",
  SEVERITY_CLASSIFIED: "severity_classified",
  SEVERITY_OVERRIDDEN: "severity_overridden",
  ASSIGNED: "assigned",
  STATUS_CHANGED: "status_changed",
  COMMENT_ADDED: "comment_added",
  ESCALATED: "escalated",
  RESOLVED: "resolved",
  CLOSED: "closed",
  REOPENED: "reopened",
};

// ─── Feedback Enums ─────────────────────────────────────────────────

export const FEEDBACK_CATEGORIES = {
  FEATURE_REQUEST: "feature_request",
  EXPERIENCE_FEEDBACK: "experience_feedback",
  PRAISE: "praise",
  COMPLAINT: "complaint",
  DELETION_EVENT: "deletion_event",
  DEACTIVATION_EVENT: "deactivation_event",
  OTHER: "other",
};

export const ALL_FEEDBACK_CATEGORIES = Object.values(FEEDBACK_CATEGORIES);

export const FEEDBACK_STATUSES = {
  OPEN: "open",
  UNDER_REVIEW: "under_review",
  RESPONDED: "responded",
  CLOSED: "closed",
};

// ─── Appeal Enums ───────────────────────────────────────────────────

export const APPEAL_STATUSES = {
  OPEN: "open",
  UNDER_REVIEW: "under_review",
  UPHELD: "upheld",
  OVERTURNED: "overturned",
  ESCALATED: "escalated",
};

export const APPEAL_EVENT_TYPES = {
  SUBMITTED: "submitted",
  ASSIGNED: "assigned",
  REVIEWED: "reviewed",
  UPHELD: "upheld",
  OVERTURNED: "overturned",
  ESCALATED: "escalated",
  REOPENED: "reopened",
};

// ─── Owner Notification Types ───────────────────────────────────────

export const NOTIFICATION_TYPES = {
  REMOVED: "removed",
  QUARANTINED: "quarantined",
  SOFT_HIDDEN: "soft_hidden",
  RESTORED: "restored",
  APPEAL_UPHELD: "appeal_upheld",
  APPEAL_OVERTURNED: "appeal_overturned",
};

// ─── Content Packet Moderation Extensions ───────────────────────────
// Fields added to content packets for moderation-aware rendering

export const MODERATION_PACKET_FIELDS = {
  moderationState: "visible",   // default
  reportable: true,             // default
  reportTarget: null,           // populated per-content
  viewerVisibility: "full",     // what current viewer sees
  removalReasonCode: null,      // only for owner/mod contexts
  // Owner-only, additive (contract §4.3). Absent for everyone else.
  //   admission: { state: checking|awaiting_review|refused|released, since, reasonCode? }
  //   review:    { stage: automated|human }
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
