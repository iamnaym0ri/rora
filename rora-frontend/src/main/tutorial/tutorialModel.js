// Pure tutorial logic: payload normalisation, the auto-start rule, step
// navigation and checklist summaries. No React, no DOM, no network — the
// contract test runs this file under plain node.

import { TUTORIAL_STEPS, TUTORIAL_CHAPTERS } from "./tutorialStory.js";
import { TUTORIAL_TASKS } from "./tutorialTasks.js";

export const TUTORIAL_STATUS = Object.freeze({
  UNSEEN: "unseen",
  ACTIVE: "active",
  SKIPPED: "skipped",
  COMPLETED: "completed",
});

const STATUS_VALUES = new Set(Object.values(TUTORIAL_STATUS));
const VIEWPORTS = new Set(["desktop", "tablet", "phone"]);

// The tour may open itself only on a Main section route. A profile link, a
// Verse preview reached from an invite, or a share landing is somebody's
// errand; dropping a two-minute tour on top of it would bury the thing they
// came to do. Those people get the tour the next time they reach Main.
const TOUR_LAUNCH_PATH = /^\/main(?:\/(?:feed|messages|verses|overview))?\/?$/i;
// Where the tour begins (utils/mainHome.js MAIN_HOME_PATH; the contract test
// holds the two together).
const TOUR_HOME_PATH = "/main/verses";

export function isTourLaunchPath(pathname = "") {
  return TOUR_LAUNCH_PATH.test(String(pathname || "").trim());
}

function normalizeStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  return STATUS_VALUES.has(status) ? status : null;
}

/**
 * Normalise GET/PATCH /rora/main/onboarding into the shape the client uses.
 *
 * `known` is true only when the server positively described the tutorial. An
 * error, an empty object or an unexpected shape all yield `known: false`,
 * which never auto-starts anything: a tour that opens because a request failed
 * would ambush people who finished it long ago.
 */
/**
 * Does an answer this device remembers still count? `stored` is what it kept:
 * the answer's time in ms (the first builds kept "1", which counts as long
 * ago). A tour offered afresh after the answer (`offeredAt`, server time)
 * outranks it.
 */
export function isRememberedAnswerCurrent(stored, offeredAt) {
  if (stored === null || stored === undefined) return false;
  const offered = Date.parse(String(offeredAt || ""));
  if (!Number.isFinite(offered)) return true;
  const answeredAt = stored === "1" ? 0 : Number(stored);
  return Number.isFinite(answeredAt) && answeredAt >= offered;
}

export function normalizeOnboardingPayload(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const tutorial = source.tutorial && typeof source.tutorial === "object" ? source.tutorial : null;
  const status = normalizeStatus(tutorial?.status);
  const checklist = source.checklist && typeof source.checklist === "object" ? source.checklist : {};
  // The server only reads the first-step facts when something can show them
  // (or when asked with ?include=tasks); an answer without them is not news
  // about the tasks.
  const tasksIncluded = Boolean(source.tasks) && typeof source.tasks === "object";
  const rawTasks = tasksIncluded ? source.tasks : {};

  const tasks = {};
  for (const task of TUTORIAL_TASKS) {
    const entry = rawTasks[task.key];
    // A task the server did not report is "not observed", not "not done".
    // Both render as open, but only an explicit true ever renders as done.
    tasks[task.key] = {
      done: entry?.done === true,
      observed: typeof entry?.done === "boolean",
    };
  }

  return {
    known: status !== null,
    tutorial: {
      status: status || TUTORIAL_STATUS.UNSEEN,
      stepId: typeof tutorial?.stepId === "string" && tutorial.stepId ? tutorial.stepId : null,
      runId: typeof tutorial?.runId === "string" && tutorial.runId ? tutorial.runId : null,
      eligible: tutorial?.eligible === true,
      version: Number.isInteger(tutorial?.version) ? tutorial.version : null,
      // Set when the tour was offered afresh to this (existing) account; an
      // answer this device remembers from before then no longer counts.
      offeredAt: typeof tutorial?.offeredAt === "string" && Number.isFinite(Date.parse(tutorial.offeredAt))
        ? tutorial.offeredAt
        : null,
    },
    checklist: {
      // Switched off by the person in Settings. Nothing else hides the list.
      dismissed: checklist.dismissed === true,
      // Every step done and the last celebration shown: gone for good.
      finished: checklist.finished === true,
      // The steps already celebrated (or done before the list first appeared).
      // null: that baseline has not been taken yet.
      celebrated: Array.isArray(checklist.celebrated)
        ? TUTORIAL_TASKS.map((task) => task.key).filter((key) => checklist.celebrated.includes(key))
        : null,
    },
    tasks,
    tasksIncluded,
  };
}

