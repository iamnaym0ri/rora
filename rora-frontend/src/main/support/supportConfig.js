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
// The entries below marked `escalates` close that. They are written to be
// picked ONLY by someone the thing actually happened to — "I cannot get into my
// account" is not a phrase you choose when a button looks wrong.
//
// Deliberately NOT shown to the user: the severity itself. The submit endpoint
// returns a generic acknowledgement on purpose ("don't reveal severity
// classification to user"), and a form that labelled one option URGENT would
// teach people to pick it.
//
// Release 2.2.19k (owner, 19 Nov: R1): plain words for what went wrong, in the order people meet them. Every value is
// one the server already accepts (BUG_CATEGORIES, moderationArch/shared/contracts.js), so nothing changes on its side:
// "Messages or calls" is dm_failure, and "Something private is showing" is security_vulnerability, the one the old
// Settings form offered as "Security issue". The Verse a problem happened in is now the "Where" answer (an area), so
// the Verse-only "The verse behaved oddly" is no longer a separate kind.

const CATEGORY_LIBRARY = {
  broken: {
    value: "feature_broken",
    label: "Something doesn't work",
    hint: "A button, page or action failed or did nothing.",
  },
  looks_wrong: {
    value: "visual_glitch",
    label: "It looks wrong",
    hint: "Layout, overlap, flicker, or text cut off.",
  },
  wrong_content: {
    value: "content_display_error",
    label: "It shows the wrong thing",
    hint: "Wrong posts, pictures, names or counts.",
  },
  messages_calls: {
    value: "dm_failure",
    label: "Messages or calls aren't working",
    hint: "Messages not sending or arriving, or calls not connecting.",
  },
  notifications: {
    value: "notification_failure",
    label: "Notifications are off",
    hint: "Missing, late, repeated, or about the wrong thing.",
  },
  cannot_find: {
    value: "search_failure",
    label: "I can't find or open something",
    hint: "Search, a link or a share didn't take you where it should.",
  },
  slow: {
    value: "performance_minor",
    label: "It's slow or freezes",
    hint: "Lagging, stuck, or taking too long.",
  },
  missing_data: {
    value: "data_integrity",
    label: "Something of mine is missing or changed",
    hint: "Posts, messages, Verses or settings that vanished or changed on their own.",
    escalates: true,
  },
  cannot_access: {
    value: "authentication_issue",
    label: "I can't get into my account",
    hint: "Signing in, signing up, or being signed out on its own.",
    escalates: true,
  },
  privacy: {
    value: "security_vulnerability",
    label: "Something private is showing",
    hint: "Private posts, messages or details visible to people who shouldn't see them.",
    escalates: true,
  },
  something_else: {
    value: "edge_case",
    label: "Something else",
    hint: "None of these fit.",
  },
};

const MAIN_CATEGORY_KEYS = [
  "broken", "looks_wrong", "wrong_content", "messages_calls", "notifications",
  "cannot_find", "slow", "missing_data", "cannot_access", "privacy", "something_else",
];

// Inside a Verse "I can't get into my account" is not an answer: you are already signed in.
const VERSE_CATEGORY_KEYS = MAIN_CATEGORY_KEYS.filter((key) => key !== "cannot_access");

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
  { value: "feature_request", label: "An idea or request" },
  { value: "praise", label: "Something I like" },
  { value: "complaint", label: "Something I don't like" },
  { value: "experience_feedback", label: "How Rora feels to use" },
  { value: "other", label: "Something else" },
];

// ─── WHERE IT HAPPENED ──────────────────────────────────────────────────────
//
// Release 2.2.19k (owner, 19 Nov: R1/R3): one list of Rora's parts, by the names the app uses today, in place of the
// "Rora Main / Verse" switch and its two older lists ("Navigation / top bar", "Verse landing", …). The part decides
// `origin_architecture` (a Verse's own screens and its Command Panel are "verse", everything else is Rora Main) and is
// what `affected_area` says, so the requests keep their shape.

export const SUPPORT_AREAS = [
  { value: "joined_feed", label: "Joined Feed", origin: "main" },
  { value: "verse_hub", label: "Verse Hub", origin: "main" },
  { value: "inside_verse", label: "Inside a Verse", origin: "verse" },
  { value: "verse_creation", label: "Creating a Verse", origin: "main" },
  { value: "command_panel", label: "Command Panel", origin: "verse" },
  { value: "messages", label: "Messages", origin: "main" },
  { value: "calls", label: "Calls", origin: "main" },
  { value: "profile", label: "Profile", origin: "main" },
  { value: "overview", label: "Overview", origin: "main" },
  { value: "notifications", label: "Notifications and inbox", origin: "main" },
  { value: "search", label: "Search", origin: "main" },
  { value: "sharing", label: "Sharing and links", origin: "main" },
  { value: "sign_in", label: "Signing in or signing up", origin: "main" },
  { value: "settings", label: "Settings", origin: "main" },
  { value: "elsewhere", label: "Somewhere else", origin: "main" },
];

// Feedback need not be about one part: it starts at "Rora in general".
export const FEEDBACK_GENERAL_AREA = "general";
export const FEEDBACK_AREA_OPTIONS = [
  { value: FEEDBACK_GENERAL_AREA, label: "Rora in general", origin: "main" },
  ...SUPPORT_AREAS.filter((area) => area.value !== "elsewhere"),
];

export function getSupportArea(areaKey) {
  return FEEDBACK_AREA_OPTIONS.find((area) => area.value === areaKey)
    || SUPPORT_AREAS.find((area) => area.value === areaKey)
    || null;
}

export function originForArea(areaKey) {
  return getSupportArea(areaKey)?.origin === "verse" ? "verse" : "main";
}

export function isVerseArea(areaKey) {
  return originForArea(areaKey) === "verse";
}

// The part a form opened on starts selected only inside a Verse (as "Verse" was before); elsewhere the person picks.
export function defaultAreaForOrigin(originArchitecture) {
  return originArchitecture === "verse" ? "inside_verse" : "";
}

export const FEEDBACK_PLACEHOLDER = "What should we keep, change or add?";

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

// "Messages", or "Inside a Verse / Showcase Verse" when the kind of Verse is known.
export function buildAffectedAreaLabel({ areaKey, verseType }) {
  const area = getSupportArea(areaKey)?.label || "Somewhere in Rora";
  const verse = isVerseArea(areaKey) && verseType ? getSupportOriginLabel("verse", verseType) : "";
  return [area, verse].filter(Boolean).join(" / ");
}

// "Something doesn't work · Messages"
export function buildBugTitle({ areaKey, verseType, category }) {
  return `${getBugCategoryLabel(category)} · ${buildAffectedAreaLabel({ areaKey, verseType })}`;
}

export function formatRatingLabel(value) {
  const rating = Number(value || 0);
  if (!rating) return "0";
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
}

export function feedbackCategoryLabel(category) {
  return FEEDBACK_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || "";
}

// What a note is about: the Verse it was sent from, else the part picked ("Rora in general" by default).
export function feedbackAboutLabel({ areaKey, verseType, verseId, verseName }) {
  if (verseId) return String(verseName || "").trim() || "A Verse";
  if (!areaKey || areaKey === FEEDBACK_GENERAL_AREA) return "Rora in general";
  return buildAffectedAreaLabel({ areaKey, verseType });
}

// "Feedback · Messages · An idea or request · 4 stars"
export function buildFeedbackSubject(form) {
  return [
    "Feedback",
    feedbackAboutLabel(form),
    feedbackCategoryLabel(form.category),
    `${formatRatingLabel(form.rating)} stars`,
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
