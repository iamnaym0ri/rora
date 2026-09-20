import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router";
import { VERSE_HUB_CHANGED } from "../../api/verseHubInvalidation.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import { useMain } from "../useMain.js";
import TutorialCelebration from "./TutorialCelebration.jsx";
import TutorialChecklist from "./TutorialChecklist.jsx";
import TutorialLayer from "./TutorialLayer.jsx";
import { getTutorialHint } from "./tutorialHints.js";
import { TUTORIAL_TASKS } from "./tutorialTasks.js";
import { FIRST_STEPS_HINT_EVENT, FIRST_STEPS_REFRESH_EVENT, MAIN_SEARCH_FOCUS_EVENT } from "./tutorialEvents.js";
import {
  describeProgress,
  findStepIndex,
  isChecklistAvailable,
  isTourLaunchPath,
  nextOpenTask,
  resolveAutoStart,
  resolveResumeIndex,
  stepsForViewport,
  summarizeTasks,
} from "./tutorialModel.js";
import {
  beginTutorial,
  closeTutorialHint,
  completeTutorial,
  dismissCelebration,
  ensureTutorialLoaded,
  getTutorialState,
  goToTutorialStep,
  refreshTutorialTasks,
  resetTutorial,
  setChecklistOpen,
  settleAutoStart,
  showTutorialHint,
  skipTutorial,
  startTutorial,
  subscribeTutorial,
  wasAnsweredOnThisDevice,
} from "./tutorialStore.js";
import "./tutorial.css";

// MainShell imports the search event from here.
export { MAIN_SEARCH_FOCUS_EVENT };

function useMediaQuery(query) {
  const read = () => (
    typeof window !== "undefined" && typeof window.matchMedia === "function" && query
      ? window.matchMedia(query).matches
      : false
  );
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function" || !query) return undefined;
    const list = window.matchMedia(query);
    const sync = () => setMatches(list.matches);
    sync();
    list.addEventListener("change", sync);
    return () => list.removeEventListener("change", sync);
  }, [query]);
  return matches;
}

function normalizeName(value) {
  return String(value || "").replace(/^@/, "").trim().toLowerCase();
}

/**
 * Is the section a step needs already on screen? Read from the URL alone:
 * MainContext copies the section out of the URL one render later, and asking
 * it would re-issue a navigation that is already under way. The Profile step
 * means YOUR profile — standing on somebody else's does not count.
 */
