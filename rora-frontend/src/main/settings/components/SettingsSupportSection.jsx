import { useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import MainSurfaceModal from "../../components/MainSurfaceModal.jsx";
import { captureClientContext, SUPPORT_LIMITS } from "../../support/supportConfig.js";
import { feedbackSendError, sendFeedback } from "../../support/feedbackCelebration.js";
import SettingsRow from "./SettingsRow.jsx";
import SettingsSectionCard from "./SettingsSectionCard.jsx";

const BUG_CATEGORY_OPTIONS = [
  { value: "feature_broken", label: "Something's broken" },
  { value: "visual_glitch", label: "Visual glitch" },
  { value: "content_display_error", label: "Content display issue" },
  { value: "notification_failure", label: "Notification issue" },
  { value: "search_failure", label: "Search issue" },
  { value: "verse_behavior", label: "Verse behavior problem" },
  { value: "dm_failure", label: "Direct messages issue" },
  { value: "integration_failure", label: "Integration failure" },
  { value: "security_vulnerability", label: "Security issue" },
  { value: "edge_case", label: "Other" },
];

const FEEDBACK_CATEGORY_OPTIONS = [
  { value: "feature_request", label: "Feature request" },
  { value: "experience_feedback", label: "Experience feedback" },
  { value: "praise", label: "Praise" },
  { value: "complaint", label: "Complaint" },
  { value: "other", label: "Other" },
];

// Release 2.2.19 (owner item 20): no category is chosen for the person; they pick one (the guided forms ask too).
const EMPTY_BUG_FORM = {
  title: "",
  description: "",
  category: "",
  stepsToReproduce: "",
  affectedArea: "",
};

const EMPTY_FEEDBACK_FORM = {
  category: "",
  subject: "",
  body: "",
};

export default function SettingsSupportSection({ innerRef }) {
  const [modal, setModal] = useState("");
  const [bugForm, setBugForm] = useState(EMPTY_BUG_FORM);
  const [feedbackForm, setFeedbackForm] = useState(EMPTY_FEEDBACK_FORM);
  const [showSteps, setShowSteps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Captured when the form OPENS, like the guided report does. Without it a
  // report filed from Settings said nothing about the device it came from —
  // and on a phone this used to be the only report form there was.
  const [clientContext, setClientContext] = useState(null);

  function closeModal() {
    if (submitting) return;
    setModal("");
  }

  async function submitBugReport(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await axios.post("/rora/main/moderation/bug-report", {
        title: bugForm.title.trim(),
        description: bugForm.description.trim(),
        category: bugForm.category,
        steps_to_reproduce: showSteps ? bugForm.stepsToReproduce.trim() || undefined : undefined,
        affected_area: bugForm.affectedArea.trim() || undefined,
        origin_architecture: "main",
        client_context: clientContext || undefined,
      }, { withCredentials: true });

      toast.success("Thanks for the report. We'll look into it.");
      setBugForm(EMPTY_BUG_FORM);
      setShowSteps(false);
      setModal("");
    } catch (error) {
      toast.error(feedbackSendError(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitFeedback(event) {
    event.preventDefault();
    const sendButton = event.currentTarget?.querySelector?.('button[type="submit"]');
    setSubmitting(true);
    try {
      const celebrated = await sendFeedback(() => axios.post("/rora/main/moderation/feedback", {
        category: feedbackForm.category,
        subject: feedbackForm.subject.trim(),
        body: feedbackForm.body.trim(),
        origin_architecture: "main",
      }, { withCredentials: true }), sendButton);

      // Release 2.2.19 (owner item 20): confetti instead of the toast; Reduce Motion keeps the toast.
      if (!celebrated) toast.success("Thanks for the feedback.");
      setFeedbackForm(EMPTY_FEEDBACK_FORM);
      setModal("");
    } catch (error) {
      toast.error(feedbackSendError(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <SettingsSectionCard
        id="settings-support"
        sectionKey="support"
        title="Support"
        description="Utility tools for reporting issues and sending product feedback."
        innerRef={innerRef}
      >
        <p className="main-settings-connected-note">
          These forms route to the moderation intake systems without exposing internal classification or review details.
        </p>

        <SettingsRow
          label="Report a bug"
          description="Tell us when something behaves incorrectly or breaks in the product."
        >
          <button
            type="button"
            className="main-settings-connected-btn"
            onClick={() => { setClientContext(captureClientContext()); setModal("bug"); }}
          >
            Open form
          </button>
        </SettingsRow>

        <SettingsRow
          label="Send feedback"
          description="Share product requests, praise, complaints, or general experience feedback."
        >
          <button type="button" className="main-settings-connected-btn" onClick={() => setModal("feedback")}>
            Open form
          </button>
        </SettingsRow>
      </SettingsSectionCard>

      <MainSurfaceModal
        open={modal === "bug"}
        title="Report a bug"
        subtitle="Tell us what happened and what you expected instead."
        onClose={closeModal}
      >
        <form className="main-support-form" onSubmit={submitBugReport}>
          <label className="main-support-field">
            <span>Title</span>
            <input
              type="text"
              value={bugForm.title}
              onChange={(event) => setBugForm((current) => ({ ...current, title: event.target.value }))}
              maxLength={SUPPORT_LIMITS.title}
              required
            />
          </label>

          <label className="main-support-field">
            <span>Description</span>
            <textarea
              value={bugForm.description}
              onChange={(event) => setBugForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="What happened? What did you expect to happen?"
              maxLength={SUPPORT_LIMITS.description}
              rows={5}
              required
            />
          </label>

          <label className="main-support-field">
            <span>Category</span>
            <select
              value={bugForm.category}
              onChange={(event) => setBugForm((current) => ({ ...current, category: event.target.value }))}
              required
            >
              <option value="" disabled>Choose a category</option>
              {BUG_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="main-support-field">
            <span>Affected area</span>
            <input
              type="text"
              value={bugForm.affectedArea}
              onChange={(event) => setBugForm((current) => ({ ...current, affectedArea: event.target.value }))}
              placeholder="e.g. Aesthetic Verse feed, Main messages"
              maxLength={SUPPORT_LIMITS.affectedArea}
            />
          </label>

          <label className="main-support-toggle">
            <input type="checkbox" checked={showSteps} onChange={(event) => setShowSteps(event.target.checked)} />
            <span>Add steps</span>
          </label>

          {showSteps ? (
            <label className="main-support-field">
              <span>Steps to reproduce</span>
              <textarea
                value={bugForm.stepsToReproduce}
                onChange={(event) => setBugForm((current) => ({ ...current, stepsToReproduce: event.target.value }))}
                maxLength={SUPPORT_LIMITS.steps}
                rows={4}
              />
            </label>
          ) : null}

          <div className="main-support-actions">
            <button type="submit" className="main-settings-connected-btn" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit report"}
            </button>
          </div>
        </form>
      </MainSurfaceModal>

      <MainSurfaceModal
        open={modal === "feedback"}
        title="Send feedback"
        subtitle="Short, direct product feedback helps us prioritize what to improve."
        onClose={closeModal}
      >
        <form className="main-support-form" onSubmit={submitFeedback}>
          <label className="main-support-field">
            <span>Category</span>
            <select
              value={feedbackForm.category}
              onChange={(event) => setFeedbackForm((current) => ({ ...current, category: event.target.value }))}
              required
            >
              <option value="" disabled>Choose a category</option>
              {FEEDBACK_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="main-support-field">
            <span>Subject</span>
            <input
              type="text"
              value={feedbackForm.subject}
              onChange={(event) => setFeedbackForm((current) => ({ ...current, subject: event.target.value }))}
              maxLength={SUPPORT_LIMITS.subject}
              required
            />
          </label>

          <label className="main-support-field">
            <span>Body</span>
            <textarea
              value={feedbackForm.body}
              onChange={(event) => setFeedbackForm((current) => ({ ...current, body: event.target.value }))}
              maxLength={SUPPORT_LIMITS.body}
              rows={5}
              required
            />
          </label>

          <div className="main-support-actions">
            <button type="submit" className="main-settings-connected-btn" disabled={submitting}>
              {submitting ? "Submitting..." : "Send feedback"}
            </button>
          </div>
        </form>
      </MainSurfaceModal>
    </>
  );
}
