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
import toast from "react-hot-toast";
import axios from "../../axios.jsx";
import { startTutorial } from "../tutorial/tutorialStore.js";
import { feedbackSendError, sendFeedback } from "./feedbackCelebration.js";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import {
  buildAffectedAreaLabel,
  FREQUENCY_OPTIONS,
  IMPACT_OPTIONS,
  buildBugTitle,
  captureClientContext,
  describeClientContext,
  buildFeedbackSubject,
  feedbackCategoryLabel,
  getSupportOriginLabel,
  inferDefaultOriginFromSection,
  SUPPORT_LIMITS,
} from "./supportConfig.js";
import {
  BugReportPanel,
  FeedbackPanel,
  SupportMenuPanel,
  SupportSuccessPanel,
} from "./SupportPanels.jsx";

const MainSupportContext = createContext(null);

const DESKTOP_SUPPORT_MEDIA_QUERY = "(min-width: 1100px) and (hover: hover) and (pointer: fine)";

function createBugForm(originArchitecture) {
  return {
    originArchitecture,
    verseType: "",
    areaKey: "",
    areaDetail: "",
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
    originArchitecture,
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

function buildFeedbackBody(form) {
  const header = [
    `Surface: ${getSupportOriginLabel(form.originArchitecture, form.verseType)}`,
    `Kind: ${feedbackCategoryLabel(form.category) || "unspecified"}`,
    `Rating: ${form.rating}/5`,
  ];

  return `${header.join("\n")}\n\n${form.body.trim()}`;
}

function labelFor(options, value) {
  return options.find((option) => option.value === value)?.label || "";
}

function buildBugDescription(form, clientContext) {
  const impact = labelFor(IMPACT_OPTIONS, form.impact);
  const frequency = labelFor(FREQUENCY_OPTIONS, form.frequency);
  const context = describeClientContext(clientContext);

  const notes = [
    `Surface: ${getSupportOriginLabel(form.originArchitecture, form.verseType)}`,
    `Area: ${buildAffectedAreaLabel(form)}`,
    impact || frequency
      ? `Impact: ${[impact, frequency].filter(Boolean).join(" · ")}`
      : "",
    // Repeated in the body as well as the structured field: the admin detail
    // screen renders the body, and a triager should not have to open a second
    // panel to learn what browser it was.
    context ? `Context: ${context}` : "",
    form.stepsToReproduce.trim() ? `Steps to reproduce:\n${form.stepsToReproduce.trim()}` : "",
  ].filter(Boolean);

  // Release 2.2.19 (owner item 20): never over the server's limit, whatever the context line adds.
  return `${form.description.trim()}\n\n${notes.join("\n\n")}`.slice(0, SUPPORT_LIMITS.description);
}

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

export function MainSupportProvider({ activeSection, versePreview = false, children }) {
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

  const submitFeedback = useCallback(async (event) => {
    event.preventDefault();
    if (!feedbackForm.category) {
      toast.error("Pick what kind of note this is first.");
      return;
    }
    if (!feedbackForm.rating || !feedbackForm.body.trim()) {
      toast.error("Add a rating and a short note first.");
      return;
    }
    if (feedbackForm.originArchitecture === "verse" && !feedbackForm.verseId && !feedbackForm.verseType) {
      toast.error("Pick the verse first.");
      return;
    }

    const sendButton = event.currentTarget?.querySelector?.('button[type="submit"]');
    setSubmitting(true);
    try {
      const celebrated = await sendFeedback(() => axios.post("/rora/main/moderation/feedback", {
        category: feedbackForm.category,
        subject: buildFeedbackSubject(feedbackForm),
        body: buildFeedbackBody(feedbackForm),
        origin_architecture: feedbackForm.originArchitecture,
        verse_type: feedbackForm.originArchitecture === "verse" && feedbackForm.verseType
          ? feedbackForm.verseType
          : undefined,
        // Sent only when support was opened from inside a Verse.
        verse_id: feedbackForm.verseId || undefined,
      }, { withCredentials: true }), sendButton);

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
      toast.error(feedbackSendError(error));
    } finally {
      setSubmitting(false);
    }
  }, [feedbackForm]);

  const submitBugReport = useCallback(async (event) => {
    event.preventDefault();
    if (!bugForm.category) {
      toast.error("Pick the kind of problem first.");
      return;
    }
    if (!bugForm.areaKey || !bugForm.description.trim()) {
      toast.error("Tell us where it happened and what went wrong.");
      return;
    }
    if (bugForm.originArchitecture === "verse" && !bugForm.verseType) {
      toast.error("Pick the verse first.");
      return;
    }

    setSubmitting(true);
    try {
      await axios.post("/rora/main/moderation/bug-report", {
        title: buildBugTitle(bugForm),
        description: buildBugDescription(bugForm, clientContext),
        category: bugForm.category,
        affected_area: buildAffectedAreaLabel(bugForm),
        steps_to_reproduce: bugForm.stepsToReproduce.trim() || undefined,
        origin_architecture: bugForm.originArchitecture,
        verse_type: bugForm.originArchitecture === "verse" ? bugForm.verseType : undefined,
        // Structured alongside the prose, so triage can filter on it rather
        // than read for it.
        impact: bugForm.impact || undefined,
        frequency: bugForm.frequency || undefined,
        client_context: clientContext || undefined,
      }, { withCredentials: true });

      setModalStage("success");
    } catch (error) {
      toast.error(feedbackSendError(error));
    } finally {
      setSubmitting(false);
    }
  }, [bugForm, clientContext]);

  const contextValue = useMemo(() => ({
    openFeedback,
    openBugReport,
  }), [openBugReport, openFeedback]);

  const showDesktopRail = desktopEligible && activeSection !== "messages";
  const supportTitle = modalKind === "bug" ? "Report a bug" : "Send feedback";
  const supportSubtitle = modalKind === "bug"
    ? "A guided report so you do not have to over-explain the routing."
    : "Tell us what you think, rate the feel, and keep it direct.";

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
            body="We have your thoughts. That kind of direct signal helps shape what Rora becomes next."
            onClose={closeModal}
            onSwitch={() => openBugReport(feedbackForm.originArchitecture)}
          />
        ) : null}

        {modalKind === "bug" && modalStage === "success" ? (
          <SupportSuccessPanel
            kind="bug"
            title="Thanks for reporting it."
            body="Your report is in. Routing and severity stay internal, so you can stay focused on describing the problem."
            onClose={closeModal}
            onSwitch={() => openFeedback(bugForm.originArchitecture)}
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
