// Release 2.2.19k (owner, 19 Nov: R1–R3): what "Report a bug" and "Send feedback" send, in one place, so the request
// can be checked without the screen. The endpoints and body fields are the ones the server reads today
// (moderationArch/moderationController.js: POST /bug-report and POST /feedback under /rora/main/moderation); every
// category value is one it already accepts.
import {
  buildAffectedAreaLabel,
  buildBugTitle,
  buildFeedbackSubject,
  describeClientContext,
  feedbackAboutLabel,
  feedbackCategoryLabel,
  FREQUENCY_OPTIONS,
  IMPACT_OPTIONS,
  isVerseArea,
  originForArea,
  SUPPORT_LIMITS,
} from "./supportConfig.js";

export const SUPPORT_ENDPOINTS = Object.freeze({
  bugReport: "/rora/main/moderation/bug-report",
  feedback: "/rora/main/moderation/feedback",
});

// One toast id for both forms: a newer problem replaces the older one (platform/ErrorToast.jsx, 5 seconds).
export const SUPPORT_TOAST_ID = "main-support-form";

const text = (value) => String(value || "").trim();

function labelFor(options, value) {
  return options.find((option) => option.value === value)?.label || "";
}

/** The first thing a bug report still needs, said plainly, or "" when it can be sent. */
export function bugReportProblem(form = {}) {
  if (!form.areaKey) return "Pick where it happened first.";
  if (!form.category) return "Pick what went wrong first.";
  if (!text(form.description)) return "Tell us what happened first.";
  return "";
}

/** The first thing feedback still needs, said plainly, or "" when it can be sent. */
export function feedbackProblem(form = {}) {
  if (!form.category) return "Pick what kind of feedback this is first.";
  if (!text(form.body)) return "Write a short note first.";
  if (!form.rating) return "Add a rating first.";
  return "";
}

export function buildBugReportRequest(form, clientContext = null) {
  const impact = labelFor(IMPACT_OPTIONS, form.impact);
  const frequency = labelFor(FREQUENCY_OPTIONS, form.frequency);
  const context = describeClientContext(clientContext);
  const steps = text(form.stepsToReproduce);
  const where = buildAffectedAreaLabel(form);
  // Repeated in the description as well as the structured fields: the admin detail screen renders the description,
  // and a triager should not have to open a second panel to learn where it was or what device it came from.
  const notes = [
    `Where: ${where}`,
    impact || frequency ? `Impact: ${[impact, frequency].filter(Boolean).join(" · ")}` : "",
    context ? `Context: ${context}` : "",
    steps ? `Steps to reproduce:\n${steps}` : "",
  ].filter(Boolean);
  return {
    url: SUPPORT_ENDPOINTS.bugReport,
    body: {
      title: buildBugTitle(form).slice(0, SUPPORT_LIMITS.title),
      // Never over the server's limit, whatever the notes add (2.2.19 item 20).
      description: `${text(form.description)}\n\n${notes.join("\n\n")}`.slice(0, SUPPORT_LIMITS.description),
      category: form.category,
      affected_area: where.slice(0, SUPPORT_LIMITS.affectedArea),
      steps_to_reproduce: steps ? steps.slice(0, SUPPORT_LIMITS.steps) : undefined,
      origin_architecture: originForArea(form.areaKey),
      verse_type: isVerseArea(form.areaKey) && form.verseType ? form.verseType : undefined,
      // Structured beside the prose, so triage can filter on it rather than read for it.
      impact: form.impact || undefined,
      frequency: form.frequency || undefined,
      client_context: clientContext || undefined,
    },
  };
}

export function buildFeedbackRequest(form) {
  const aboutVerse = Boolean(form.verseId) || isVerseArea(form.areaKey);
  const header = [
    `About: ${feedbackAboutLabel(form)}`,
    `Kind: ${feedbackCategoryLabel(form.category) || "unspecified"}`,
    `Rating: ${form.rating}/5`,
  ];
  return {
    url: SUPPORT_ENDPOINTS.feedback,
    body: {
      category: form.category,
      subject: buildFeedbackSubject(form).slice(0, SUPPORT_LIMITS.subject),
      body: `${header.join("\n")}\n\n${text(form.body)}`.slice(0, SUPPORT_LIMITS.body),
      origin_architecture: aboutVerse ? "verse" : "main",
      verse_type: aboutVerse && form.verseType ? form.verseType : undefined,
      // Sent only when the note was started inside a Verse; the server proves access before keeping it.
      verse_id: form.verseId || undefined,
    },
  };
}

/** Sends a built request with the app's axios `post` (signed-in, so with credentials). */
export function sendSupportRequest({ url, body }, post) {
  return post(url, body, { withCredentials: true });
}
