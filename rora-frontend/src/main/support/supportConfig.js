import { mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";

function titleCase(value = "") {
  return String(value || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

// ─── WHAT KIND OF PROBLEM ───────────────────────────────────────────────────
//
// These map to the backend's declared bug categories, and the category is what
// decides who sees the report: `LEVEL_1_CATEGORIES` route to Root, Level 2 to
// Admin, Level 3 to Admin as minor.
//
// THE GAP THIS FIXES. The previous six options were `feature_broken`,
// `visual_glitch`, `notification_failure`, `search_failure`,
// `performance_minor` and `edge_case` — every one of which classifies as
// moderate or minor. Not one could ever reach critical. A person locked out of
// their account, or whose posts had vanished, had no way to say so: their
// report landed as "Something is broken · moderate" and reached Root only if
// they happened to type a word from `LEVEL_1_KEYWORDS` like "data loss".
//
// The two entries below marked `escalates` close that. They are written to be
// picked ONLY by someone the thing actually happened to — "I cannot get into my
// account" is not a phrase you choose when a button looks wrong.
//
// Deliberately NOT shown to the user: the severity itself. The submit endpoint
// returns a generic acknowledgement on purpose ("don't reveal severity
// classification to user"), and a form that labelled one option URGENT would
// teach people to pick it.

const CATEGORY_LIBRARY = {
  cannot_access: {
    value: "authentication_issue",
    label: "I can't get into my account",
    hint: "Sign-in, sign-up, or being signed out unexpectedly.",
    escalates: true,
  },
  missing_data: {
    value: "data_integrity",
    label: "Something of mine is missing or wrong",
    hint: "Posts, messages, or settings that vanished or changed on their own.",
    escalates: true,
  },
  broken: {
    value: "feature_broken",
    label: "Something doesn't work",
    hint: "A button or action did nothing, or failed.",
  },
  wrong_content: {
    value: "content_display_error",
    label: "It's showing the wrong thing",
    hint: "Someone else's content, stale data, or the wrong count.",
  },
  verse_behaviour: {
    value: "verse_behavior",
    label: "The verse behaved oddly",
    hint: "Something specific to this verse worked in a way it should not.",
  },
  notifications: {
    value: "notification_failure",
    label: "Messages or notifications are off",
    hint: "Missing, repeated, delayed, or arriving for the wrong thing.",
  },
  cannot_find: {
    value: "search_failure",
    label: "I can't find or open something",
    hint: "Search or a link did not take you where it should.",
  },
  looks_wrong: {
    value: "visual_glitch",
    label: "It looks wrong",
    hint: "Layout, overlap, flicker, or something cut off.",
  },
  slow: {
    value: "performance_minor",
    label: "It's slow or stuck",
    hint: "Lagging, freezing, or taking too long.",
  },
  something_else: {
    value: "edge_case",
    label: "Something else",
    hint: "None of these are close enough.",
  },
};

const MAIN_CATEGORY_KEYS = [
  "cannot_access", "missing_data", "broken", "wrong_content",
  "notifications", "cannot_find", "looks_wrong", "slow", "something_else",
];

// Inside a verse, "the verse behaved oddly" is a real and distinct answer, and
// "I can't get into my account" is not — you are already signed in.
const VERSE_CATEGORY_KEYS = [
  "broken", "verse_behaviour", "missing_data", "wrong_content",
  "notifications", "cannot_find", "looks_wrong", "slow", "something_else",
];

export function getBugCategoryOptions(originArchitecture) {
  const keys = originArchitecture === "verse" ? VERSE_CATEGORY_KEYS : MAIN_CATEGORY_KEYS;
  return keys.map((key) => CATEGORY_LIBRARY[key]);
}

export const BUG_CATEGORY_OPTIONS = getBugCategoryOptions("main");

// ─── HOW MUCH IT GOT IN THE WAY ─────────────────────────────────────────────
//
// One tap, and the single most useful thing a triager can know that the
// description usually does not say. Stored as context; it deliberately does NOT
// change the severity the backend computes — self-reported urgency that
// escalated a ticket would be gamed within a week, and the category already
// carries the routing decision.

export const IMPACT_OPTIONS = [
  { value: "blocked", label: "I couldn't continue" },
  { value: "workaround", label: "I found a way around it" },
  { value: "annoyance", label: "It just bothered me" },
];

export const FREQUENCY_OPTIONS = [
  { value: "always", label: "Every time" },
  { value: "sometimes", label: "Sometimes" },
  { value: "once", label: "Just once" },
];

// ─── WHAT KIND OF FEEDBACK ──────────────────────────────────────────────────
//
// Values are the backend's `FEEDBACK_CATEGORIES`
// (moderationArch/shared/contracts.js); `submitFeedback` rejects anything
// outside that list. Two of its members are deliberately absent here:
// `deletion_event` and `deactivation_event` are emitted by the account
// lifecycle service, never chosen by a person.
//
// THE GAP THIS FIXES. The guided form posted `experience_feedback` for every
// submission, whatever the person had written. Praise, a feature request and a
// complaint all arrived under one label, so the one field triage can filter on
// said nothing — and the plain Settings form, which does let you pick, was the
// only place the distinction survived.
//
// Labels are the panel's own voice rather than the backend's nouns: nobody
// opening a feedback form thinks of what they are about to write as an
// "experience feedback".

export const FEEDBACK_CATEGORY_OPTIONS = [
  { value: "feature_request", label: "An idea" },
  { value: "praise", label: "Something I like" },
  { value: "complaint", label: "Something I don't" },
  { value: "experience_feedback", label: "How it feels" },
  { value: "other", label: "Something else" },
];

export const MAIN_AREA_OPTIONS = [
  { value: "navigation", label: "Navigation / top bar" },
  { value: "feed", label: "Feed" },
  { value: "messages", label: "Messages" },
  { value: "overview", label: "Overview" },
  { value: "profile", label: "Profile" },
  { value: "settings", label: "Settings" },
  { value: "search", label: "Search" },
  { value: "composer", label: "Create flow" },
  { value: "notifications", label: "Inbox / notifications" },
  { value: "other", label: "Something else in Main" },
];

export const VERSE_AREA_OPTIONS = [
  { value: "landing", label: "Verse landing" },
  { value: "discovery", label: "Verse discovery" },
  { value: "feed", label: "Verse feed" },
  { value: "profile", label: "Verse profile" },
  { value: "interactions", label: "Verse interactions" },
  { value: "settings", label: "Verse settings" },
  { value: "other", label: "Something else in the verse" },
];

export const FEEDBACK_PLACEHOLDER = "Likes, dislikes, or improvement areas.";

export function getSupportOriginLabel(originArchitecture, verseType = "") {
  if (originArchitecture === "verse") {
    const normalizedVerse = normalizeVerseKey(verseType);
    return normalizedVerse ? `${titleCase(normalizedVerse)} Verse` : "A Verse";
  }
  return "Rora Main";
}

// Release 2.2.19 (owner item 20): the server refuses a subject or title over 200 characters and a body or description
// over 5000 ("Invalid request body"). The guided forms add their own lines to what is typed (the feedback's header; a
// report's area, context and steps), so their typed fields stop short enough that the sent text always fits.
export const SUPPORT_LIMITS = {
  title: 200, subject: 200, body: 5000, description: 5000, steps: 2000, affectedArea: 200,
  guidedFeedback: 4800, guidedDescription: 2400, guidedSteps: 1500, guidedSpot: 100,
};

export function getSupportAreaOptions(originArchitecture) {
  return originArchitecture === "verse" ? VERSE_AREA_OPTIONS : MAIN_AREA_OPTIONS;
}

export function getSupportAreaLabel(originArchitecture, areaKey) {
  const entry = getSupportAreaOptions(originArchitecture).find((option) => option.value === areaKey);
  return entry?.label || "General";
}

export function getBugCategoryLabel(category) {
  // Release 2.2.19 (owner item 20): every category's own words, the Verse-only ones too. Looking only in Main's list
  // titled "The verse behaved oddly" reports "Issue in …".
  return Object.values(CATEGORY_LIBRARY).find((option) => option.value === category)?.label || "Issue";
}

export function getVerseSupportOptions() {
  const metadata = mergeVerseMetadata();
  return Object.values(metadata || {})
    .map((entry) => {
      const verseType = normalizeVerseKey(entry?.verseKey || entry?.verseType || entry?.key || "");
      if (!verseType) return null;
      return {
        value: verseType,
        label: String(entry?.displayName || entry?.title || titleCase(verseType)).trim() || titleCase(verseType),
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildAffectedAreaLabel({ originArchitecture, verseType, areaKey, areaDetail }) {
  const parts = [
    getSupportOriginLabel(originArchitecture, verseType),
    getSupportAreaLabel(originArchitecture, areaKey),
    String(areaDetail || "").trim(),
  ].filter(Boolean);
  return parts.join(" / ");
}

export function buildBugTitle({ originArchitecture, verseType, areaKey, category }) {
  const area = getSupportAreaLabel(originArchitecture, areaKey);
  const surface = getSupportOriginLabel(originArchitecture, verseType);
  const issue = getBugCategoryLabel(category);
  return `${issue} in ${surface}${area ? ` · ${area}` : ""}`;
}

export function formatRatingLabel(value) {
  const rating = Number(value || 0);
  if (!rating) return "0";
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
}

export function feedbackCategoryLabel(category) {
  return FEEDBACK_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || "";
}

export function buildFeedbackSubject({ originArchitecture, verseType, rating, category }) {
  const kind = feedbackCategoryLabel(category);
  return [
    `${getSupportOriginLabel(originArchitecture, verseType)} feedback`,
    kind,
    `${formatRatingLabel(rating)} stars`,
  ].filter(Boolean).join(" · ");
}

// The Verse Hub is Rora Main — it is the page Rora opens on — so a report
// started there is about Main unless the person says otherwise. Only a single
// Verse's preview page defaults to that Verse. The form's origin picker can
// always switch it.
export function inferDefaultOriginFromSection(activeSection, { versePreview = false } = {}) {
  return activeSection === "verses" && versePreview === true ? "verse" : "main";
}

// ─── THE CONTEXT THE USER SHOULD NOT HAVE TO TYPE ───────────────────────────
//
// Every report used to arrive with nothing technical attached: whatever the
// person wrote was the whole of what a triager had. "The button didn't work"
// with no route, no screen size and no browser is close to unactionable, and
// asking a user for any of it is asking them to do our job.
//
// So it is captured automatically — and deliberately kept small.
//
// WHAT IS DELIBERATELY NOT CAPTURED, and why:
//
//   · the full URL          a path can carry a slug, a username or a record id,
//                           and a bug report is not a place to copy those. The
//                           route is REDUCED to its shape — `/verse/:slug`, not
//                           `/verse/someones-private-space`.
//   · the query string      same reason, and it carries more of it.
//   · the full user agent   a complete UA string is a fingerprinting surface.
//                           The browser name and major version answer the
//                           question a triager actually has.
//   · screen resolution     the viewport is what layout bugs happen in.
//   · anything about other  no session id, no account id, no referrer. The
//     people or sessions    server already knows who submitted it.

const ROUTE_SEGMENT_RULES = [
  // Long opaque strings, uuids and numbers are identifiers, whatever they name.
  [/^[0-9]+$/, ":id"],
  [/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, ":uuid"],
  [/^[A-Za-z0-9_-]{16,}$/, ":token"],
];

/** Reduce a pathname to its shape, so it describes a screen and not a person. */
export function shapeRoute(pathname) {
  const raw = String(pathname || "").split("?")[0].split("#")[0];
  if (!raw.startsWith("/")) return "/";

  const segments = raw.split("/").filter(Boolean).slice(0, 8).map((segment) => {
    for (const [pattern, replacement] of ROUTE_SEGMENT_RULES) {
      if (pattern.test(segment)) return replacement;
    }
    // A slug sits after a known collection name; the collection is the useful
    // half and the slug is the identifying one.
    return segment.length > 24 ? ":slug" : segment;
  });

  const shaped = `/${segments.join("/")}`;
  return shaped.length > 120 ? `${shaped.slice(0, 120)}…` : shaped;
}

/** Browser family and major version only — not the full UA string. */
function shapeBrowser(userAgent) {
  const ua = String(userAgent || "");
  const rules = [
    [/Edg\/(\d+)/, "Edge"],
    [/OPR\/(\d+)/, "Opera"],
    [/Firefox\/(\d+)/, "Firefox"],
    [/Chrome\/(\d+)/, "Chrome"],
    [/Version\/(\d+).*Safari/, "Safari"],
  ];
  for (const [pattern, name] of rules) {
    const match = ua.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return "unknown";
}

function shapePlatform(userAgent) {
  const ua = String(userAgent || "");
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "unknown";
}

/**
 * A small, bounded description of where the person was when it happened.
 *
 * Safe to call anywhere: every reader is guarded, because a bug report form
 * that throws while collecting diagnostics is worse than one with no
 * diagnostics.
 */
export function captureClientContext() {
  const context = { capturedAt: new Date().toISOString() };

  try {
    context.route = shapeRoute(window.location?.pathname);
  } catch { /* no location; the report is still worth sending */ }

  try {
    context.viewport = `${window.innerWidth}x${window.innerHeight}`;
    context.pointer = window.matchMedia?.("(pointer: coarse)")?.matches ? "touch" : "mouse";
  } catch { /* ignore */ }

  try {
    context.browser = shapeBrowser(navigator.userAgent);
    context.platform = shapePlatform(navigator.userAgent);
    context.language = String(navigator.language || "").slice(0, 12);
  } catch { /* ignore */ }

  try {
    // The zone matters for reading timestamps back; the offset alone is
    // ambiguous across daylight saving.
    context.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch { /* ignore */ }

  try {
    if (!navigator.onLine) context.offline = true;
  } catch { /* ignore */ }

  return context;
}

/** A one-line human summary, for the report body. */
export function describeClientContext(context) {
  if (!context) return "";
  return [
    context.route,
    context.viewport ? `${context.viewport} ${context.pointer || ""}`.trim() : "",
    context.browser,
    context.platform,
  ].filter(Boolean).join(" · ");
}