/** Both lists of celebrated steps as one; null only when neither side has a baseline. */
export function mergeCelebrated(a, b) {
  if (!Array.isArray(a) && !Array.isArray(b)) return null;
  const all = new Set([...(a || []), ...(b || [])]);
  return TUTORIAL_TASKS.map((task) => task.key).filter((key) => all.has(key));
}

/**
 * What the first steps deserve right now, given what the server observed:
 *   baseline  steps to acknowledge silently (done before the list appeared),
 *             or null when the baseline was already taken;
 *   tasks     steps to celebrate, one by one, in the list's order;
 *   final     whether the last bow follows (every step is done). The step
 *             that completed the set is folded into it instead of getting a
 *             toast of its own — one celebration for one moment.
 * Nothing at all until the tour is answered, while the list is switched off,
 * once it has finished, or before any tasks have actually been observed.
 */
export function planCelebrations(data) {
  const nothing = { baseline: null, tasks: [], final: false };
  if (!isChecklistAvailable(data) || data.tasksIncluded !== true) return nothing;
  const done = TUTORIAL_TASKS
    .map((task) => task.key)
    .filter((key) => data.tasks?.[key]?.done === true && data.tasks[key].observed === true);
  const allDone = done.length === TUTORIAL_TASKS.length;
  const celebrated = data.checklist.celebrated;
  if (!Array.isArray(celebrated)) return { baseline: done, tasks: [], final: allDone };
  const fresh = done.filter((key) => !celebrated.includes(key));
  return { baseline: null, tasks: allDone ? fresh.slice(0, -1) : fresh, final: allDone };
}

/** The next step worth offering after a celebration: open, and not blocked. */
export function nextOpenTask(tasks = {}) {
  return summarizeTasks(tasks).items.find((item) => !item.done && !item.blocked) || null;
}

/**
 * Should the tour open by itself right now?
 * Returns "intro" for a first run, "resume" for a tour left part-way through,
 * or null.
 */
export function resolveAutoStart(state, pathname = "") {
  if (!state?.known) return null;
  if (state.tutorial?.eligible !== true) return null;
  if (!isTourLaunchPath(pathname)) return null;
  if (state.tutorial.status === TUTORIAL_STATUS.UNSEEN) return "intro";
  if (state.tutorial.status === TUTORIAL_STATUS.ACTIVE) return "resume";
  return null;
}

/**
 * Where Rora opens for someone who just signed in, or came back:
 *   "hub"      the Verse Hub, when the tour is about to open by itself (it
 *              begins there) — a first visit, or a tour left part-way;
 *   "profile"  the person's own profile, from then on;
 *   null       not known yet (the server has not answered).
 * `answeredHere` is this device's note that the welcome was already answered
 * (tutorialStore.wasAnsweredOnThisDevice): a lost report must not send someone
 * back to the hub for a welcome that will not open.
 */
export function resolveFrontDoor({ loaded = false, data = null, answeredHere = false } = {}) {
  if (!loaded) return null;
  const mode = resolveAutoStart(data, TOUR_HOME_PATH);
  if (mode === "resume") return "hub";
  return mode === "intro" && !answeredHere ? "hub" : "profile";
}

export function normalizeViewport(value) {
  const viewport = String(value || "").trim().toLowerCase();
  return VIEWPORTS.has(viewport) ? viewport : "desktop";
}

