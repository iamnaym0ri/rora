// Rora Main tutorial — frontend contract (no browser, no network).
//
// Pins the pure pieces (model, placement) and the seams a refactor could
// silently break: every anchor the story or a hint points at must still be
// rendered by some component, every art key must exist, every task action
// must have a handler, and the copy must use the product's own words.
//
// Run: node rora-frontend/src/main/tutorial/__tests__/tutorial.contract.mjs
//      (or `npm run test:onboarding` in backend-logic, which runs both sides)

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { TUTORIAL_CHAPTERS, TUTORIAL_STEPS, listStoryAnchors } from "../tutorialStory.js";
import { FIRST_STEPS_FINALE, TUTORIAL_TASKS } from "../tutorialTasks.js";
import { TUTORIAL_HINTS } from "../tutorialHints.js";
import {
  TUTORIAL_STATUS,
  createRunId,
  describeProgress,
  isChecklistAvailable,
  isRememberedAnswerCurrent,
  isTourLaunchPath,
  mergeCelebrated,
  nextOpenTask,
  normalizeOnboardingPayload,
  planCelebrations,
  resolveAutoStart,
  resolveFrontDoor,
  resolveResumeIndex,
  stepsForViewport,
  summarizeTasks,
  withTutorialStatus,
} from "../tutorialModel.js";
import { SHAPE_PADDING, layoutStep, padHole, phoneFreeBand } from "../tutorialPlacement.js";
import { clampButtonPosition, dockedPosition, panelAnchor, positionFromPoint } from "../tutorialFloat.js";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../../..");
const TUTORIAL_DIR = resolve(here, "..");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, message: error.message });
  }
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "__tests__") continue;
      walk(full, out);
    } else if (/\.(jsx?|mjs)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const read = (file) => readFileSync(file, "utf8");

const payload = (tutorial, extra = {}) => normalizeOnboardingPayload({
  tutorial: { status: "unseen", eligible: true, ...tutorial },
  checklist: { dismissed: false },
  tasks: {},
  ...extra,
});

// ─── The payload and the auto-start rule ─────────────────────────────

check("an empty or failed answer is unknown and never opens the tour", () => {
  for (const raw of [null, undefined, {}, { tutorial: {} }, { tutorial: { status: "weird", eligible: true } }]) {
    const state = normalizeOnboardingPayload(raw);
    assert.equal(state.known, false);
    assert.equal(resolveAutoStart(state, "/main/verses"), null);
  }
});

check("a new account on a Main section gets the welcome; a tour left part-way gets 'resume'", () => {
  assert.equal(resolveAutoStart(payload({}), "/main/verses"), "intro");
  assert.equal(resolveAutoStart(payload({}), "/main/feed"), "intro");
  assert.equal(resolveAutoStart(payload({ status: "active", stepId: "feed", runId: "run-x1234567" }), "/main"), "resume");
});

check("the tour never opens by itself off Main, or for an ineligible or answered account", () => {
  assert.equal(resolveAutoStart(payload({}), "/profile/somebody"), null);
  assert.equal(resolveAutoStart(payload({}), "/main/aesthetics/preview"), null);
  assert.equal(resolveAutoStart(payload({ eligible: false }), "/main/verses"), null);
  assert.equal(resolveAutoStart(payload({ status: "skipped" }), "/main/verses"), null);
  assert.equal(resolveAutoStart(payload({ status: "completed" }), "/main/verses"), null);
});

check("the front door: the hub while the tour is due, the person's own profile from then on", () => {
  const door = (extra, more = {}) => resolveFrontDoor({ loaded: true, data: payload(extra), ...more });
  assert.equal(resolveFrontDoor({ loaded: false, data: payload({}) }), null, "not known yet: wait, do not guess");
  assert.equal(door({}), "hub", "never answered: the tour begins in the Verse Hub");
  assert.equal(door({ status: "active", stepId: "feed", runId: "run-x1234567" }), "hub", "a tour left part-way is picked up there");
  assert.equal(door({ status: "active", stepId: "feed", runId: "run-x1234567" }, { answeredHere: true }), "hub");
  assert.equal(door({ status: "completed" }), "profile");
  assert.equal(door({ status: "skipped" }), "profile", "an answer switches the default for good");
  assert.equal(door({}, { answeredHere: true }), "profile", "answered on this device: no trip to the hub for a welcome that will not open");
  assert.equal(door({ eligible: false }), "profile");
  assert.equal(resolveFrontDoor({ loaded: true, data: normalizeOnboardingPayload(null) }), "profile", "a failed answer opens the usual door");
  // One door for every default entrance, and the model's hub path is the app's.
  const routes = read(join(SRC, "main.jsx"));
  assert.match(routes, /path='\/app' element=\{<Protect><MainFrontDoor \/><\/Protect>\}/);
  assert.equal((routes.match(/<Navigate to="\/app" replace \/>/g) || []).length, 2, "the /main index and the catch-all go through it");
  assert.ok(!/MAIN_HOME_PATH/.test(routes), "no route lands on the hub unconditionally");
  const home = read(join(SRC, "main/utils/mainHome.js")).match(/MAIN_HOME_PATH = "([^"]+)"/)[1];
  assert.ok(read(join(TUTORIAL_DIR, "tutorialModel.js")).includes(`const TOUR_HOME_PATH = "${home}";`));
});

check("launch paths are exactly the Main sections", () => {
  for (const path of ["/main", "/main/", "/main/verses", "/main/feed", "/main/messages", "/main/overview"]) {
    assert.ok(isTourLaunchPath(path), path);
  }
  for (const path of ["/", "/settings", "/verse/aesthetics", "/main/aesthetics/preview", "/join/abc", "/profile/me"]) {
    assert.ok(!isTourLaunchPath(path), path);
  }
});

check("tasks the server did not report render as open, not done", () => {
  const state = normalizeOnboardingPayload({ tutorial: { status: "skipped" }, tasks: { "join-verse": { done: true }, "add-friend": { done: null } } });
  assert.equal(state.tasks["join-verse"].done, true);
  assert.equal(state.tasks["add-friend"].done, false);
  assert.equal(state.tasks["add-friend"].observed, false);
  assert.equal(state.tasks["create-verse"].done, false);
});

