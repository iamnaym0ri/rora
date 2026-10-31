export const SUBJECT_TYPES = [
  "post",
  "comment",
  "seed_asset",
  "main_dm_message",
  "verse_dm_message",
  "verse_chat_message",
  "user_profile",
  "verse_profile",
];

export const REASON_CODES = [
  "illegal_content",
  "csam",
  // PLATFORM-SWEEP CS-3 (owner, 31 Oct): grooming or enticement of a child (a child-safety report).
  "child_grooming",
  "credible_threat",
  "doxxing",
  "targeted_harassment",
  "spam",
  "coordinated_abuse",
  "self_harm",
  "misinformation",
  "adult_policy_violation",
  "impersonation",
  "copyright",
  // MAIN-B5 §6: the two report categories Main's Report overlay added.
  "hate_speech",
  "violent_content",
  "other",
];

// MAIN-B5 §6: what the member chose, as the member read it. Codes outside the
// Main overlay keep their title-cased form.
export const REPORT_REASON_LABELS = {
  spam: "Spam",
  targeted_harassment: "Harassment or bullying",
  hate_speech: "Hate speech",
  violent_content: "Violence or gore",
  adult_policy_violation: "Nudity or sexual content",
  csam: "Child sexual abuse material (CSAM)",
  child_grooming: "A child is being groomed or exploited",
  self_harm: "Self-harm or suicide",
  copyright: "Copyright or intellectual property",
  misinformation: "Misinformation",
  other: "Other",
};

// Codes a moderator may attach by hand (server: EMITTED_REASON_CODES minus the
// specialist-only `csam_match` and the legacy derived code). Reports keep the
// reportable list above.
export const APPLICABLE_REASON_CODES = [
  ...REASON_CODES,
  "violent_imagery",
  "csam_uncertain",
  "child_safety_review_priority",
];

export const REPORT_STATUSES = [
  "open",
  "under_review",
  "resolved_action",
  "resolved_no_action",
  "escalated",
];

export const MODERATION_SORT_OPTIONS = [
  { value: "time-desc", label: "Newest in queue" },
  { value: "time-asc", label: "Oldest in queue" },
  { value: "confidence-desc", label: "Highest confidence" },
  { value: "confidence-asc", label: "Lowest confidence" },
];

export const BUG_SEVERITIES = ["critical", "moderate", "minor"];

export const BUG_STATUSES = [
  "open",
  "in_progress",
  "needs_info",
  "resolved",
  "closed",
  "escalated",
];

export const BUG_CATEGORIES = [
  "security_vulnerability",
  "data_integrity",
  "authentication_issue",
  "database_error",
  "architecture_failure",
  "algorithm_failure",
  "performance_platform_wide",
  "feature_broken",
  "integration_failure",
  "content_display_error",
  "notification_failure",
  "search_failure",
  "verse_behavior",
  "dm_failure",
  "visual_glitch",
  "copy_error",
  "minor_interaction",
  "edge_case",
  "performance_minor",
];

export const FEEDBACK_CATEGORIES = [
  "feature_request",
  "experience_feedback",
  "praise",
  "complaint",
  "deletion_event",
  "deactivation_event",
  "other",
];

export const FEEDBACK_STATUSES = [
  "open",
  "under_review",
  "responded",
  "closed",
];

export const APPEAL_STATUSES = [
  "open",
  "under_review",
  "upheld",
  "overturned",
  "escalated",
];

export const NOTIFICATION_TYPES = [
  "removed",
  "quarantined",
  "soft_hidden",
  "restored",
];

export const TRANSPARENCY_FORMATS = ["json", "csv"];

export const BUG_TAB_CONFIG = {
  root: ["all", "critical", "moderate", "minor"],
  admin: ["moderate", "minor"],
};

export const DEFAULT_TRANSPARENCY_RANGE_DAYS = 90;
export const DEFAULT_PERFORMANCE_RANGE_DAYS = 30;
export const DEFAULT_SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
