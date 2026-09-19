import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router";
import { VERSE_HUB_CHANGED } from "../../api/verseHubInvalidation.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import { useMain } from "../useMain.js";
import TutorialChecklist from "./TutorialChecklist.jsx";
import TutorialLayer from "./TutorialLayer.jsx";
import { getTutorialHint } from "./tutorialHints.js";
import {
  describeProgress,
  findStepIndex,
  isChecklistAvailable,
  isTourLaunchPath,
  resolveAutoStart,
  resolveResumeIndex,
  stepsForViewport,
  summarizeTasks,
} from "./tutorialModel.js";
import {
  beginTutorial,
  closeTutorialHint,
  completeTutorial,
  dismissChecklist,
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

// Asks the shell to put the cursor in its people search (MainShell listens).
export const MAIN_SEARCH_FOCUS_EVENT = "rora:main-search:focus";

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
    window.addEventListener(VERSE_HUB_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(VERSE_HUB_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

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

  const handleHintDone = useCallback(() => {
    const key = run?.hintKey;
    closeTutorialHint();
    if (key === "find-people") window.dispatchEvent(new Event(MAIN_SEARCH_FOCUS_EVENT));
  }, [run?.hintKey]);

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
        showTutorialHint("find-people");
        break;
      case "invite":
        showTutorialHint("invite");
        break;
      case "open-profile":
        showTutorialHint("setup-profile");
        break;
      default:
        break;
    }
  }, [navigate]);

  const summary = useMemo(() => summarizeTasks(tutorial.data.tasks), [tutorial.data.tasks]);
  const showChecklist = Boolean(userId) && !run && isChecklistAvailable(tutorial.data);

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
          onBegin={beginTutorial}
          onNext={hint ? handleHintDone : handleNext}
          onBack={handleBack}
          onSkip={hint ? closeTutorialHint : skipTutorial}
          onFinish={completeTutorial}
        />
      ) : null}
      {showChecklist ? (
        <TutorialChecklist
          summary={summary}
          open={tutorial.checklistOpen}
          viewport={viewport}
          onOpenChange={setChecklistOpen}
          onAction={runTaskAction}
          onReplay={startTutorial}
          onDismiss={dismissChecklist}
        />
      ) : null}
    </>
  );
}