check("an answer without tasks is not news about the tasks", () => {
  const withTasks = normalizeOnboardingPayload({ tutorial: { status: "skipped" }, tasks: { "join-verse": { done: true } } });
  const without = normalizeOnboardingPayload({ tutorial: { status: "skipped" }, tasks: null });
  assert.equal(withTasks.tasksIncluded, true);
  assert.equal(without.tasksIncluded, false);
  const store = readFileSync(join(TUTORIAL_DIR, "tutorialStore.js"), "utf8");
  assert.ok(store.includes('params: { include: "tasks" }'), "a refresh must ask for the tasks explicitly");
  assert.ok(store.includes("server.tasksIncluded ? server.tasks : current.data.tasks"), "a refresh must ignore an answer without tasks");
});

check("answering the tour locally closes auto-start for the rest of the visit", () => {
  const answered = withTutorialStatus(payload({}), TUTORIAL_STATUS.SKIPPED);
  assert.equal(answered.tutorial.status, "skipped");
  assert.equal(answered.tutorial.eligible, false);
  assert.equal(resolveAutoStart(answered, "/main/verses"), null);
});

check("a tour offered afresh opens again even where this device answered before", () => {
  const offeredAt = "2026-09-19T12:00:00.000Z";
  const state = normalizeOnboardingPayload({ tutorial: { status: "unseen", eligible: true, offeredAt } });
  assert.equal(state.tutorial.offeredAt, offeredAt);
  assert.equal(resolveAutoStart(state, "/main/verses"), "intro");
  const before = String(Date.parse(offeredAt) - 60_000);
  const after = String(Date.parse(offeredAt) + 60_000);
  assert.equal(isRememberedAnswerCurrent(null, offeredAt), false, "nothing remembered");
  assert.equal(isRememberedAnswerCurrent("1", offeredAt), false, "the first builds' flag predates any offer");
  assert.equal(isRememberedAnswerCurrent(before, offeredAt), false, "answered before the offer");
  assert.equal(isRememberedAnswerCurrent(after, offeredAt), true, "answered the offered tour");
  assert.equal(isRememberedAnswerCurrent("1", null), true, "no offer: any remembered answer holds");
  assert.equal(normalizeOnboardingPayload({ tutorial: { status: "unseen", offeredAt: "soon" } }).tutorial.offeredAt, null);
});

check("the first-steps list appears once the tour is answered, and leaves only two ways", () => {
  assert.equal(isChecklistAvailable(payload({})), false);
  assert.equal(isChecklistAvailable(payload({ status: "skipped" })), true);
  assert.equal(isChecklistAvailable(payload({ status: "completed" })), true);
  // Switched off by the person in Settings…
  assert.equal(isChecklistAvailable(payload({ status: "completed" }, { checklist: { dismissed: true } })), false);
  // …or finished: every step done and the last celebration shown.
  assert.equal(isChecklistAvailable(payload({ status: "completed" }, { checklist: { finished: true } })), false);
  // Closing it is neither: there is no "hide" any more, in the list or the store.
  const list = read(join(TUTORIAL_DIR, "TutorialChecklist.jsx"));
  assert.ok(!/Hide this list/.test(list), "closing folds the list into its button; it does not hide it");
  assert.ok(/Turn off in Settings/.test(list), "the way to switch it off is named");
  const store = read(join(TUTORIAL_DIR, "tutorialStore.js"));
  assert.ok(!/dismiss-checklist/.test(store), "the store no longer hides the list");
  const registry = read(join(SRC, "main/settings/settingsRegistry.js"));
  assert.ok(/key: "showFirstSteps"/.test(registry), "Settings has the switch");
  const host = read(join(TUTORIAL_DIR, "TutorialHost.jsx"));
  assert.ok(host.includes('navigate("/settings?section=platform")'), "…and the list links to it");
});

// ─── Celebrations ────────────────────────────────────────────────────

const answered = (tasks, checklist = {}) => normalizeOnboardingPayload({
  tutorial: { status: "completed", eligible: false },
  checklist: { dismissed: false, finished: false, celebrated: [], ...checklist },
  tasks: Object.fromEntries(TUTORIAL_TASKS.map((task) => [task.key, { done: tasks.includes(task.key) }])),
});
const ALL = TUTORIAL_TASKS.map((task) => task.key);

check("steps done before the list appeared are acknowledged, never applauded", () => {
  const plan = planCelebrations(answered(["join-verse", "setup-profile"], { celebrated: null }));
  assert.deepEqual(plan.baseline, ["join-verse", "setup-profile"]);
  assert.deepEqual(plan.tasks, []);
  assert.equal(plan.final, false);
});

check("a step observed done is celebrated once, in the list's order", () => {
  const plan = planCelebrations(answered(["add-friend", "join-verse", "setup-profile"], { celebrated: ["setup-profile"] }));
  assert.equal(plan.baseline, null);
  assert.deepEqual(plan.tasks, ["join-verse", "add-friend"]);
  assert.equal(plan.final, false);
  assert.deepEqual(planCelebrations(answered(["join-verse"], { celebrated: ["join-verse"] })).tasks, [], "never twice");
});

check("the step that completes the set is folded into the last bow", () => {
  const plan = planCelebrations(answered(ALL, { celebrated: ALL.slice(0, 3) }));
  assert.deepEqual(plan.tasks, [ALL[3]], "the fourth gets its own moment");
  assert.equal(plan.final, true, "the fifth is the final celebration");
  const allAlready = planCelebrations(answered(ALL, { celebrated: null }));
  assert.deepEqual(allAlready.tasks, []);
  assert.equal(allAlready.final, true, "an account with everything done gets the bow, once");
});

check("nothing is celebrated before the tour is answered, while switched off, once finished, or unobserved", () => {
  const none = { baseline: null, tasks: [], final: false };
  assert.deepEqual(planCelebrations(payload({}, { tasks: { "join-verse": { done: true } } })), none);
  assert.deepEqual(planCelebrations(answered(["join-verse"], { dismissed: true })), none);
  assert.deepEqual(planCelebrations(answered(ALL, { finished: true })), none);
  const unobserved = normalizeOnboardingPayload({ tutorial: { status: "completed" }, checklist: { celebrated: [] }, tasks: null });
  assert.deepEqual(planCelebrations(unobserved), none);
});

