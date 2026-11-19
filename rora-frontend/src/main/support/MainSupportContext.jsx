import { ChevronLeft } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import axios from "../../axios.jsx";
import { showErrorToast } from "../../platform/ErrorToast.jsx";
import { startTutorial } from "../tutorial/tutorialStore.js";
import { feedbackSendError, sendFeedback } from "./feedbackCelebration.js";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import {
  captureClientContext,
  defaultAreaForOrigin,
  FEEDBACK_GENERAL_AREA,
  inferDefaultOriginFromSection,
  originForArea,
} from "./supportConfig.js";
import {
  bugReportProblem,
  buildBugReportRequest,
  buildFeedbackRequest,
  feedbackProblem,
  sendSupportRequest,
  SUPPORT_TOAST_ID,
} from "./supportRequests.js";
import {
  BugReportPanel,
  FeedbackPanel,
  SupportMenuPanel,
  SupportSuccessPanel,
} from "./SupportPanels.jsx";

const MainSupportContext = createContext(null);

const DESKTOP_SUPPORT_MEDIA_QUERY = "(min-width: 1100px) and (hover: hover) and (pointer: fine)";

// Release 2.2.19k (owner, 19 Nov: R1): one "Where did it happen?" answer (supportConfig SUPPORT_AREAS) replaces the
// Main/Verse switch and its area list; the request is built in supportRequests.js.
function createBugForm(originArchitecture) {
  return {
    areaKey: defaultAreaForOrigin(originArchitecture),
    verseType: "",
    // No default. `feature_broken` was pre-selected, so a report where nobody
    // touched the category still arrived labelled "Something doesn't work" —
    // indistinguishable from one where somebody chose it.
    category: "",
    impact: "",
    frequency: "",
    description: "",
    stepsToReproduce: "",
  };
}

