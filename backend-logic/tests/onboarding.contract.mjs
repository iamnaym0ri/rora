/**
 * Onboarding contract (no DB) — the Rora Main tutorial.
 *
 * Pins the decisions in roraArch/contracts/onboarding.js and the seams that
 * keep them true: the record is service-owned (a settings PATCH cannot rewind
 * it), writes go through the optimistic save, the task vocabulary matches the
 * frontend's, and the starter Verse never counts as "joined".
 *
 * Run: node tests/onboarding.contract.mjs   (npm run test:onboarding)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ONBOARDING_ACTIONS,
  ONBOARDING_TASK_KEYS,
  STARTER_VERSE_KEYS,
  TUTORIAL_AUTO_START_SINCE,
  applyTutorialAction,
  buildOnboardingPayload,
  deriveTaskState,
  hasJoinedVerse,
  isProfileCustomized,
  isTutorialEligible,
  normalizeTutorialRecord,
  offerTutorialRecord,
  readShowFirstSteps,
  resolveAutoStartSince,
  shouldObserveTasks,
} from "../roraArch/contracts/onboarding.js";
import {
  buildDefaults,
  getServiceOwnedKeys,
  validatePatch,
} from "../roraArch/contracts/mainSettingsSchema.js";
import { onboardingUpdateSchema } from "../roraArch/schemas/onboardingSchema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, message: error.message });
  }
}

const T0 = new Date("2026-09-20T10:00:00.000Z");
const T1 = new Date("2026-09-20T10:05:00.000Z");
const RUN_A = "run-aaaa1111";
const RUN_B = "run-bbbb2222";

// ─── Lifecycle ───────────────────────────────────────────────────────

// Most checks only care about the resulting record.
const next = (record, input, at = T0) => applyTutorialAction(record, input, at).record;

check("an unanswered record normalises to status null, checklist shown", () => {
  const record = normalizeTutorialRecord(undefined);
  assert.equal(record.status, null);
  assert.equal(record.runId, null);
  assert.equal(record.checklistDismissed, false);
  assert.equal(normalizeTutorialRecord({ status: "bogus" }).status, null);
});

check("start opens a run at a step", () => {
  const started = next(null, { action: "start", runId: RUN_A, stepId: "what-is-a-verse" });
  assert.equal(started.status, "active");
  assert.equal(started.runId, RUN_A);
  assert.equal(started.stepId, "what-is-a-verse");
  assert.equal(started.startedAt, T0.toISOString());
  assert.equal(started.finishedAt, null);
});

check("a step from the current run moves the tour; a repeat writes nothing", () => {
  const started = next(null, { action: "start", runId: RUN_A, stepId: "what-is-a-verse" });
  const moved = next(started, { action: "step", runId: RUN_A, stepId: "feed" }, T1);
  assert.equal(moved.stepId, "feed");
  const again = applyTutorialAction(moved, { action: "step", runId: RUN_A, stepId: "feed" }, T1);
  assert.equal(again.changed, false, "a repeated step must not be written again");
  assert.deepEqual(again.record, moved);
});

check("a stale tab cannot rewind a finished tour", () => {
  const started = next(null, { action: "start", runId: RUN_A, stepId: "what-is-a-verse" });
  const done = next(started, { action: "complete", runId: RUN_A }, T1);
  assert.equal(done.status, "completed");
  const staleStep = applyTutorialAction(done, { action: "step", runId: RUN_A, stepId: "overview" }, T1);
  assert.equal(staleStep.changed, false, "a step after completion must be ignored");
  assert.equal(staleStep.record.status, "completed");
  const staleSkip = applyTutorialAction(done, { action: "skip", runId: RUN_A }, T1);
  assert.equal(staleSkip.changed, false);
  assert.equal(staleSkip.record.status, "completed", "completed is never downgraded to skipped");
});

check("a step tagged with another run is ignored", () => {
  const started = next(null, { action: "start", runId: RUN_A, stepId: "what-is-a-verse" });
  const other = applyTutorialAction(started, { action: "step", runId: RUN_B, stepId: "feed" }, T1);
  assert.equal(other.changed, false);
  assert.equal(other.record.stepId, "what-is-a-verse");
});

check("skipping from the welcome card records a skip", () => {
  const skipped = next(null, { action: "skip", runId: RUN_A });
  assert.equal(skipped.status, "skipped");
  assert.equal(skipped.finishedAt, T0.toISOString());
});

check("replay: an explicit start after finishing opens a new run", () => {
  const skipped = next(null, { action: "skip", runId: RUN_A });
  const replay = next(skipped, { action: "start", runId: RUN_B, stepId: "what-is-a-verse" }, T1);
  assert.equal(replay.status, "active");
  assert.equal(replay.runId, RUN_B);
  assert.equal(replay.finishedAt, null);
});

check("finishing brings a hidden first-steps list back", () => {
  const started = next(null, { action: "start", runId: RUN_A, stepId: "feed" });
  const hidden = next(started, { action: "dismiss-checklist" });
  assert.equal(hidden.checklistDismissed, true);
  const done = next(hidden, { action: "complete", runId: RUN_A }, T1);
  assert.equal(done.checklistDismissed, false);
});

check("checklist dismissal is idempotent both ways", () => {
  const base = { status: "skipped", runId: RUN_A };
  assert.equal(applyTutorialAction(base, { action: "restore-checklist" }).changed, false);
  const hidden = next(base, { action: "dismiss-checklist" });
  assert.equal(applyTutorialAction(hidden, { action: "dismiss-checklist" }, T1).changed, false);
});

check("an unknown or malformed action changes nothing", () => {
  const base = { status: "active", runId: RUN_A, stepId: "feed" };
  assert.equal(applyTutorialAction(base, { action: "delete-everything" }).changed, false);
  assert.equal(applyTutorialAction(base, { action: "start", runId: "x", stepId: "feed" }).changed, false);
});

// ─── Who sees it by itself ───────────────────────────────────────────

const SINCE = new Date(TUTORIAL_AUTO_START_SINCE);

check("a new account with no answer is eligible; an older one is not", () => {
  assert.equal(isTutorialEligible(null, "2026-09-19T08:00:00.000Z", SINCE), true);
  assert.equal(isTutorialEligible(null, "2026-01-02T08:00:00.000Z", SINCE), false);
});

check("a tour left part-way is offered again, whoever started it", () => {
  const active = { status: "active", runId: RUN_A, stepId: "feed" };
  assert.equal(isTutorialEligible(active, "2025-01-01T00:00:00.000Z", SINCE), true);
});

check("an answered tour never opens by itself again", () => {
  assert.equal(isTutorialEligible({ status: "skipped" }, "2026-09-19T08:00:00.000Z", SINCE), false);
  assert.equal(isTutorialEligible({ status: "completed" }, "2026-09-19T08:00:00.000Z", SINCE), false);
});

check("an unknown creation date fails closed", () => {
  assert.equal(isTutorialEligible(null, null, SINCE), false);
  assert.equal(isTutorialEligible(null, "not a date", SINCE), false);
});

check("an account the tour is offered to afresh gets the new-account welcome", () => {
  const finished = next(next(null, { action: "start", runId: RUN_A, stepId: "feed" }), { action: "complete", runId: RUN_A });
  const dismissed = next(finished, { action: "dismiss-checklist" });
  const offered = offerTutorialRecord(dismissed, T1);
  assert.equal(offered.status, null);
  assert.equal(offered.runId, null);
  assert.equal(offered.stepId, null);
  assert.equal(offered.checklistDismissed, false, "the first steps come back too");
  assert.equal(offered.offeredAt, T1.toISOString());
  assert.equal(isTutorialEligible(offered, "2025-01-01T00:00:00.000Z", SINCE), true, "however old the account");
  const payload = buildOnboardingPayload({ record: offered, eligible: true });
  assert.equal(payload.tutorial.status, "unseen");
  assert.equal(payload.tutorial.offeredAt, T1.toISOString(), "the client compares it with its own answer");
});

check("answering an offered tour closes it again, keeping when it was offered", () => {
  const offered = offerTutorialRecord(null, T0);
  const skipped = next(offered, { action: "skip", runId: RUN_B }, T1);
  assert.equal(skipped.status, "skipped");
  assert.equal(skipped.offeredAt, T0.toISOString());
  assert.equal(isTutorialEligible(skipped, "2025-01-01T00:00:00.000Z", SINCE), false);
});

check("every key the record can hold is declared in the settings shape", () => {
  const schema = read("backend-logic/roraArch/contracts/mainSettingsSchema.js");
  const start = schema.indexOf("tutorial: {");
  const block = schema.slice(start, schema.indexOf("},\n    },\n  },", start));
  for (const key of Object.keys(offerTutorialRecord(null, T0))) {
    assert.ok(new RegExp(`\\b${key}: \\{`).test(block), `tutorial.${key} is missing from mainSettingsSchema's shape`);
  }
});

check("the auto-start date can be moved by environment, and ignores garbage", () => {
  assert.equal(resolveAutoStartSince({}).toISOString(), TUTORIAL_AUTO_START_SINCE);
  assert.equal(resolveAutoStartSince({ RORA_TUTORIAL_AUTO_START_SINCE: "2020-01-01" }).getUTCFullYear(), 2020);
  assert.equal(resolveAutoStartSince({ RORA_TUTORIAL_AUTO_START_SINCE: "soon" }).toISOString(), TUTORIAL_AUTO_START_SINCE);
});

// ─── First steps ─────────────────────────────────────────────────────

check("a failed read stays 'not measured', never a confident false", () => {
  const tasks = deriveTaskState({ ownsVerse: null, hasFriend: false, sentFriendRequest: null });
  assert.equal(tasks["create-verse"].done, null);
  assert.equal(tasks["add-friend"].done, null, "false + unknown is unknown");
  assert.equal(deriveTaskState({ hasFriend: false, sentFriendRequest: true })["add-friend"].done, true);
  assert.equal(deriveTaskState({ sentInvite: false, sharedReferral: false })["invite-to-verse"].done, false);
});

check("the task map carries exactly the declared keys", () => {
  assert.deepEqual(Object.keys(deriveTaskState({})).sort(), [...ONBOARDING_TASK_KEYS].sort());
});

const PREDEFINED = new Set(["aesthetics", "tech", "anime", "car"]);

check("the starter Verse a new account is placed in does not count as joining", () => {
  const joined = hasJoinedVerse({
    userId: 7,
    memberships: [{ verse: { status: "active", owner_user_id: 1, is_predefined: true, template_key: "aesthetics" } }],
    subaccounts: [{ versetype: "aesthetics" }],
    predefinedKeys: PREDEFINED,
  });
  assert.equal(joined, false);
});

check("your own Verse does not count as joining; somebody else's does", () => {
  const own = { verse: { status: "active", owner_user_id: 7, is_predefined: false, template_key: "aesthetic_club" } };
  const theirs = { verse: { status: "active", owner_user_id: 9, is_predefined: false, template_key: "aesthetic_club" } };
  assert.equal(hasJoinedVerse({ userId: 7, memberships: [own], subaccounts: [], predefinedKeys: PREDEFINED }), false);
  assert.equal(hasJoinedVerse({ userId: 7, memberships: [own, theirs], subaccounts: [], predefinedKeys: PREDEFINED }), true);
});

check("a founder Verse joined only through a subaccount counts", () => {
  assert.equal(hasJoinedVerse({ userId: 7, memberships: [], subaccounts: [{ versetype: "tech" }], predefinedKeys: PREDEFINED }), true);
  // A self-verse template key is not a founder Verse.
  assert.equal(hasJoinedVerse({ userId: 7, memberships: [], subaccounts: [{ versetype: "aesthetic_club" }], predefinedKeys: PREDEFINED }), false);
});

check("an archived Verse you joined does not count", () => {
  const archived = { verse: { status: "archived", owner_user_id: 9, is_predefined: false, template_key: "reader" } };
  assert.equal(hasJoinedVerse({ userId: 7, memberships: [archived], subaccounts: [], predefinedKeys: PREDEFINED }), false);
});

check("when neither join read answered, joining is not measured", () => {
  assert.equal(hasJoinedVerse({ userId: 7, memberships: undefined, subaccounts: undefined, predefinedKeys: null }), null);
});

check("the enforced default picture and the placeholder bio are not 'set up'", () => {
  const DEFAULT = "https://example.test/default.jpg";
  assert.equal(isProfileCustomized({ profile_picture: DEFAULT, bio: "Add Bio" }, DEFAULT), false);
  assert.equal(isProfileCustomized({ profile_picture: DEFAULT, bio: "" }, DEFAULT), false);
  assert.equal(isProfileCustomized({ profile_picture: "https://cdn.test/me.jpg", bio: "" }, DEFAULT), true);
  assert.equal(isProfileCustomized({ profile_picture: DEFAULT, bio: "I take photos." }, DEFAULT), true);
  assert.equal(isProfileCustomized(null, DEFAULT), false);
});

check("the ten fact reads run only when something can show them", () => {
  // Most existing accounts: never took the tour, not eligible → no facts.
  assert.equal(shouldObserveTasks(null, false), false);
  // A tour about to open, or left part-way.
  assert.equal(shouldObserveTasks(null, true), true);
  assert.equal(shouldObserveTasks({ status: "active", runId: RUN_A, stepId: "feed" }, false), true);
  // An answered tour with its list in play; not once the list has taken its
  // last bow, and not while the person has it switched off in Settings.
  assert.equal(shouldObserveTasks({ status: "completed" }, false), true);
  assert.equal(shouldObserveTasks({ status: "completed", checklistFinishedAt: T0.toISOString() }, false), false);
  assert.equal(shouldObserveTasks({ status: "skipped" }, false, false, false), false);
  // The old per-record "hidden" flag no longer hides anything.
  assert.equal(shouldObserveTasks({ status: "skipped", checklistDismissed: true }, false), true);
  // The client showing the list can always ask.
  assert.equal(shouldObserveTasks({ status: "skipped" }, false, true, false), true);
  const service = read("backend-logic/roraArch/services/onboardingService.js");
  assert.ok(/include \|\| ""\) === "tasks"/.test(service), "the GET must honour ?include=tasks");
});

check("the payload says 'unseen' for an unanswered record and omits tasks on writes", () => {
  const body = buildOnboardingPayload({ record: null, eligible: true });
  assert.equal(body.tutorial.status, "unseen");
  assert.equal(body.tutorial.eligible, true);
  assert.equal(body.tasks, undefined);
  assert.deepEqual(body.checklist, { dismissed: false, finished: false, celebrated: null });
});

// ─── The first steps: celebrated once, gone only when done ───────────

const ALL_TASKS = [...ONBOARDING_TASK_KEYS];

check("the baseline is taken once, even when nothing is done yet", () => {
  assert.equal(normalizeTutorialRecord({ status: "completed" }).celebrated, null, "no baseline yet");
  const baseline = applyTutorialAction({ status: "completed" }, { action: "acknowledge-tasks", taskKeys: [] }, T0);
  assert.equal(baseline.changed, true);
  assert.deepEqual(baseline.record.celebrated, [], "an empty list still takes the baseline");
  const again = applyTutorialAction(baseline.record, { action: "acknowledge-tasks", taskKeys: [] }, T1);
  assert.equal(again.changed, false, "a repeat writes nothing");
});

check("acknowledging a step is a union: never twice, never an unknown step", () => {
  let record = next({ status: "completed", celebrated: [] }, { action: "acknowledge-tasks", taskKeys: ["add-friend"] });
  record = next(record, { action: "acknowledge-tasks", taskKeys: ["add-friend", "join-verse", "make-coffee"] });
  assert.deepEqual(record.celebrated, ["join-verse", "add-friend"], "kept in the list's own order");
  assert.equal(applyTutorialAction(record, { action: "acknowledge-tasks", taskKeys: ["join-verse"] }, T1).changed, false);
  assert.deepEqual(normalizeTutorialRecord({ celebrated: ["nope", "join-verse", "join-verse"] }).celebrated, ["join-verse"]);
});

check("the list takes its last bow only when every step has been acknowledged", () => {
  const early = applyTutorialAction({ status: "completed", celebrated: ["join-verse"] }, { action: "finish-checklist" }, T0);
  assert.equal(early.changed, false, "a confused client cannot make an unfinished list vanish");
  const done = applyTutorialAction(
    { status: "completed", celebrated: ["join-verse", "create-verse", "add-friend"] },
    { action: "finish-checklist", taskKeys: ["invite-to-verse", "setup-profile"] },
    T1,
  );
  assert.equal(done.changed, true);
  assert.equal(done.record.checklistFinishedAt, T1.toISOString());
  assert.deepEqual(done.record.celebrated, ALL_TASKS);
  assert.equal(applyTutorialAction(done.record, { action: "finish-checklist", taskKeys: ALL_TASKS }, T0).changed, false, "forever means once");
  assert.equal(buildOnboardingPayload({ record: done.record }).checklist.finished, true);
});

check("only the person's own setting hides an unfinished list", () => {
  assert.equal(readShowFirstSteps({}), true);
  assert.equal(readShowFirstSteps({ platform: { showFirstSteps: true } }), true);
  assert.equal(readShowFirstSteps({ platform: { showFirstSteps: false } }), false);
  assert.equal(buildOnboardingPayload({ record: { status: "completed" }, showFirstSteps: false }).checklist.dismissed, true);
  // The flag older builds wrote is kept but no longer read.
  assert.equal(buildOnboardingPayload({ record: { status: "completed", checklistDismissed: true } }).checklist.dismissed, false);
  assert.equal(buildDefaults().platform.showFirstSteps, true);
  assert.equal(validatePatch("platform", { showFirstSteps: false }).valid, true, "it is the person's to change");
  const service = read("backend-logic/roraArch/services/onboardingService.js");
  assert.ok(service.includes("readShowFirstSteps(row?.settings)"), "the GET must read the setting");
  assert.ok(service.includes("showFirstSteps = readShowFirstSteps(stored)"), "…and so must the PATCH answer");
});

check("a fresh offer starts the first steps over; celebrateDone opens them with an empty baseline", () => {
  const finished = { status: "completed", celebrated: ALL_TASKS, checklistFinishedAt: T0.toISOString() };
  const offered = offerTutorialRecord(finished, T1);
  assert.equal(offered.celebrated, null, "steps already done are acknowledged silently next time");
  assert.equal(offered.checklistFinishedAt, null);
  const preview = offerTutorialRecord(finished, T1, { celebrateDone: true });
  assert.deepEqual(preview.celebrated, [], "every finished step will be celebrated");
});

// ─── Request body ────────────────────────────────────────────────────

check("the PATCH body is strict and tied to a run", () => {
  assert.ok(onboardingUpdateSchema.safeParse({ action: "start", runId: RUN_A, stepId: "feed" }).success);
  assert.ok(onboardingUpdateSchema.safeParse({ action: "dismiss-checklist" }).success, "older builds still send it");
  assert.ok(onboardingUpdateSchema.safeParse({ action: "acknowledge-tasks", taskKeys: [] }).success);
  assert.ok(onboardingUpdateSchema.safeParse({ action: "acknowledge-tasks", taskKeys: ["join-verse"] }).success);
  assert.ok(!onboardingUpdateSchema.safeParse({ action: "acknowledge-tasks" }).success, "acknowledging needs the steps");
  assert.ok(!onboardingUpdateSchema.safeParse({ action: "acknowledge-tasks", taskKeys: ["make-coffee"] }).success, "unknown steps are refused");
  assert.ok(onboardingUpdateSchema.safeParse({ action: "finish-checklist", taskKeys: ["join-verse"] }).success);
  assert.ok(!onboardingUpdateSchema.safeParse({ action: "skip" }).success, "skip needs a run id");
  assert.ok(!onboardingUpdateSchema.safeParse({ action: "step", runId: RUN_A }).success, "step needs a step id");
  assert.ok(!onboardingUpdateSchema.safeParse({ action: "complete", runId: RUN_A, status: "completed" }).success, "unknown keys are refused");
  assert.deepEqual([...ONBOARDING_ACTIONS].sort(), ["acknowledge-tasks", "complete", "dismiss-checklist", "finish-checklist", "restore-checklist", "skip", "start", "step"]);
});

// ─── Seams ───────────────────────────────────────────────────────────

check("the record is service-owned: a plain settings PATCH is refused", () => {
  assert.ok(getServiceOwnedKeys().includes("onboarding.tutorial"));
  const attempt = validatePatch("onboarding", { tutorial: { status: "completed" } });
  assert.equal(attempt.valid, false);
  assert.equal(buildDefaults().onboarding.tutorial, null);
});

check("the service writes only through the conflict-safe settings update", () => {
  const service = read("backend-logic/roraArch/services/onboardingService.js");
  assert.ok(service.includes("settingsModel.updateSettingsDocument("), "must use the shared optimistic update");
  assert.ok(!service.includes("upsertSettingsRow("), "an unguarded whole-document write can lose other saves");
  assert.ok(/code === "40001"/.test(service), "a conflict that outlasts the retries must answer 409, not 500");
});

check("both routes are registered and the PATCH is validated", () => {
  const controller = read("backend-logic/roraArch/mainController.js");
  assert.ok(controller.includes('router.get("/onboarding", requireAuth, onboarding.getOnboarding)'));
  assert.ok(/router\.patch\("\/onboarding", requireAuth,[^\n]*validate\(onboardingUpdateSchema\)/.test(controller));
});

check("the task vocabulary matches the frontend's first-steps list", () => {
  const source = read("rora-frontend/src/main/tutorial/tutorialTasks.js");
  const keys = [...source.matchAll(/\n\s+key: "([a-z-]+)",/g)].map((match) => match[1]);
  assert.deepEqual(keys, [...ONBOARDING_TASK_KEYS]);
});

check("the starter Verse keys match the signup bootstrap's", () => {
  const source = read("backend-logic/roraArch/services/starterVerseService.js");
  const match = source.match(/STARTER_VERSE_KEYS = new Set\(\[([^\]]*)\]\)/);
  assert.ok(match, "starterVerseService no longer declares STARTER_VERSE_KEYS");
  const keys = [...match[1].matchAll(/"([a-z_]+)"/g)].map((entry) => entry[1]);
  assert.deepEqual(keys.sort(), [...STARTER_VERSE_KEYS].sort());
});

// ─────────────────────────────────────────────────────────────────────

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  PASS  ${result.name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${result.name}\n        ${result.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed > 0 ? 1 : 0);