check("celebrated steps only ever accumulate, whichever side saw them first", () => {
  assert.equal(mergeCelebrated(null, null), null);
  assert.deepEqual(mergeCelebrated(null, []), []);
  assert.deepEqual(mergeCelebrated(["add-friend"], ["join-verse", "nope"]), ["join-verse", "add-friend"]);
});

check("every step says what was done, and the celebration offers the next open one", () => {
  for (const task of TUTORIAL_TASKS) {
    assert.ok(task.doneTitle && task.doneTitle.length <= 48, `${task.key}: doneTitle missing or too long for the card`);
    assert.ok(task.doneBody && task.doneBody.length <= 120, `${task.key}: doneBody missing or too long`);
  }
  assert.ok(FIRST_STEPS_FINALE.title && FIRST_STEPS_FINALE.body.length <= 140);
  assert.equal(nextOpenTask({ "join-verse": { done: true } }).key, "create-verse");
  // Blocked steps are never offered: with nothing joined or made, inviting waits.
  assert.notEqual(nextOpenTask({ "create-verse": { done: false } })?.key, "invite-to-verse");
  assert.equal(nextOpenTask(Object.fromEntries(ALL.map((key) => [key, { done: true }]))), null);
});

check("Rora's confetti is its own: the logo's palette, no library, silent under reduced motion", () => {
  const confetti = read(join(TUTORIAL_DIR, "tutorialConfetti.js"));
  assert.ok(confetti.includes('"#ff4f73"'), "the rose of Rora's calls to action leads the palette");
  assert.ok(!/from "canvas-confetti"|from "react-confetti"/.test(confetti), "no confetti package");
  assert.ok(/prefers-reduced-motion/.test(confetti), "reduced motion means no confetti");
  assert.ok(/pointer-events:none/.test(confetti), "the canvas never takes a click");
  // White pieces vanish on a light page: there they are ink, except over the last bow's dark scrim.
  assert.ok(/--tour-confetti-paper/.test(confetti), "the paper colours come from the celebration's layer");
  const css = read(join(TUTORIAL_DIR, "tutorial.css"));
  assert.match(css, /data-rora-theme="light"\][^{]*\.rora-celebration:not\(\.is-final\)\s*\{[^}]*--tour-confetti-paper:\s*#0b0f19/, "ink on a light page");
  // A phone on its side is 320-390px tall: the last bow has a compact scale, so Finish is never under a scroll.
  const short = css.match(/@media \(max-height: (\d+)px\) \{[\s\S]*?\.rora-celebration-card\.is-final \.rora-tour-logo[\s\S]*?height: (\d+)px/);
  assert.ok(short && Number(short[1]) >= 480 && Number(short[2]) <= 96, "the last bow shrinks on short screens");
  const pkg = JSON.parse(read(join(SRC, "../package.json")));
  assert.ok(!Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some((name) => /confetti/i.test(name)));
});

// ─── The floating button ─────────────────────────────────────────────

const SCREEN = { width: 1440, height: 900 };
const DOCK = { left: 432, top: 814, width: 576, height: 76 };

check("the button starts in the bottom-left corner, above the dock only where they would meet", () => {
  assert.deepEqual(dockedPosition({ size: 56, viewport: SCREEN, dock: DOCK }), { h: "left", v: "bottom", dx: 16, dy: 16 });
  const phone = { width: 390, height: 844 };
  const phoneDock = { left: 26, top: 780, width: 338, height: 58 };
  const start = dockedPosition({ size: 48, inset: 12, viewport: phone, dock: phoneDock });
  assert.equal(start.h, "left");
  assert.ok(phone.height - start.dy <= phoneDock.top - 8, "a phone's dock spans the screen, so the button stands on it");
});

check("it goes where it is dragged, stays on screen, and never covers the dock or a phone's top bar", () => {
  const dropped = positionFromPoint({ left: 1300, top: 40 }, { size: 56, viewport: SCREEN });
  assert.deepEqual(dropped, { h: "right", v: "top", dx: 84, dy: 40 }, "remembered from its nearest corner");
  const offscreen = clampButtonPosition({ h: "right", v: "top", dx: -200, dy: -50 }, { size: 56, viewport: SCREEN });
  assert.ok(offscreen.dx >= 8 && offscreen.dy >= 8);
  const onDock = clampButtonPosition(positionFromPoint({ left: 700, top: 830 }, { size: 56, viewport: SCREEN }), { size: 56, viewport: SCREEN, dock: DOCK });
  assert.ok(SCREEN.height - onDock.dy <= DOCK.top, "dropped on the dock, it settles above it");
  const phone = { width: 390, height: 844 };
  const underBar = clampButtonPosition({ h: "left", v: "top", dx: 20, dy: 10 }, { size: 48, viewport: phone, topbar: { left: 0, top: 0, width: 390, height: 57 } });
  assert.ok(underBar.dy >= 57, "never under the phone's top bar");
});

check("the list opens out of the button's corner, moved in only as far as it needs", () => {
  const corner = panelAnchor({ h: "left", v: "bottom", dx: 16, dy: 16 }, { viewport: SCREEN, width: 360, height: 760, dock: DOCK });
  assert.deepEqual(corner, { h: "left", v: "bottom", dx: 16, dy: 16, floor: 16 }, "clear of the dock on a laptop: stays in its corner");
  const parked = panelAnchor({ h: "right", v: "bottom", dx: 600, dy: 420 }, { viewport: SCREEN, width: 360, height: 760 });
  assert.equal(parked.h, "right");
  assert.ok(parked.dy <= SCREEN.height - 760 - 16, "a button parked mid-screen does not squeeze the list");
  const tablet = { width: 820, height: 1180 };
  const tabletDock = { left: 150, top: 1097, width: 520, height: 68 };
  const lifted = panelAnchor({ h: "left", v: "bottom", dx: 82, dy: 16 }, { viewport: tablet, width: 360, height: 760, dock: tabletDock });
  assert.ok(tablet.height - lifted.dy <= tabletDock.top, "where it would cross the dock it stands on top of it");
});

check("a list hanging from the top never comes down on the dock", () => {
  // The button was dragged up and to the right, far enough in to stand over the dock's end.
  const dragged = { h: "right", v: "top", dx: 114, dy: 300 };
  const tall = panelAnchor(dragged, { viewport: SCREEN, width: 360, height: 760, dock: DOCK });
  assert.equal(tall.v, "top", "it keeps its corner");
  assert.ok(tall.dy + 760 <= DOCK.top, "on a screen with the room it moves up until it ends above the dock");
  assert.ok(SCREEN.height - tall.floor <= DOCK.top, "and may never grow past the dock's top");
  const laptop = { width: 1280, height: 720 };
  const laptopDock = { left: 352, top: 634, width: 576, height: 76 };
  const short = panelAnchor(dragged, { viewport: laptop, width: 360, height: 760, dock: laptopDock });
  assert.equal(short.dy, 16, "too short for that: it goes as high as the list goes");
  assert.ok(laptop.height - short.floor <= laptopDock.top, "and stops above the dock, scrolling inside");
  const clear = panelAnchor({ h: "right", v: "top", dx: 16, dy: 300 }, { viewport: SCREEN, width: 360, height: 760, dock: DOCK });
  assert.equal(clear.floor, 16, "beside the dock it keeps only its own margin");
  const css = readFileSync(new URL("../tutorial.css", import.meta.url), "utf8");
  assert.match(css, /max-height:[^;]*--rora-checklist-room[^;]*--rora-checklist-floor/, "the panel's height honours both ends");
});

check("run ids satisfy the server's pattern", () => {
  const pattern = /^[a-z0-9][a-z0-9-]{7,63}$/i;
  for (let i = 0; i < 50; i += 1) assert.ok(pattern.test(createRunId()), "run id rejected by the server schema");
  assert.equal(createRunId(() => 0, () => 0), "run-0-000000");
});

// ─── The story ───────────────────────────────────────────────────────

const KINDS = new Set(["intro", "moment", "spotlight", "finale"]);
const VIEWPORTS = new Set(["desktop", "tablet", "phone"]);
const SECTIONS = new Set(["verses", "feed", "messages", "overview", "profile"]);
const CHAPTER_KEYS = new Set(TUTORIAL_CHAPTERS.map((chapter) => chapter.key));

check("the story opens with the welcome in the Verse Hub and closes with the finale", () => {
  assert.equal(TUTORIAL_STEPS[0].kind, "intro");
  assert.equal(TUTORIAL_STEPS[0].section, "verses", "the tour starts in the Verse Hub");
  assert.equal(TUTORIAL_STEPS.at(-1).kind, "finale");
  assert.equal(TUTORIAL_STEPS.filter((step) => step.kind === "intro").length, 1);
  assert.equal(TUTORIAL_STEPS.filter((step) => step.kind === "finale").length, 1);
});

check("the story starts at the heart: the first chapter is about Verses", () => {
  const firstStory = TUTORIAL_STEPS.find((step) => step.kind !== "intro");
  assert.equal(firstStory.chapter, "verses");
  assert.equal(firstStory.id, "what-is-a-verse");
});

check("every step is well formed", () => {
  const ids = new Set();
  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.id && !ids.has(step.id), `duplicate or missing id: ${step.id}`);
    ids.add(step.id);
    assert.ok(/^[a-z0-9][a-z0-9-]{0,63}$/.test(step.id), `${step.id}: not a valid server step id`);
    assert.ok(KINDS.has(step.kind), `${step.id}: unknown kind ${step.kind}`);
    assert.ok(SECTIONS.has(step.section), `${step.id}: unknown section ${step.section}`);
    if (step.kind !== "intro") assert.ok(CHAPTER_KEYS.has(step.chapter), `${step.id}: unknown chapter ${step.chapter}`);
    assert.ok(Array.isArray(step.body) && step.body.length > 0, `${step.id}: no body`);
    assert.ok(step.title && step.title.length <= 60, `${step.id}: title missing or too long to read at a glance`);
    if (step.titleWhenUnlit) assert.ok(step.titleWhenUnlit.length <= 60, `${step.id}: unlit title too long`);
    if (step.missingWhen) assert.ok(step.kind === "spotlight" && step.missingWhen.length > 0, `${step.id}: missingWhen belongs to a spotlight`);
    if (step.keep) assert.ok(["start", "end"].includes(step.keep), `${step.id}: keep is "start" or "end"`);
    if (step.place) assert.ok(step.place === "over" && step.kind === "spotlight", `${step.id}: place is "over", on a spotlight`);
    if (step.kind === "spotlight") assert.ok(step.target?.length, `${step.id}: a spotlight needs a target`);
    for (const paragraph of step.body) assert.ok(paragraph.length <= 240, `${step.id}: a paragraph over 240 characters`);
    for (const [viewport, list] of Object.entries(step.targetByViewport || {})) {
      assert.ok(VIEWPORTS.has(viewport), `${step.id}: unknown viewport ${viewport}`);
      assert.ok(Array.isArray(list) && list.length > 0, `${step.id}: empty ${viewport} target`);
    }
    for (const [viewport, body] of Object.entries(step.bodyByViewport || {})) {
      assert.ok(VIEWPORTS.has(viewport), `${step.id}: unknown viewport ${viewport}`);
      assert.ok(Array.isArray(body) && body.length > 0, `${step.id}: empty ${viewport} body`);
      for (const paragraph of body) assert.ok(paragraph.length <= 240, `${step.id} (${viewport}): a paragraph over 240 characters`);
    }
  }
});

