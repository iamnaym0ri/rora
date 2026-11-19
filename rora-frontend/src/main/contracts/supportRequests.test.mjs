// Release 2.2.19k (owner, 19 Nov: R1–R3): Report a bug and Send feedback in plain words, with the parts of Rora named
// as the app names them; each still sends the request the server reads today, with values it already accepts.
// Run: node --test src/main/contracts/supportRequests.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_BUG_CATEGORIES, ALL_FEEDBACK_CATEGORIES } from "../../../../backend-logic/moderationArch/shared/contracts.js";
import {
  FEEDBACK_AREA_OPTIONS,
  FEEDBACK_CATEGORY_OPTIONS,
  FREQUENCY_OPTIONS,
  IMPACT_OPTIONS,
  SUPPORT_AREAS,
  SUPPORT_LIMITS,
  getBugCategoryOptions,
} from "../support/supportConfig.js";
import {
  SUPPORT_ENDPOINTS,
  bugReportProblem,
  buildBugReportRequest,
  buildFeedbackRequest,
  feedbackProblem,
  sendSupportRequest,
} from "../support/supportRequests.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const bugSchema = read("../../../../backend-logic/roraArch/schemas/bugReportSchema.js");
const feedbackSchema = read("../../../../backend-logic/roraArch/schemas/feedbackSchema.js");

const context = { route: "/main/:slug", viewport: "390x844", pointer: "touch", browser: "Chrome 130", platform: "Android", capturedAt: "2026-11-19T12:00:00.000Z" };
const bug = {
  areaKey: "calls", verseType: "", category: "dm_failure", impact: "workaround", frequency: "sometimes",
  description: "  The call rang but never connected.  ", stepsToReproduce: "1. Open a DM\n2. Tap the call button",
};

test("every kind a person can pick is a value the server accepts today", () => {
  for (const origin of ["main", "verse"]) {
    for (const option of getBugCategoryOptions(origin)) {
      assert.ok(ALL_BUG_CATEGORIES.includes(option.value), `${option.label} → ${option.value}`);
      assert.ok(option.label && option.hint, "each kind has plain words and a hint");
    }
  }
  for (const option of FEEDBACK_CATEGORY_OPTIONS) assert.ok(ALL_FEEDBACK_CATEGORIES.includes(option.value), option.value);
  for (const option of IMPACT_OPTIONS) assert.match(bugSchema, new RegExp(`"${option.value}"`));
  for (const option of FREQUENCY_OPTIONS) assert.match(bugSchema, new RegExp(`"${option.value}"`));
  assert.ok(!getBugCategoryOptions("verse").some((option) => option.value === "authentication_issue"), "inside a Verse you are signed in");
});

test("the parts of Rora use today's names and map to an origin the server accepts", () => {
  const labels = SUPPORT_AREAS.map((area) => area.label);
  for (const name of ["Joined Feed", "Verse Hub", "Inside a Verse", "Creating a Verse", "Command Panel", "Messages", "Calls", "Notifications and inbox", "Signing in or signing up", "Settings"]) {
    assert.ok(labels.includes(name), name);
  }
  for (const area of [...SUPPORT_AREAS, ...FEEDBACK_AREA_OPTIONS]) assert.ok(["main", "verse"].includes(area.origin), area.value);
  assert.match(bugSchema, /origin_architecture: z\s*\.enum\(\["main", "verse"\]\)/);
  assert.match(feedbackSchema, /origin_architecture: z\s*\.enum\(\["main", "verse"\]\)/);
});

test("a bug report is sent as the server reads it", () => {
  const { url, body } = buildBugReportRequest(bug, context);
  assert.equal(url, "/rora/main/moderation/bug-report");
  assert.equal(body.title, "Messages or calls aren't working · Calls");
  assert.equal(body.category, "dm_failure");
  assert.equal(body.affected_area, "Calls");
  assert.equal(body.origin_architecture, "main");
  assert.equal(body.verse_type, undefined);
  assert.equal(body.impact, "workaround");
  assert.equal(body.frequency, "sometimes");
  assert.equal(body.steps_to_reproduce, "1. Open a DM\n2. Tap the call button");
  assert.deepEqual(body.client_context, context);
  assert.match(body.description, /^The call rang but never connected\.\n\nWhere: Calls\n\nImpact: I found a way around it · Sometimes\n\nContext: \/main\/:slug · 390x844 touch · Chrome 130 · Android\n\nSteps to reproduce:\n1\. Open a DM/);
  // Every key is one the schema declares (z.object strips the rest), and client_context keeps to its strict keys.
  for (const key of Object.keys(body)) assert.match(bugSchema, new RegExp(`\\b${key}:`), key);
  for (const key of Object.keys(body.client_context)) assert.match(bugSchema, new RegExp(`\\b${key}: z`), key);
});

