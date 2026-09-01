/**
 * The report reason vocabulary, mirroring `moderationArch/shared/contracts.js`.
 *
 * Every `code` here MUST exist in the backend's `ALL_REASON_CODES` — the
 * report endpoint rejects an unknown one with a 400, and a report that 400s
 * looks to the user exactly like a report that was filed. The four hard-policy
 * reasons (`csam`, `credible_threat`, `illegal_content`, plus `doxxing` by
 * volume) escalate immediately rather than waiting on a report threshold.
 *
 * `subjectType` is the other half the backend validates. Reporting a PERSON is
 * `user_profile` with their user id; reporting one message is
 * `main_dm_message` / `verse_chat_message` with the message id. Sending the
 * wrong pair files the report against the wrong thing, which is worse than
 * failing.
 */

export const REPORT_SUBJECT_TYPES = {
  USER: "user_profile",
  POST: "post",
  COMMENT: "comment",
  MAIN_DM_MESSAGE: "main_dm_message",
  VERSE_DM_MESSAGE: "verse_dm_message",
  VERSE_CHAT_MESSAGE: "verse_chat_message",
  VERSE: "verse_profile",
};

export const REPORT_REASONS = [
  {
    code: "targeted_harassment",
    label: "Harassment or bullying",
    hint: "Repeated unwanted contact, threats, or pile-ons aimed at someone.",
  },
  {
    code: "credible_threat",
    label: "Threat of violence",
    hint: "A specific threat to hurt a person or group. Reviewed immediately.",
    urgent: true,
  },
  {
    code: "self_harm",
    label: "Self-harm or suicide",
    hint: "Someone appears to be at risk, or is encouraging self-harm.",
    urgent: true,
  },
  {
    code: "csam",
    label: "Child sexual abuse material",
    hint: "Sexual content involving a minor. Removed and escalated immediately.",
    urgent: true,
  },
  {
    code: "adult_policy_violation",
    label: "Sexual content policy",
    hint: "Adult content outside where Rora allows it, or shared without consent.",
  },
  {
    code: "doxxing",
    label: "Sharing private information",
    hint: "Someone's address, documents, or contact details posted without consent.",
  },
  {
    code: "impersonation",
    label: "Impersonation",
    hint: "Pretending to be another person, brand, or Rora itself.",
  },
  {
    code: "spam",
    label: "Spam or scams",
    hint: "Bulk unsolicited messages, phishing, or fake offers.",
  },
  {
    code: "coordinated_abuse",
    label: "Coordinated abuse",
    hint: "Several accounts acting together to target someone.",
  },
  {
    code: "illegal_content",
    label: "Illegal content",
    hint: "Content that breaks the law. Reviewed immediately.",
    urgent: true,
  },
  {
    code: "copyright",
    label: "Copyright or trademark",
    hint: "Work published without the rights holder's permission.",
  },
  {
    code: "misinformation",
    label: "Harmful misinformation",
    hint: "False claims likely to cause real-world harm.",
  },
  {
    code: "other",
    label: "Something else",
    hint: "Tell us what happened — a reviewer reads every one of these.",
  },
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