check("no step says too much: at most two short paragraphs", () => {
  const copies = [
    ...TUTORIAL_STEPS.flatMap((step) => [[step.id, step.body], ...Object.entries(step.bodyByViewport || {}).map(([viewport, body]) => [`${step.id} (${viewport})`, body])]),
    ...Object.values(TUTORIAL_HINTS).flatMap((hint) => [[hint.id, hint.body], ...Object.entries(hint.bodyByViewport || {}).map(([viewport, body]) => [`${hint.id} (${viewport})`, body])]),
  ];
  for (const [id, body] of copies) {
    assert.ok(body.length <= 2, `${id}: more than two paragraphs`);
    const total = body.reduce((sum, paragraph) => sum + paragraph.length, 0);
    assert.ok(total <= 180, `${id}: ${total} characters is a lecture, not a caption (180 at most)`);
  }
});

check("one named comparison carries the core idea; the rest of the tour describes Rora, not other products", () => {
  const NAMED = /\b(Discord|Reddit|subreddits?|Instagram|TikTok|Twitter|Facebook|WhatsApp|Slack)\b/;
  const copyOf = (step) => [step.title, step.titleWhenUnlit || "", ...step.body, ...Object.values(step.bodyByViewport || {}).flat(), ...(step.bodyWithoutSteps || [])].join(" ");
  const verse = TUTORIAL_STEPS.find((step) => step.id === "what-is-a-verse");
  assert.ok(NAMED.test(verse.body.join(" ")), "the Verse is pinned to something the reader already uses");
  const naming = TUTORIAL_STEPS.filter((step) => NAMED.test(copyOf(step))).map((step) => step.id);
  assert.ok(naming.length <= 2, `other products are named in ${naming.length} steps (${naming.join(", ")}); two at most`);
  const copy = TUTORIAL_STEPS.map(copyOf).join("\n");
  assert.ok(!/\b(passport|keyring|morning paper|architect|city guide|clubhouse|café)\b/i.test(copy), "an image the reader has to decode crept back in");
});