function isSectionOnScreen(section, { pathname, username }) {
  if (!section) return true;
  const path = String(pathname || "");
  if (section === "profile") {
    const match = path.match(/^\/profile\/([^/?#]+)/i);
    return Boolean(match) && normalizeName(decodeURIComponent(match[1])) === normalizeName(username);
  }
  // Exact: sections have no sub-routes, and `/main/<slug>/preview` is a Verse
  // preview even when the Verse is called "feed".
  return new RegExp(`^/main/${section}/?$`, "i").test(path);
}

/**
 * The tutorial's presence in one MainShell: loads what the server knows,
 * opens the tour for new accounts, keeps the section each step needs on
 * screen, and renders the tour layer or the first-steps list. State lives in
 * tutorialStore.js, so a shell remount (Main → Profile) continues seamlessly.
 */
export default function TutorialHost() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    openOwnProfile,
    verseBrowseMode,
    setVerseBrowseMode,
  } = useMain();
  const { isPhone } = useMobileViewport();
  const isTablet = useMediaQuery(MAIN_TABLET_MEDIA_QUERY);
  const viewport = isPhone ? "phone" : isTablet ? "tablet" : "desktop";
  const tutorial = useSyncExternalStore(subscribeTutorial, getTutorialState, getTutorialState);
  const userId = Number(user?.id) || null;
  const username = user?.username || "";

  useEffect(() => {
    if (userId) ensureTutorialLoaded(userId);
    else resetTutorial();
  }, [userId]);

  // Decide, once per visit, whether the tour opens by itself — but only once
  // the person is actually on a Main section. Someone who arrived on a
  // profile link or a Verse preview is mid-errand; the decision waits until
  // they reach Main (where the tour then starts, in the Verse Hub).
  useEffect(() => {
    if (!userId || !tutorial.loaded || tutorial.autoStartSettled || tutorial.userId !== userId) return;
    if (!isTourLaunchPath(location.pathname)) return;
    let mode = resolveAutoStart(tutorial.data, location.pathname);
    if (mode === "intro" && wasAnsweredOnThisDevice(userId, tutorial.data.tutorial.offeredAt)) mode = null;
    settleAutoStart(mode);
  }, [location.pathname, tutorial.autoStartSettled, tutorial.data, tutorial.loaded, tutorial.userId, userId]);

  const steps = useMemo(() => stepsForViewport(viewport), [viewport]);
  const run = tutorial.run;
  const hint = run?.mode === "hint" ? getTutorialHint(run.hintKey) : null;
  const stepIndex = run && !hint ? findStepIndex(steps, run.stepId) : -1;
  const step = hint || (stepIndex >= 0 ? steps[stepIndex] : null);

  // A saved step this viewport does not have (or a retired one) restarts at
  // the nearest sensible place instead of leaving an empty layer.
  useEffect(() => {
    if (!run || hint || stepIndex >= 0) return;
    const fallback = steps[resolveResumeIndex(steps, run.stepId)];
    if (fallback) goToTutorialStep(fallback.id);
  }, [hint, run, stepIndex, steps]);

  // Keep the section the step talks about on screen. The tour's own moves
  // REPLACE the history entry: they are the tour's navigation, not the
  // person's, and Back after the finale should not replay the whole route.
  // A hint was asked for, so it moves like any other tap.
  const needsSection = step?.section || null;
  const sectionOnScreen = isSectionOnScreen(needsSection, { pathname: location.pathname, username });
  const tourMove = Boolean(run) && !hint;
  useEffect(() => {
    if (!step || !needsSection || sectionOnScreen) return;
    if (needsSection === "profile") {
      if (username) navigate(`/profile/${encodeURIComponent(username)}`, { replace: tourMove });
      else void openOwnProfile();
      return;
    }
    navigate(`/main/${needsSection}`, {
      replace: tourMove,
      state: needsSection === "verses" ? { openVerseHub: true } : undefined,
    });
  }, [navigate, needsSection, openOwnProfile, sectionOnScreen, step, tourMove, username]);

  // The hub chapter describes the hub itself; the Library is a mode of it.
  useEffect(() => {
    if (step && needsSection === "verses" && sectionOnScreen && verseBrowseMode) setVerseBrowseMode(false);
  }, [needsSection, sectionOnScreen, setVerseBrowseMode, step, verseBrowseMode]);

  // Coming back to Main (from Settings, say) with the list switched off: read
  // the switch straight away, so turning it back on shows at once. It is one
  // cheap read; a list that is showing keeps to its own pace below.
  useEffect(() => {
    if (getTutorialState().data.checklist.dismissed) refreshTutorialTasks({ force: true });
  }, []);

  // First steps tick themselves: re-read them whenever something that could
  // complete one may have happened.
  useEffect(() => {
    refreshTutorialTasks();
  }, [location.pathname]);
  useEffect(() => {
    const refresh = () => refreshTutorialTasks();
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshTutorialTasks();
    };
    const refreshNow = () => refreshTutorialTasks({ force: true });
    const onHint = (event) => showTutorialHint(String(event?.detail || ""));
    window.addEventListener(VERSE_HUB_CHANGED, refresh);
    window.addEventListener(FIRST_STEPS_REFRESH_EVENT, refreshNow);
    window.addEventListener(FIRST_STEPS_HINT_EVENT, onHint);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(VERSE_HUB_CHANGED, refresh);
      window.removeEventListener(FIRST_STEPS_REFRESH_EVENT, refreshNow);
      window.removeEventListener(FIRST_STEPS_HINT_EVENT, onHint);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // The people search lives in the shell's top bar, and only searches people
  // outside the Verse Hub: "Find people" goes to the Feed first, then puts the
  // cursor in it.
  const searchPendingRef = useRef(false);
  useEffect(() => {
    if (!searchPendingRef.current || !/^\/main\/feed\/?$/i.test(location.pathname)) return undefined;
    searchPendingRef.current = false;
    // After the section has mounted its search scope.
    const timer = window.setTimeout(() => window.dispatchEvent(new Event(MAIN_SEARCH_FOCUS_EVENT)), 260);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  const progress = useMemo(() => (
    step && !hint ? describeProgress(steps, stepIndex) : null
  ), [hint, step, stepIndex, steps]);

  const handleNext = useCallback(() => {
    const nextStep = steps[stepIndex + 1];
    if (nextStep) goToTutorialStep(nextStep.id);
    else completeTutorial();
  }, [stepIndex, steps]);

  const handleBack = useCallback(() => {
    const previous = steps[stepIndex - 1];
    if (previous && previous.kind !== "intro") goToTutorialStep(previous.id);
  }, [stepIndex, steps]);

  // Every first step opens the real thing, not a page to go looking on.
  const runTaskAction = useCallback((task) => {
    setChecklistOpen(false);
    switch (task.action) {
      case "open-library":
        navigate("/main/verses", { state: { openVerseLibrary: true } });
        break;
      case "create-verse":
        navigate("/main/verses", { state: { openVerseCreator: Date.now() } });
        break;
      case "find-people":
        if (/^\/main\/feed\/?$/i.test(location.pathname)) {
          window.dispatchEvent(new Event(MAIN_SEARCH_FOCUS_EVENT));
        } else {
          searchPendingRef.current = true;
          navigate("/main/feed");
        }
        break;
      case "invite":
        // Overview opens the invite (or share) sheet for the Verse on screen,
        // or asks for the pointer (FIRST_STEPS_HINT_EVENT) when it cannot.
        navigate("/main/overview", { state: { openVerseInvite: Date.now() } });
        break;
      case "open-profile":
        if (username) navigate(`/profile/${encodeURIComponent(username)}`, { state: { openProfileEditor: Date.now() } });
        else void openOwnProfile();
        break;
      default:
        break;
    }
  }, [location.pathname, navigate, openOwnProfile, username]);

  const summary = useMemo(() => summarizeTasks(tutorial.data.tasks), [tutorial.data.tasks]);
  const showChecklist = Boolean(userId) && !run && isChecklistAvailable(tutorial.data);
  // What the finale may promise: the list follows the tour unless it finished
  // long ago or the person has it switched off (the tour itself is still
  // unanswered while it runs, so "available" cannot be asked yet).
  const firstStepsAfterTour = tutorial.data.checklist.finished !== true && tutorial.data.checklist.dismissed !== true;

  // One celebration at a time, and never over the tour or a pointer.
  const celebration = !run ? tutorial.celebrations[0] || null : null;
  const celebratedTask = celebration?.kind === "task"
    ? TUTORIAL_TASKS.find((task) => task.key === celebration.taskKey) || null
    : null;
  const upNext = useMemo(() => nextOpenTask(tutorial.data.tasks), [tutorial.data.tasks]);
  const handleCelebrationNext = useCallback((task) => {
    dismissCelebration();
    runTaskAction(task);
  }, [runTaskAction]);
  const openFirstStepsSettings = useCallback(() => {
    setChecklistOpen(false);
    navigate("/settings?section=platform");
  }, [navigate]);

  if (!userId) return null;

  return (
    <>
      {step ? (
        <TutorialLayer
          key={hint ? `hint-${run.hintKey}` : `tour-${run.runId}`}
          step={step}
          mode={hint ? "hint" : run.mode}
          progress={progress}
          viewport={viewport}
          firstSteps={firstStepsAfterTour}
          onBegin={beginTutorial}
          onNext={hint ? closeTutorialHint : handleNext}
          onBack={handleBack}
          onSkip={hint ? closeTutorialHint : skipTutorial}
          onFinish={completeTutorial}
        />
      ) : null}
      {showChecklist ? (
        <TutorialChecklist
          userId={userId}
          summary={summary}
          open={tutorial.checklistOpen && !celebration}
          viewport={viewport}
          onOpenChange={setChecklistOpen}
          onAction={runTaskAction}
          onReplay={startTutorial}
          onOpenSettings={openFirstStepsSettings}
        />
      ) : null}
      <TutorialCelebration
        celebration={celebration}
        task={celebratedTask}
        summary={summary}
        nextTask={upNext}
        viewport={viewport}
        onNext={handleCelebrationNext}
        onClose={dismissCelebration}
      />
    </>
  );
}