function createFeedbackForm(originArchitecture, verseContext = null) {
  return {
    areaKey: verseContext?.verseId ? "inside_verse" : defaultAreaForOrigin(originArchitecture) || FEEDBACK_GENERAL_AREA,
    verseType: verseContext?.verseType || "",
    // Track A / A2c — the Verse this note is about, when the person opened
    // support from inside one. The server re-proves access before storing it,
    // so this is a convenience, never an authorization.
    verseId: verseContext?.verseId || null,
    verseName: verseContext?.verseName || "",
    // No default. The form used to post `experience_feedback` for everything,
    // so the one field triage can filter on carried no information.
    category: "",
    body: "",
    rating: 0,
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const postSupport = (url, body, config) => axios.post(url, body, config);

function DesktopSupportRail({
  menuOpen,
  onToggleMenu,
  onOpenFeedback,
  onOpenBugReport,
  onTakeTour,
}) {
  const regionRef = useRef(null);
  const handleRef = useRef(null);
  const shellRef = useRef(null);
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startY: 0,
    moved: false,
  });
  const [anchorY, setAnchorY] = useState(0.5);

  useEffect(() => {
    function handleOutsidePointer(event) {
      if (!menuOpen) return;
      const target = event?.target;
      if (shellRef.current?.contains(target)) return;
      onToggleMenu(false);
    }

    window.addEventListener("pointerdown", handleOutsidePointer);
    return () => window.removeEventListener("pointerdown", handleOutsidePointer);
  }, [menuOpen, onToggleMenu]);

  const setAnchorFromClientY = useCallback((clientY) => {
    const region = regionRef.current?.getBoundingClientRect();
    const handleHeight = handleRef.current?.offsetHeight || 60;
    if (!region || !region.height) return;
    const usableHeight = Math.max(1, region.height - handleHeight);
    const raw = (clientY - region.top - (handleHeight / 2)) / usableHeight;
    setAnchorY(clamp(raw, 0, 1));
  }, []);

  useEffect(() => {
    function handlePointerMove(event) {
      if (!dragRef.current.active) return;
      if (Math.abs(event.clientY - dragRef.current.startY) > 4) {
        dragRef.current.moved = true;
      }
      setAnchorFromClientY(event.clientY);
    }

    function handlePointerUp() {
      if (!dragRef.current.active) return;
      const wasTap = !dragRef.current.moved;
      if (dragRef.current.pointerId != null) {
        handleRef.current?.releasePointerCapture?.(dragRef.current.pointerId);
      }
      dragRef.current.active = false;
      dragRef.current.pointerId = null;
      dragRef.current.moved = false;

      if (wasTap) {
        onToggleMenu((current) => !current);
      }
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onToggleMenu, setAnchorFromClientY]);

  return (
    <div ref={shellRef} className="main-support-rail" aria-hidden="false">
      <div ref={regionRef} className="main-support-rail__region">
        <div className="main-support-rail__anchor" style={{ top: `${anchorY * 100}%` }}>
          <button
            ref={handleRef}
            type="button"
            className={`main-support-rail__handle${menuOpen ? " is-open" : ""}`}
            aria-label={menuOpen ? "Close support actions" : "Open support actions"}
            onPointerDown={(event) => {
              dragRef.current.active = true;
              dragRef.current.pointerId = event.pointerId;
              dragRef.current.startY = event.clientY;
              dragRef.current.moved = false;
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
          >
            <span className="main-support-rail__pulse" aria-hidden="true" />
            <ChevronLeft size={20} />
          </button>

          <div className={`main-support-rail__menu${menuOpen ? " is-open" : ""}`} aria-hidden={!menuOpen}>
            <SupportMenuPanel
              onOpenFeedback={onOpenFeedback}
              onOpenBugReport={onOpenBugReport}
              onTakeTour={onTakeTour}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// `rail` false (Settings) gives the forms without the desktop support rail.
export function MainSupportProvider({ activeSection, versePreview = false, rail = true, children }) {
  const defaultOrigin = inferDefaultOriginFromSection(activeSection, { versePreview });
  const [desktopEligible, setDesktopEligible] = useState(false);
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const [modalKind, setModalKind] = useState("");
  const [modalStage, setModalStage] = useState("form");
  const [submitting, setSubmitting] = useState(false);
  // What a screen reader hears when a sent form closes under the confetti (which it cannot see).
  const [announcement, setAnnouncement] = useState("");
  const [bugForm, setBugForm] = useState(() => createBugForm(defaultOrigin));
  // Captured when the form OPENS. Capturing at submit would record wherever
  // they had drifted to while typing, which is not where the bug was.
  const [clientContext, setClientContext] = useState(null);
  const [feedbackForm, setFeedbackForm] = useState(() => createFeedbackForm(defaultOrigin));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(DESKTOP_SUPPORT_MEDIA_QUERY);
    const syncDesktopMode = () => setDesktopEligible(mediaQueryList.matches);

    syncDesktopMode();
    mediaQueryList.addEventListener("change", syncDesktopMode);
    return () => mediaQueryList.removeEventListener("change", syncDesktopMode);
  }, []);

  useEffect(() => {
    if (modalKind) return;
    setBugForm(createBugForm(defaultOrigin));
    setFeedbackForm(createFeedbackForm(defaultOrigin));
  }, [defaultOrigin, modalKind]);

  const closeModal = useCallback(() => {
    if (submitting) return;
    setModalKind("");
    setModalStage("form");
  }, [submitting]);

  // `openFeedback(origin)` keeps its old meaning exactly. A second argument
  // attaches the Verse the caller is showing: `{ verseId, verseName, verseType }`.
  const openFeedback = useCallback((nextOrigin = defaultOrigin, verseContext = null) => {
    setFeedbackForm(createFeedbackForm(
      verseContext?.verseId ? "verse" : nextOrigin,
      verseContext,
    ));
    setModalKind("feedback");
    setModalStage("form");
    setDesktopMenuOpen(false);
    setAnnouncement("");
  }, [defaultOrigin]);

  const openBugReport = useCallback((nextOrigin = defaultOrigin) => {
    setBugForm(createBugForm(nextOrigin));
    setClientContext(captureClientContext());
    setModalKind("bug");
    setModalStage("form");
    setDesktopMenuOpen(false);
  }, [defaultOrigin]);

  // Release 2.2.19k (owner, 17 Nov rule): what is missing, and a refused send, are 5-second Rora toasts.
  const submitFeedback = useCallback(async (event) => {
    event.preventDefault();
    const problem = feedbackProblem(feedbackForm);
    if (problem) {
      showErrorToast(problem, SUPPORT_TOAST_ID);
      return;
    }

    const sendButton = event.currentTarget?.querySelector?.('button[type="submit"]');
    setSubmitting(true);
    try {
      const celebrated = await sendFeedback(() => sendSupportRequest(buildFeedbackRequest(feedbackForm), postSupport), sendButton);

      // Release 2.2.19 (owner item 20): sent, the form closes under the confetti (closeModal waits for `submitting`,
      // so the kind is cleared here; the empty form comes back for next time). Reduce Motion: the thank-you as before.
      if (celebrated) {
        setModalKind("");
        setModalStage("form");
        setAnnouncement("Feedback sent. Thank you.");
      } else {
        setModalStage("success");
      }
    } catch (error) {
      showErrorToast(feedbackSendError(error), SUPPORT_TOAST_ID);
    } finally {
      setSubmitting(false);
    }
  }, [feedbackForm]);

  const submitBugReport = useCallback(async (event) => {
    event.preventDefault();
    const problem = bugReportProblem(bugForm);
    if (problem) {
      showErrorToast(problem, SUPPORT_TOAST_ID);
      return;
    }

    setSubmitting(true);
    try {
      await sendSupportRequest(buildBugReportRequest(bugForm, clientContext), postSupport);
      setModalStage("success");
    } catch (error) {
      showErrorToast(feedbackSendError(error), SUPPORT_TOAST_ID);
    } finally {
      setSubmitting(false);
    }
  }, [bugForm, clientContext]);

  const contextValue = useMemo(() => ({
    openFeedback,
    openBugReport,
  }), [openBugReport, openFeedback]);

  const showDesktopRail = rail && desktopEligible && activeSection !== "messages";
  const supportTitle = modalKind === "bug" ? "Report a bug" : "Send feedback";
  const supportSubtitle = modalKind === "bug"
    ? "Tell us what went wrong and we'll look into it."
    : "Ideas, likes and dislikes all help shape Rora.";

  return (
    <MainSupportContext.Provider value={contextValue}>
      {children}
      <p className="rora-sr-only" role="status" aria-live="polite">{announcement}</p>

      {showDesktopRail ? (
        <DesktopSupportRail
          menuOpen={desktopMenuOpen}
          onToggleMenu={setDesktopMenuOpen}
          onOpenFeedback={() => openFeedback(defaultOrigin)}
          onOpenBugReport={() => openBugReport(defaultOrigin)}
          onTakeTour={() => {
            setDesktopMenuOpen(false);
            startTutorial();
          }}
        />
      ) : null}

      <MainSurfaceModal
        open={Boolean(modalKind)}
        title={supportTitle}
        subtitle={supportSubtitle}
        onClose={closeModal}
        overlayClassName="main-support-modal-overlay"
        cardClassName="main-support-modal-card"
        bodyClassName="main-support-modal-body"
      >
        {modalKind === "feedback" && modalStage === "form" ? (
          <FeedbackPanel
            form={feedbackForm}
            setForm={setFeedbackForm}
            submitting={submitting}
            onSubmit={submitFeedback}
          />
        ) : null}

        {modalKind === "bug" && modalStage === "form" ? (
          <BugReportPanel
            form={bugForm}
            setForm={setBugForm}
            submitting={submitting}
            onSubmit={submitBugReport}
            clientContext={clientContext}
          />
        ) : null}

        {modalKind === "feedback" && modalStage === "success" ? (
          <SupportSuccessPanel
            kind="feedback"
            title="Thank you."
            body="Your feedback is in. It helps shape what Rora becomes."
            onClose={closeModal}
            onSwitch={() => openBugReport(originForArea(feedbackForm.areaKey))}
          />
        ) : null}

        {modalKind === "bug" && modalStage === "success" ? (
          <SupportSuccessPanel
            kind="bug"
            title="Thanks for reporting it."
            body="Your report is in, and we'll look into it."
            onClose={closeModal}
            onSwitch={() => openFeedback(originForArea(bugForm.areaKey))}
          />
        ) : null}
      </MainSurfaceModal>
    </MainSupportContext.Provider>
  );
}

export function useMainSupport() {
  const context = useContext(MainSupportContext);
  if (!context) {
    throw new Error("useMainSupport must be used within MainSupportProvider");
  }
  return context;
}
