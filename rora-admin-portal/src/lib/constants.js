export const SUBJECT_TYPES = [
  "post",
  "comment",
  "main_dm_message",
  "verse_dm_message",
  "verse_chat_message",
  "user_profile",
  "verse_profile",
];

export const REASON_CODES = [
  "illegal_content",
  "csam",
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
  "other",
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