check("a word Rora invented is defined, on the real thing, before anything else uses it", () => {
  const copyOf = (step) => [step.title, step.titleWhenUnlit || "", ...step.body, ...Object.values(step.bodyByViewport || {}).flat()].join(" ");
  const firstMention = TUTORIAL_STEPS.find((step) => /subaccount/i.test(copyOf(step)));
  assert.equal(firstMention.id, "a-profile-for-each-place", "the first step to say 'subaccount' must be the one that explains it");
  assert.equal(firstMention.kind, "spotlight", "…by lighting the person's own");
  assert.deepEqual([...firstMention.target], ["subaccount-identity", "subaccount-card"]);
  assert.ok(/profile/i.test(firstMention.body.join(" ")) && /name, picture and bio/.test(firstMention.body.join(" ")), "it says what one is");
  assert.ok(firstMention.titleWhenUnlit && firstMention.missingWhen?.length, "and still explains it when there is none to light");
  // A placeholder is not a subaccount: with none selected, Overview's panel (desktop) and
  // widget (tablet) carry the empty mark instead, as the phone's empty state does.
  const overview = read(join(SRC, "main/sections/OverviewSection.jsx"));
  const conditional = overview.match(/data-tutorial-anchor=\{selectedSubaccount \? "subaccount-card" : "overview-empty"\}/g) || [];
  assert.equal(conditional.length, 2, "the detail panel and the tablet widget are only a subaccount when one is selected");
  assert.ok(!/data-tutorial-anchor="subaccount-card"/.test(overview), "never unconditionally");
  const why = TUTORIAL_STEPS[TUTORIAL_STEPS.indexOf(firstMention) + 1];
  assert.equal(why.id, "why-subaccounts", "then why one per Verse");
  const verseFirst = TUTORIAL_STEPS.find((step) => step.kind !== "intro");
  assert.equal(verseFirst.title, "This is a Verse");
  // The finale leaves the newcomer able to say what Rora is, and why it is different.
  const finale = TUTORIAL_STEPS.at(-1).body.join(" ");
  assert.ok(/look of their own/.test(finale) && /profile for each/.test(finale) && /one home/.test(finale));
});

check("every chapter has at least one step", () => {
  for (const chapter of TUTORIAL_CHAPTERS) {
    assert.ok(TUTORIAL_STEPS.some((step) => step.chapter === chapter.key), `${chapter.key} is empty`);
  }
});

check("the tour visits every Main section it explains", () => {
  const sections = new Set(TUTORIAL_STEPS.filter((step) => step.kind === "spotlight").map((step) => step.section));
  for (const section of SECTIONS) assert.ok(sections.has(section), `the tour never shows ${section}`);
});

check("the copy uses the product's own words", () => {
  const copy = [
    ...TUTORIAL_STEPS.flatMap((step) => [step.title, step.titleWhenUnlit || "", ...step.body, ...Object.values(step.bodyByViewport || {}).flat()]),
    ...Object.values(TUTORIAL_HINTS).flatMap((hint) => [hint.title, ...hint.body, ...Object.values(hint.bodyByViewport || {}).flat()]),
    ...TUTORIAL_TASKS.flatMap((task) => [task.title, task.body, task.actionLabel, task.needsCopy || ""]),
  ].join("\n");
  assert.ok(!/sub[ -]account/i.test(copy), "the product spells it 'subaccount'");
  assert.ok(!/\bcarr(y|ies|ied)\b/i.test(copy), "never say a member carries content to Main: it arrives by itself");
  assert.ok(!/\bDiscover tab\b/.test(copy), "the phone tab is called Library");
});

check("resuming an unknown step restarts at the first story step", () => {
  const steps = stepsForViewport("desktop");
  assert.equal(steps[resolveResumeIndex(steps, "retired-step")].id, "what-is-a-verse");
  assert.equal(steps[resolveResumeIndex(steps, "feed")].id, "feed");
});

check("progress counts story steps, not the welcome", () => {
  const steps = stepsForViewport("desktop");
  const first = describeProgress(steps, 1);
  assert.equal(first.position, 1);
  assert.equal(first.total, steps.length - 1);
  assert.equal(first.isFirst, true);
  assert.equal(first.chapterLabel, "Verses");
  const last = describeProgress(steps, steps.length - 1);
  assert.equal(last.isLast, true);
  assert.equal(last.chapters.every((chapter) => chapter.state !== "upcoming"), true);
});

// ─── Anchors: every target is rendered somewhere ─────────────────────