test("inside a Verse the report says so, and names the kind of Verse when it is known", () => {
  const { body } = buildBugReportRequest({ ...bug, areaKey: "inside_verse", verseType: "showcase", category: "feature_broken" }, null);
  assert.equal(body.origin_architecture, "verse");
  assert.equal(body.verse_type, "showcase");
  assert.equal(body.affected_area, "Inside a Verse / Showcase Verse");
  assert.equal(body.client_context, undefined);
  const commandPanel = buildBugReportRequest({ ...bug, areaKey: "command_panel", verseType: "" }).body;
  assert.equal(commandPanel.origin_architecture, "verse");
  assert.equal(commandPanel.verse_type, undefined, "the kind of Verse is optional");
});

test("nothing sent passes the server's limits, whatever is typed", () => {
  const long = "x".repeat(9000);
  const { body } = buildBugReportRequest({ ...bug, description: long, stepsToReproduce: long }, context);
  assert.ok(body.title.length <= SUPPORT_LIMITS.title);
  assert.ok(body.description.length <= SUPPORT_LIMITS.description);
  assert.ok(body.steps_to_reproduce.length <= SUPPORT_LIMITS.steps);
  assert.ok(body.affected_area.length <= SUPPORT_LIMITS.affectedArea);
  const feedback = buildFeedbackRequest({ areaKey: "general", category: "other", body: long, rating: 3, verseName: "v".repeat(400), verseId: 9 }).body;
  assert.ok(feedback.subject.length <= SUPPORT_LIMITS.subject);
  assert.ok(feedback.body.length <= SUPPORT_LIMITS.body);
});

test("feedback is sent as the server reads it", () => {
  const general = buildFeedbackRequest({ areaKey: "general", verseType: "", verseId: null, verseName: "", category: "feature_request", body: " Voice notes please ", rating: 4 });
  assert.equal(general.url, "/rora/main/moderation/feedback");
  assert.deepEqual(general.body, {
    category: "feature_request",
    subject: "Feedback · Rora in general · An idea or request · 4 stars",
    body: "About: Rora in general\nKind: An idea or request\nRating: 4/5\n\nVoice notes please",
    origin_architecture: "main",
    verse_type: undefined,
    verse_id: undefined,
  });
  const fromVerse = buildFeedbackRequest({ areaKey: "inside_verse", verseType: "reader", verseId: 318, verseName: "Miss.3thereal", category: "praise", body: "Love it", rating: 5 }).body;
  assert.equal(fromVerse.origin_architecture, "verse");
  assert.equal(fromVerse.verse_id, 318);
  assert.equal(fromVerse.verse_type, "reader");
  assert.match(fromVerse.subject, /^Feedback · Miss\.3thereal · Something I like · 5 stars$/);
  for (const key of Object.keys(general.body)) assert.match(feedbackSchema, new RegExp(`\\b${key}:`), key);
});

test("what is still missing is said plainly before anything is sent", () => {
  assert.equal(bugReportProblem({}), "Pick where it happened first.");
  assert.equal(bugReportProblem({ areaKey: "messages" }), "Pick what went wrong first.");
  assert.equal(bugReportProblem({ areaKey: "messages", category: "feature_broken", description: "   " }), "Tell us what happened first.");
  assert.equal(bugReportProblem(bug), "");
  assert.equal(feedbackProblem({}), "Pick what kind of feedback this is first.");
  assert.equal(feedbackProblem({ category: "praise" }), "Write a short note first.");
  assert.equal(feedbackProblem({ category: "praise", body: "Nice" }), "Add a rating first.");
  assert.equal(feedbackProblem({ category: "praise", body: "Nice", rating: 5 }), "");
});

test("sending posts the built request with credentials; a refusal reaches the form", async () => {
  const calls = [];
  const post = async (...args) => { calls.push(args); return { status: 201, data: { reportId: 1 } }; };
  const request = buildBugReportRequest(bug, context);
  assert.deepEqual(await sendSupportRequest(request, post), { status: 201, data: { reportId: 1 } });
  assert.deepEqual(calls, [[SUPPORT_ENDPOINTS.bugReport, request.body, { withCredentials: true }]]);
  const refused = Object.assign(new Error("400"), { response: { status: 400, data: { code: "validation_error", message: "Describe what happened." } } });
  await assert.rejects(sendSupportRequest(request, async () => { throw refused; }), refused);
});

test("the forms show problems and refusals as 5-second Rora toasts, and Settings opens the same forms", () => {
  const provider = read("../support/MainSupportContext.jsx");
  assert.doesNotMatch(provider, /toast\.error\(/, "no 4-second toast.error left in the support forms");
  assert.match(provider, /showErrorToast\(problem, SUPPORT_TOAST_ID\)/);
  assert.match(provider, /showErrorToast\(feedbackSendError\(error\), SUPPORT_TOAST_ID\)/);
  assert.match(read("../../platform/ErrorToast.jsx"), /export const ERROR_TOAST_MS = 5_000;/);
  const settings = read("../settings/components/SettingsSupportSection.jsx");
  assert.match(settings, /<MainSupportProvider activeSection="settings" rail=\{false\}>/);
  assert.match(settings, /openBugReport\("main"\)/);
  assert.match(settings, /openFeedback\("main"\)/);
  assert.doesNotMatch(settings, /integration_failure|edge_case|axios/, "the older Settings-only forms are gone");
});
