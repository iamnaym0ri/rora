// The tutorial's state lives outside React on purpose.
//
// MainShell is mounted by three different route elements — the Main sections,
// the Verse preview and /profile/:username — so walking from the Overview to
// your Profile unmounts one shell and mounts another. A tour held in component
// state would restart (or vanish) exactly there. This module-level store
// outlives those remounts; each shell's <TutorialHost> just subscribes to it.
//
// The server is the authority for what has been seen and done
// (GET/PATCH /rora/main/onboarding, backend contracts/onboarding.js). Every
// transition here is applied locally first and reported in the background as
// an ACTION tagged with the run it belongs to: a slow or failed write never
// freezes a tour someone is in the middle of, and a stale tab's late report
// cannot rewind a tour that another tab finished.

import axios from "../../axios.jsx";
import { getTutorialHint } from "./tutorialHints.js";
import { TUTORIAL_STEPS } from "./tutorialStory.js";
import { TUTORIAL_TASK_KEYS } from "./tutorialTasks.js";
import {
  TUTORIAL_STATUS,
  createRunId,
  isChecklistAvailable,
  isChecklistInPlay,
  isRememberedAnswerCurrent,
  mergeCelebrated,
  normalizeOnboardingPayload,
  planCelebrations,
  withTutorialStatus,
} from "./tutorialModel.js";

const ONBOARDING_ENDPOINT = "/rora/main/onboarding";
const TASK_REFRESH_MIN_INTERVAL_MS = 4000;
// While the list is switched off in Settings only that switch is worth
// re-reading (it is how the list comes back), and far less often.
const HIDDEN_REFRESH_MIN_INTERVAL_MS = 20000;
// A per-device note that this account already answered the tour, and when.
// It only ever SUPPRESSES the first-run welcome: answers are reported
// fire-and-forget, and when a report is lost (offline, a failed request) the
// server still says "unseen". On this device, at least, that must not reopen
// it. A tour offered afresh since the answer outranks the note.
const ANSWERED_KEY_PREFIX = "rora.tutorial.answered.";

const FIRST_STORY_STEP_ID = TUTORIAL_STEPS.find((step) => step.kind !== "intro").id;

const INITIAL_STATE = Object.freeze({
  userId: null,
  loading: false,
  loaded: false,
  data: normalizeOnboardingPayload(null),
  // The live tour, or null:
  //   { mode: "intro" | "resume" | "replay", stepId, runId }  — the story
  //   { mode: "hint", hintKey }                               — one pointer
  run: null,
  // Whether this session already decided about opening the tour by itself,
  // so dismissing it is final until the next visit.
  autoStartSettled: false,
  checklistOpen: false,
  tasksRefreshedAt: 0,
  // Celebrations waiting their turn, first in line on screen:
  //   { kind: "task", taskKey } — one first step just observed done
  //   { kind: "final" }         — every step done; the list's last bow
  celebrations: Object.freeze([]),
});

let state = INITIAL_STATE;
const listeners = new Set();
let loadToken = 0;
let refreshTimer = null;

function emit() {
  for (const listener of listeners) {
    try { listener(); } catch { /* a subscriber must never break the store */ }
  }
}

function setState(patch) {
  const next = typeof patch === "function" ? patch(state) : { ...state, ...patch };
  if (next === state) return;
  state = next;
  emit();
}

export function subscribeTutorial(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getTutorialState() {
  return state;
}

function logFailure(what, error) {
  if (import.meta.env?.DEV) {
    console.warn(`[tutorial] ${what} failed`, error?.response?.status || error?.message || error);
  }
}

// Fire-and-forget. This tab's local state stays the authority for the rest of
// the visit; folding PATCH answers back in would let overlapping reports land
// out of order and rewind the card on screen.
function report(body) {
  return axios.patch(ONBOARDING_ENDPOINT, body).catch((error) => logFailure(`saving "${body.action}"`, error));
}

function answeredKey(userId) {
  return `${ANSWERED_KEY_PREFIX}${userId}`;
}

/**
 * Did this device already answer the welcome (so it should not open again
 * before the server hears about it)? A tour offered afresh since then
 * (`offeredAt`) outranks the remembered answer.
 */
export function wasAnsweredOnThisDevice(userId, offeredAt = null) {
  try {
    return isRememberedAnswerCurrent(globalThis.localStorage?.getItem(answeredKey(userId)) ?? null, offeredAt);
  } catch {
    return false;
  }
}

function rememberAnswered(userId) {
  try {
    globalThis.localStorage?.setItem(answeredKey(userId), String(Date.now()));
  } catch { /* private mode: the server record still holds */ }
}

/** Load (once per signed-in account) what the server knows about this person. */
export function ensureTutorialLoaded(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id) || id <= 0) return;
  if (state.userId === id && (state.loaded || state.loading)) return;

  const token = ++loadToken;
  state = { ...INITIAL_STATE, userId: id, loading: true };
  emit();

  axios.get(ONBOARDING_ENDPOINT)
    .then((response) => {
      if (token !== loadToken) return;
      setState({
        loading: false,
        loaded: true,
        data: normalizeOnboardingPayload(response?.data),
        tasksRefreshedAt: Date.now(),
      });
      evaluateFirstSteps();
    })
    .catch((error) => {
      if (token !== loadToken) return;
      // Unknown state: the tour stays closed rather than guessing.
      logFailure("loading", error);
      setState({ loading: false, loaded: true, data: normalizeOnboardingPayload(null) });
    });
}