/** The steps that apply on this viewport, in story order. */
export function stepsForViewport(viewport, steps = TUTORIAL_STEPS) {
  const mode = normalizeViewport(viewport);
  return steps.filter((step) => !Array.isArray(step.only) || step.only.includes(mode));
}

export function findStepIndex(steps, stepId) {
  if (!stepId) return -1;
  return steps.findIndex((step) => step.id === stepId);
}

/**
 * Where a resumed tour picks up. The intro is skipped on resume — the person
 * already said yes once — and an unknown or retired step id restarts at the
 * first real step rather than failing.
 */
export function resolveResumeIndex(steps, stepId) {
  const index = findStepIndex(steps, stepId);
  const firstStory = steps.findIndex((step) => step.kind !== "intro");
  if (index <= 0) return Math.max(0, firstStory);
  return index;
}

/**
 * Progress for the coach card: which chapter, and the step's place among the
 * story steps (the intro is the cover, not a page, so it is not counted).
 */
export function describeProgress(steps, index, chapters = TUTORIAL_CHAPTERS) {
  const story = steps.filter((step) => step.kind !== "intro");
  const step = steps[index] || null;
  const position = step ? story.indexOf(step) : -1;
  const chapterIndex = step?.chapter ? chapters.findIndex((chapter) => chapter.key === step.chapter) : -1;
  return {
    position: position >= 0 ? position + 1 : 0,
    total: story.length,
    chapterIndex,
    chapterLabel: chapterIndex >= 0 ? chapters[chapterIndex].label : "",
    chapters: chapters.map((chapter, i) => ({
      key: chapter.key,
      label: chapter.label,
      state: chapterIndex < 0 ? "upcoming" : i < chapterIndex ? "done" : i === chapterIndex ? "current" : "upcoming",
    })),
    isFirst: position <= 0,
    isLast: step?.kind === "finale",
  };
}

/** The checklist rows, with done/blocked state and a count. */
export function summarizeTasks(tasks, definitions = TUTORIAL_TASKS) {
  const items = definitions.map((definition) => {
    const done = tasks?.[definition.key]?.done === true;
    const needs = Array.isArray(definition.needs) ? definition.needs : [];
    // `needs` is an any-of list: inviting needs *a* Verse, joined or made.
    const blocked = !done && needs.length > 0 && !needs.some((key) => tasks?.[key]?.done === true);
    return { ...definition, done, blocked };
  });
  const doneCount = items.filter((item) => item.done).length;
  return {
    items,
    doneCount,
    total: items.length,
    allDone: items.length > 0 && doneCount === items.length,
  };
}

/** The tour was answered and the list has not finished: it exists, shown or not. */
export function isChecklistInPlay(state) {
  const status = state?.tutorial?.status;
  const answered = status === TUTORIAL_STATUS.SKIPPED || status === TUTORIAL_STATUS.COMPLETED;
  return Boolean(state?.known) && answered && state.checklist?.finished !== true;
}

/** …and the person has not switched it off in Settings: it is on screen. */
export function isChecklistAvailable(state) {
  return isChecklistInPlay(state) && state.checklist?.dismissed !== true;
}

/** Apply a local transition to a normalised state (optimistic update). */
export function withTutorialStatus(state, status, { stepId = null, runId } = {}) {
  const next = normalizeStatus(status);
  if (!next || !state) return state;
  return {
    ...state,
    known: true,
    tutorial: {
      ...state.tutorial,
      status: next,
      stepId: next === TUTORIAL_STATUS.ACTIVE ? stepId : null,
      runId: runId === undefined ? state.tutorial.runId : runId,
      // Nothing opens by itself once this tab has answered.
      eligible: next === TUTORIAL_STATUS.ACTIVE ? state.tutorial.eligible : false,
    },
  };
}

/**
 * A fresh id for one run of the tour. The server ignores steps tagged with
 * any other run, which is what stops an old tab rewinding a finished tour.
 */
export function createRunId(random = Math.random, now = Date.now) {
  const stamp = Math.floor(now()).toString(36);
  const noise = Math.floor(random() * 36 ** 6).toString(36).padStart(6, "0");
  return `run-${stamp}-${noise}`;
}
