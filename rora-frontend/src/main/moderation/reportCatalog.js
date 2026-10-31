export const REPORT_SUBJECT_TYPES = {
  USER: "user_profile",
  POST: "post",
  COMMENT: "comment",
  MAIN_DM_MESSAGE: "main_dm_message",
  VERSE_DM_MESSAGE: "verse_dm_message",
  VERSE_CHAT_MESSAGE: "verse_chat_message",
  VERSE: "verse_profile",
};

// B5 UI vocabulary. Existing wire codes stay stable. The two additive codes
// (hate_speech, violent_content) require server C5-6; never misclassify gore as
// credible_threat or as a system-only worker classification.
export const REPORT_REASONS = [
  { code: 'spam', label: 'Spam' },
  { code: 'targeted_harassment', label: 'Harassment or bullying' },
  { code: 'hate_speech', label: 'Hate speech' },
  { code: 'violent_content', label: 'Violence or gore' },
  { code: 'adult_policy_violation', label: 'Nudity or sexual content' },
  { code: 'csam', label: 'Child sexual abuse material (CSAM)' },
  { code: 'child_grooming', label: 'A child is being groomed or exploited' },
  { code: 'self_harm', label: 'Self-harm or suicide' },
  { code: 'copyright', label: 'Copyright or intellectual property' },
  { code: 'misinformation', label: 'Misinformation' },
  { code: 'other', label: 'Other' },
];

export const REPORT_REASON_CODES = REPORT_REASONS.map((reason) => reason.code);

export function findReportReason(code) {
  return REPORT_REASONS.find((reason) => reason.code === code) || null;
}

/**
 * What the user is reporting, in words the modal can put in a heading.
 * Falls back to "this content" rather than printing a raw enum at someone.
 */
export function describeReportSubject(subjectType, displayName) {
  const name = String(displayName || "").trim();
  switch (subjectType) {
    case REPORT_SUBJECT_TYPES.USER:
      return name ? `@${name.replace(/^@/, "")}` : "this account";
    case REPORT_SUBJECT_TYPES.MAIN_DM_MESSAGE:
    case REPORT_SUBJECT_TYPES.VERSE_DM_MESSAGE:
    case REPORT_SUBJECT_TYPES.VERSE_CHAT_MESSAGE:
      return "this message";
    case REPORT_SUBJECT_TYPES.POST:
      return "this post";
    case REPORT_SUBJECT_TYPES.COMMENT:
      return "this comment";
    case REPORT_SUBJECT_TYPES.VERSE:
      return "this Verse";
    default:
      return "this content";
  }
}