/** Forget everything (sign-out, account switch). */
export function resetTutorial() {
  loadToken += 1;
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (state === INITIAL_STATE) return;
  state = INITIAL_STATE;
  emit();
}

/**
 * Re-read the first steps: what the server has observed, which steps were
 * already celebrated (maybe on another device), and whether the person has
 * the list switched on. Rate-limited: one action often produces several
 * hints (a join fires the hub event, then the window regains focus).
 */
export function refreshTutorialTasks({ force = false } = {}) {
  if (!state.loaded || !state.data.known || !state.userId) return;
  // Nothing to read before the tour is answered or after the list's last bow.
  if (!isChecklistInPlay(state.data)) return;
  const hidden = state.data.checklist.dismissed === true;
  const interval = hidden ? HIDDEN_REFRESH_MIN_INTERVAL_MS : TASK_REFRESH_MIN_INTERVAL_MS;
  const elapsed = Date.now() - state.tasksRefreshedAt;
  if (!force && elapsed < interval) {
    if (!refreshTimer && !hidden) {
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        refreshTutorialTasks({ force: true });
      }, interval - elapsed);
    }
    return;
  }
  const userId = state.userId;
  state = { ...state, tasksRefreshedAt: Date.now() };
  // Ask for the facts explicitly: right after a tour ends the server may not
  // have heard yet that the list is showing, and would otherwise skip them.
  // A hidden list needs no facts, only the switch.
  axios.get(ONBOARDING_ENDPOINT, hidden ? undefined : { params: { include: "tasks" } })
    .then((response) => {
      if (state.userId !== userId) return;
      const server = normalizeOnboardingPayload(response?.data);
      if (!server.known) return;
      // The tour's own status stays whatever this tab last decided, so a
      // refresh that lands mid-tour cannot yank the card away. The list's
      // switch is the server's (Settings wrote it); celebrations and the last
      // bow only ever accumulate, whichever side saw them first.
      setState((current) => ({
        ...current,
        data: {
          ...current.data,
          tasks: server.tasksIncluded ? server.tasks : current.data.tasks,
          tasksIncluded: current.data.tasksIncluded || server.tasksIncluded,
          checklist: {
            dismissed: server.checklist.dismissed,
            finished: current.data.checklist.finished || server.checklist.finished,
            celebrated: mergeCelebrated(current.data.checklist.celebrated, server.checklist.celebrated),
          },
        },
      }));
      evaluateFirstSteps();
    })
    .catch((error) => logFailure("refreshing first steps", error));
}

// ─── Celebrations ───────────────────────────────────────────────────────

/**
 * Compare what is done with what has been celebrated, and line up what is
 * owed. Never during the tour or a hint (it runs again when they end), and
 * never twice for the same step: a step joins the queue once and is
 * acknowledged to the server the moment its celebration is on screen.
 */
function evaluateFirstSteps() {
  if (state.run) return;
  const plan = planCelebrations(state.data);
  if (plan.baseline) {
    // Done before the list ever appeared: acknowledged, not applauded.
    const baseline = plan.baseline;
    setState((current) => ({
      ...current,
      data: { ...current.data, checklist: { ...current.data.checklist, celebrated: baseline } },
    }));
    report({ action: "acknowledge-tasks", taskKeys: baseline });
  }
  const queued = new Set(state.celebrations.map((entry) => (entry.kind === "final" ? "final" : entry.taskKey)));
  const additions = plan.tasks
    .filter((taskKey) => !queued.has(taskKey))
    .map((taskKey) => ({ kind: "task", taskKey }));
  if (plan.final && !queued.has("final")) additions.push({ kind: "final" });
  if (additions.length === 0) return;
  const wasIdle = state.celebrations.length === 0;
  setState((current) => ({ ...current, celebrations: [...current.celebrations, ...additions] }));
  if (wasIdle) acknowledgeCurrentCelebration();
}

// The celebration now on screen counts as seen, so a reload cannot replay it.
function acknowledgeCurrentCelebration() {
  const current = state.celebrations[0];
  if (!current) return;
  if (current.kind === "final") {
    // The list steps aside as its last bow begins.
    setState((previous) => ({
      ...previous,
      checklistOpen: false,
      data: {
        ...previous.data,
        checklist: { ...previous.data.checklist, celebrated: [...TUTORIAL_TASK_KEYS], finished: true },
      },
    }));
    report({ action: "finish-checklist", taskKeys: [...TUTORIAL_TASK_KEYS] });
    return;
  }
  setState((previous) => ({
    ...previous,
    data: {
      ...previous.data,
      checklist: {
        ...previous.data.checklist,
        celebrated: mergeCelebrated(previous.data.checklist.celebrated, [current.taskKey]),
      },
    },
  }));
  report({ action: "acknowledge-tasks", taskKeys: [current.taskKey] });
}