const componentFiles = walk(SRC).filter((file) => !file.startsWith(TUTORIAL_DIR));
const renderingSources = componentFiles
  .map((file) => ({ file, source: read(file) }))
  .filter(({ source }) => source.includes("data-tutorial-anchor") || source.includes("data-tutorial-group") || source.includes("TUTORIAL_ANCHORS"));

function anchorIsRendered(name) {
  if (name.startsWith("nav-")) {
    const shell = read(join(SRC, "main/MainShell.jsx"));
    const navBlock = shell.slice(shell.indexOf("const NAV_ITEMS = ["), shell.indexOf("];", shell.indexOf("const NAV_ITEMS = [")));
    return shell.includes("data-tutorial-anchor={`nav-${item.key}`}")
      && navBlock.includes(`key: "${name.slice(4)}"`);
  }
  return renderingSources.some(({ source }) => source.includes(`"${name}"`));
}

check("every anchor the story and the hints point at is rendered by a component", () => {
  const names = new Set(listStoryAnchors());
  for (const hint of Object.values(TUTORIAL_HINTS)) for (const name of hint.target || []) names.add(name);
  const missing = [...names].filter((name) => !anchorIsRendered(name));
  assert.deepEqual(missing, [], `anchors nobody renders (the spotlight would silently become a centred card): ${missing.join(", ")}`);
});

check("every rendered anchor is one the tutorial knows (no strays)", () => {
  const known = new Set(listStoryAnchors());
  for (const hint of Object.values(TUTORIAL_HINTS)) for (const name of hint.target || []) known.add(name);
  const strays = [];
  for (const { file, source } of renderingSources) {
    for (const match of source.matchAll(/data-tutorial-(?:anchor|group)="([a-z-]+)"/g)) {
      if (!known.has(match[1])) strays.push(`${relative(SRC, file)}: ${match[1]}`);
    }
  }
  assert.deepEqual(strays, []);
});

// ─── The look is Rora's own ──────────────────────────────────────────

const css = read(join(TUTORIAL_DIR, "tutorial.css"));

check("the tour draws nothing of its own: its one image is Rora's original logo", () => {
  const art = read(join(TUTORIAL_DIR, "TutorialArt.jsx"));
  assert.ok(/import roraLogo from "\.\.\/\.\.\/assets\/RoraSM\.png";/.test(art), "the logo must be the original file (assets/RoraSM.png)");
  const signIn = read(join(SRC, "pages/auth/AuthShell.jsx"));
  assert.ok(signIn.includes("assets/RoraSM.png"), "…the same file the sign-in page shows");
  assert.ok(!/from "lucide-react"/.test(art), "no pictograms assembled into illustrations");
  assert.ok(!/<svg/.test(art), "no hand-drawn diagrams");
  for (const step of TUTORIAL_STEPS) {
    if (step.art) assert.equal(step.art, "logo", `${step.id}: the only art is the logo`);
    if (step.art) assert.ok(step.kind === "intro" || step.kind === "finale", `${step.id}: the logo opens and closes the story, nothing else`);
  }
});

check("nothing is bold: emphasis comes from the display face", () => {
  const weights = [...css.matchAll(/font-weight:\s*(\d+)/g)].map((match) => Number(match[1]));
  assert.ok(weights.length > 0);
  assert.ok(Math.max(...weights) <= 500, `a font-weight of ${Math.max(...weights)} crept in (500 at most)`);
  assert.ok(!/font-weight:\s*bold/.test(css));
  assert.ok(/--tour-display:\s*"Cormorant Garamond"/.test(css), "titles are set in the landing page's display face");
  const title = css.slice(css.indexOf(".rora-tour .rora-tour-card__title {"));
  assert.ok(/font-family:\s*var\(--tour-display\)/.test(title.slice(0, title.indexOf("}"))), "the card title uses the display face");
  const index = read(join(SRC, "../index.html"));
  assert.ok(index.includes('href="/fonts/rora-fonts.css"'), "index.html loads the self-hosted font sheet");
  const fonts = read(join(SRC, "../public/fonts/rora-fonts.css"));
  assert.match(fonts, /font-family:\s*'Cormorant Garamond'/, "the self-hosted sheet declares the display face");
});