/** Close the celebration on screen; the next one in line (if any) takes over. */
export function dismissCelebration() {
  if (state.celebrations.length === 0) return;
  setState((current) => ({ ...current, celebrations: current.celebrations.slice(1) }));
  acknowledgeCurrentCelebration();
}

/**
 * Decide once per session whether the tour opens by itself: "intro" (a first
 * run), "resume" (left part-way), or null.
 */
export function settleAutoStart(mode = null) {
  if (state.autoStartSettled) return;
  if (mode !== "intro" && mode !== "resume") {
    setState({ autoStartSettled: true });
    return;
  }
  const saved = state.data.tutorial;
  setState({
    autoStartSettled: true,
    run: {
      mode,
      // The welcome card is shown first either way; "resume" swaps its words.
      stepId: TUTORIAL_STEPS[0].id,
      resumeStepId: mode === "resume" ? saved.stepId : null,
      runId: mode === "resume" && saved.runId ? saved.runId : createRunId(),
    },
  });
}

/** "Show me around" / "Continue the tour" on the welcome card. */
export function beginTutorial() {
  const run = state.run;
  if (!run || run.mode === "hint") return;
  const resuming = run.mode === "resume" && Boolean(run.resumeStepId);
  const stepId = resuming ? run.resumeStepId : FIRST_STORY_STEP_ID;
  setState((current) => ({
    ...current,
    run: { ...current.run, stepId, resumeStepId: null },
    data: withTutorialStatus(current.data, TUTORIAL_STATUS.ACTIVE, { stepId, runId: run.runId }),
  }));
  // Resuming continues the recorded run; everything else opens one.
  report(resuming
    ? { action: "step", runId: run.runId, stepId }
    : { action: "start", runId: run.runId, stepId });
}

/** Move the live tour to a step, and remember it so a reload can resume. */
export function goToTutorialStep(stepId) {
  const run = state.run;
  if (!run || run.mode === "hint" || !stepId || run.stepId === stepId) return;
  setState((current) => ({
    ...current,
    run: { ...current.run, stepId },
    data: withTutorialStatus(current.data, TUTORIAL_STATUS.ACTIVE, { stepId }),
  }));
  report({ action: "step", runId: run.runId, stepId });
}

/** Start the tour again from its first chapter — the "Take the tour" entries. */
export function startTutorial() {
  const runId = createRunId();
  setState((current) => ({
    ...current,
    autoStartSettled: true,
    checklistOpen: false,
    run: { mode: "replay", stepId: FIRST_STORY_STEP_ID, runId },
    data: withTutorialStatus(current.data, TUTORIAL_STATUS.ACTIVE, { stepId: FIRST_STORY_STEP_ID, runId }),
  }));
  report({ action: "start", runId, stepId: FIRST_STORY_STEP_ID });
}

function endTour(status) {
  const run = state.run;
  if (!run || run.mode === "hint") return;
  setState((current) => {
    const data = withTutorialStatus(current.data, status);
    return { ...current, run: null, checklistOpen: isChecklistAvailable(data), data };
  });
  rememberAnswered(state.userId);
  report({ action: status === TUTORIAL_STATUS.COMPLETED ? "complete" : "skip", runId: run.runId });
  // Reads the first steps, then lines up anything they are owed.
  refreshTutorialTasks({ force: true });
}

/** Leave the tour. The first-steps list still appears (unless it is switched off). */
export function skipTutorial() {
  endTour(TUTORIAL_STATUS.SKIPPED);
}

/** Finish the tour; the first steps take over. */
export function completeTutorial() {
  endTour(TUTORIAL_STATUS.COMPLETED);
}

/** Open the list, or fold it back into its button. It never goes away this way. */
export function setChecklistOpen(open) {
  const next = Boolean(open);
  if (state.checklistOpen === next) return;
  setState({ checklistOpen: next });
  if (next) refreshTutorialTasks();
}

/**
 * Point at the control a first step needs (tutorialHints.js). Hints are not
 * part of the tour and record nothing: the task itself is what gets observed.
 */
export function showTutorialHint(hintKey) {
  if (!getTutorialHint(hintKey) || (state.run && state.run.mode !== "hint")) return;
  setState({ checklistOpen: false, run: { mode: "hint", hintKey } });
}

export function closeTutorialHint() {
  if (state.run?.mode !== "hint") return;
  setState({ run: null });
  // Anything that finished while the hint was up gets its moment now.
  evaluateFirstSteps();
}