check("the highlight is one line with a glow: nothing stacked on the hole", () => {
  assert.ok(!/rora-tour__hole::(after|before)/.test(css), "no second ring on a pseudo-element");
  const hole = css.slice(css.indexOf(".rora-tour .rora-tour__hole {"));
  const rule = hole.slice(0, hole.indexOf("}"));
  assert.ok(!/animation:/.test(rule), "the light does not pulse");
  const shadow = rule.slice(rule.indexOf("box-shadow:"), rule.indexOf(";", rule.indexOf("box-shadow:")));
  assert.equal(shadow.split(/,(?![^(]*\))/).length, 3, "three layers exactly: the line, the glow, the dim");
  assert.ok(/border-radius:\s*var\(--tour-hole-r/.test(rule), "the light takes the target's own corners");
});

check("the light traces a shaped target and squares the corners it was cut at", () => {
  const viewport = { width: 1440, height: 900 };
  const pill = padHole({ left: 100, top: 100, width: 160, height: 40, radii: [20, 20, 20, 20] }, viewport);
  assert.equal(pill.left, 100 - SHAPE_PADDING);
  assert.equal(pill.width, 160 + SHAPE_PADDING * 2);
  assert.deepEqual(pill.radii, [20, 20, 20, 20].map((radius) => radius + SHAPE_PADDING), "same corners, standing the same distance out");
  const region = padHole({ left: 100, top: 100, width: 600, height: 400, radii: null }, viewport);
  assert.ok(region.left < 100 - SHAPE_PADDING, "a shapeless region gets more room");
  assert.ok(region.radii.every((radius) => radius >= 12), "…and soft corners");
  const cut = padHole({ left: 20, top: 90, width: 900, height: 810, radii: [18, 18, 18, 18], cut: { bottom: true } }, viewport);
  assert.ok(cut.radii[2] <= 6 && cut.radii[3] <= 6, "corners on the edge the viewport cut are nearly square");
  assert.ok(cut.radii[0] > 6 && cut.radii[1] > 6, "the others keep the target's shape");
});

check("a whole page is lit entire, never sliced: the card floats over its corner", () => {
  const desktop = { width: 1440, height: 900 };
  // Overview: the stats row, the orbit and the side panel, measured as one.
  const page = { left: 22, top: 101, width: 1396, height: 704, radii: null, spilled: true };
  const card = { width: 452, height: 300 };
  const placed = layoutStep({ target: page, card, viewport: desktop, place: "over" });
  assert.equal(placed.fit, "over");
  assert.deepEqual(
    { left: placed.hole.left, top: placed.hole.top, width: placed.hole.width, height: placed.hole.height },
    (({ left, top, width, height }) => ({ left, top, width, height }))(padHole(page, desktop)),
    "the light is the whole page, not the part the card leaves",
  );
  assert.ok(placed.left + placed.width <= placed.hole.left + placed.hole.width, "the card stays inside the page…");
  assert.ok(placed.top + card.height <= placed.hole.top + placed.hole.height, "…in its bottom-right corner");
  assert.ok(placed.left > desktop.width / 2 && placed.top > desktop.height / 3);
  const phone = layoutStep({ target: { left: 8, top: 58, width: 374, height: 710, radii: null, spilled: true }, card: { width: 366, height: 280 }, viewport: { width: 390, height: 844 }, phone: true, place: "over" });
  assert.equal(phone.placement, "dock-bottom");
  assert.equal(phone.fit, "over");
  assert.ok(phone.hole.height > 700, "a phone keeps the whole page lit too");
  const overview = TUTORIAL_STEPS.find((step) => step.id === "overview");
  assert.equal(overview.place, "over", "Overview is lit whole");
  assert.deepEqual([...overview.target], ["overview-page", "nav-overview"]);
  assert.equal(overview.targetByViewport, undefined, "…on every device");
});

check("a Verse card too big to show whole keeps its signed end lit", () => {
  const tablet = { width: 820, height: 1180 };
  const hero = { left: 64, top: 232, width: 692, height: 706, radii: [18, 18, 18, 18] };
  const card = { width: 452, height: 302 };
  const kept = layoutStep({ target: hero, card, viewport: tablet, keep: "end" });
  assert.equal(kept.placement, "top", "the coach card goes above");
  assert.equal(kept.fit, "clipped");
  assert.equal(Math.round(kept.hole.top + kept.hole.height), hero.top + hero.height + SHAPE_PADDING, "the card's bottom edge (its name, its Enter) stays in the light");
  const list = layoutStep({ target: hero, card, viewport: tablet });
  assert.equal(list.placement, "bottom", "a list keeps its start instead");
  const phone = { width: 320, height: 568 };
  const docked = layoutStep({ target: { left: 12, top: 185, width: 296, height: 330, radii: [16, 16, 16, 16] }, card: { width: 296, height: 250 }, viewport: phone, phone: true, keep: "end" });
  assert.equal(docked.placement, "dock-top");
});

// ─── Art, tasks, hints ───────────────────────────────────────────────

check("every art key a step names exists", () => {
  const art = read(join(TUTORIAL_DIR, "TutorialArt.jsx"));
  const block = art.slice(art.indexOf("const ART = {"), art.indexOf("};", art.indexOf("const ART = {")));
  for (const step of TUTORIAL_STEPS) {
    if (step.art) assert.ok(new RegExp(`\\b${step.art}:`).test(block), `${step.id}: art '${step.art}' is not defined`);
  }
});

check("every first step opens the real thing, not a page to go looking on", () => {
  const host = read(join(TUTORIAL_DIR, "TutorialHost.jsx"));
  for (const task of TUTORIAL_TASKS) {
    assert.ok(host.includes(`case "${task.action}":`), `task ${task.key}: no handler for '${task.action}'`);
  }
  // Each deep link has a sender in the host and a receiver in the section.
  const LINKS = [
    ["openVerseLibrary", "main/MainContext.jsx"],
    ["openVerseCreator", "main/sections/VersesSection.jsx"],
    ["openVerseInvite", "main/sections/OverviewSection.jsx"],
    ["openProfileEditor", "main/sections/ProfileSection.jsx"],
  ];
  for (const [token, file] of LINKS) {
    assert.ok(host.includes(token), `the host never sends ${token}`);
    assert.ok(read(join(SRC, file)).includes(`location.state?.${token}`), `${file} never receives ${token}`);
  }
  assert.ok(host.includes("MAIN_SEARCH_FOCUS_EVENT"), "Find people puts the cursor in the people search");
  // The one pointer left is asked for by Overview when it cannot open an invite.
  assert.deepEqual(Object.keys(TUTORIAL_HINTS), ["invite"]);
  assert.ok(read(join(SRC, "main/sections/OverviewSection.jsx")).includes('requestFirstStepHint("invite")'));
  assert.ok(host.includes("FIRST_STEPS_HINT_EVENT"), "…and the host listens");
});

check("the surfaces where a step gets done say so, so the celebration is immediate", () => {
  for (const file of ["main/MainShell.jsx", "main/sections/ProfileSection.jsx", "main/sections/OverviewSection.jsx"]) {
    assert.ok(read(join(SRC, file)).includes("announceFirstStepProgress()"), `${file} never announces progress`);
  }
  const host = read(join(TUTORIAL_DIR, "TutorialHost.jsx"));
  assert.ok(host.includes("FIRST_STEPS_REFRESH_EVENT"), "the host listens for it");
});

check("a task that needs another only names tasks that exist", () => {
  const keys = new Set(TUTORIAL_TASKS.map((task) => task.key));
  for (const task of TUTORIAL_TASKS) {
    for (const need of task.needs || []) assert.ok(keys.has(need), `${task.key} needs unknown task ${need}`);
    if (task.needs) assert.ok(task.needsCopy, `${task.key}: a blocked task must say what to do first`);
  }
});

check("inviting is blocked until there is a Verse to invite into", () => {
  const blocked = summarizeTasks({}).items.find((item) => item.key === "invite-to-verse");
  assert.equal(blocked.blocked, true);
  const joined = summarizeTasks({ "join-verse": { done: true } }).items.find((item) => item.key === "invite-to-verse");
  assert.equal(joined.blocked, false);
  const made = summarizeTasks({ "create-verse": { done: true } }).items.find((item) => item.key === "invite-to-verse");
  assert.equal(made.blocked, false);
  const all = summarizeTasks(Object.fromEntries(TUTORIAL_TASKS.map((task) => [task.key, { done: true }])));
  assert.equal(all.allDone, true);
  assert.equal(all.doneCount, TUTORIAL_TASKS.length);
});

// ─── Placement ───────────────────────────────────────────────────────

const VIEWPORT = { width: 1440, height: 900 };
const CARD = { width: 392, height: 240 };
const PHONE = { width: 390, height: 844 };
const PHONE_CARD = { width: 366, height: 320 };

function covers(placed, card) {
  if (!placed.hole) return false;
  const box = { left: placed.left, top: placed.top, width: placed.width, height: card.height };
  const hole = placed.hole;
  return box.left < hole.left + hole.width && box.left + box.width > hole.left
    && box.top < hole.top + hole.height && box.top + box.height > hole.top;
}

check("the card sits below a target near the top", () => {
  const placed = layoutStep({ target: { left: 600, top: 80, width: 200, height: 48 }, card: CARD, viewport: VIEWPORT });
  assert.equal(placed.placement, "bottom");
  assert.equal(placed.fit, "whole");
  assert.ok(!covers(placed, CARD), "the card must not cover the target");
});

check("the card sits above a target near the bottom (the dock)", () => {
  const placed = layoutStep({ target: { left: 640, top: 820, width: 60, height: 60 }, card: CARD, viewport: VIEWPORT });
  assert.equal(placed.placement, "top");
  assert.ok(!covers(placed, CARD), "the card must not cover the target");
});

check("the card is laid out at the width it was given, never a measured leftover", () => {
  const wide = layoutStep({ target: null, card: { width: 468, height: 300 }, viewport: VIEWPORT });
  const plain = layoutStep({ target: null, card: CARD, viewport: VIEWPORT });
  assert.equal(wide.width, 468);
  assert.equal(plain.width, 392);
  const narrow = layoutStep({ target: null, card: CARD, viewport: { width: 360, height: 700 } });
  assert.equal(narrow.width, 328, "a card never runs past the screen's margins");
});

check("a whole column gets the card under it and the light ends before the card", () => {
  const target = { left: 20, top: 90, width: 1400, height: 800 };
  const placed = layoutStep({ target, card: CARD, viewport: VIEWPORT });
  assert.equal(placed.fit, "clipped");
  assert.equal(placed.placement, "bottom");
  assert.ok(!covers(placed, CARD), "the lit part must end before the card");
  assert.equal(placed.hole.top, padHole(target, VIEWPORT).top, "the start of the column stays lit");
});

check("a tall column on a short screen puts the card beside the lit part", () => {
  const short = { width: 844, height: 390 };
  const target = { left: 170, top: 90, width: 500, height: 300 };
  const placed = layoutStep({ target, card: { width: 392, height: 250 }, viewport: short });
  assert.equal(placed.fit, "clipped");
  assert.ok(["left", "right"].includes(placed.placement), placed.placement);
  assert.ok(!covers(placed, { height: 250 }));
});

check("no target means a centred card", () => {
  const placed = layoutStep({ target: null, card: CARD, viewport: VIEWPORT });
  assert.equal(placed.placement, "center");
  assert.equal(placed.hole, null);
  assert.equal(placed.left, Math.round((VIEWPORT.width - CARD.width) / 2));
});

check("on a phone the card docks at the bottom, or at the top for a target down low", () => {
  const high = layoutStep({ target: { left: 300, top: 70, width: 40, height: 40 }, card: PHONE_CARD, viewport: PHONE, phone: true });
  const low = layoutStep({ target: { left: 170, top: 780, width: 50, height: 50 }, card: PHONE_CARD, viewport: PHONE, phone: true });
  assert.equal(high.placement, "dock-bottom");
  assert.equal(low.placement, "dock-top");
  assert.ok(!covers(high, PHONE_CARD) && !covers(low, PHONE_CARD));
  assert.equal(layoutStep({ target: null, card: PHONE_CARD, viewport: PHONE, phone: true }).placement, "dock-bottom");
});

check("on a phone a whole list stays lit down to a gap before the card", () => {
  const placed = layoutStep({ target: { left: 12, top: 58, width: 366, height: 720 }, card: PHONE_CARD, viewport: PHONE, phone: true });
  assert.equal(placed.placement, "dock-bottom");
  assert.equal(placed.fit, "clipped");
  assert.ok(!covers(placed, PHONE_CARD));
  const band = phoneFreeBand({ card: PHONE_CARD, viewport: PHONE, edge: "bottom" });
  assert.equal(placed.hole.top + placed.hole.height, band.bottom);
});

check("the phone's free strip counts the home-indicator inset", () => {
  const plain = phoneFreeBand({ card: PHONE_CARD, viewport: PHONE, edge: "bottom" });
  const inset = phoneFreeBand({ card: PHONE_CARD, viewport: PHONE, edge: "bottom", insets: { bottom: 34 } });
  assert.equal(plain.bottom - inset.bottom, 34);
  const docked = layoutStep({ target: null, card: PHONE_CARD, viewport: PHONE, phone: true, insets: { bottom: 34 } });
  assert.equal(docked.top + PHONE_CARD.height, PHONE.height - 12 - 34);
});

check("a target that fits nowhere is reported as covered, never silently", () => {
  const placed = layoutStep({ target: { left: 20, top: 400, width: 350, height: 60 }, card: { width: 366, height: 700 }, viewport: PHONE, phone: true });
  assert.equal(placed.fit, "covered");
});

check("the highlight never spills outside the viewport", () => {
  const hole = padHole({ left: -30, top: -30, width: 3000, height: 3000 }, VIEWPORT);
  assert.ok(hole.left >= 0 && hole.top >= 0);
  assert.ok(hole.left + hole.width <= VIEWPORT.width && hole.top + hole.height <= VIEWPORT.height);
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
