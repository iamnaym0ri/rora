import { Bug, MessageSquareText, Sparkles } from "lucide-react";
import StarRatingInput from "./StarRatingInput.jsx";
import {
  BUG_CATEGORY_OPTIONS,
  FEEDBACK_PLACEHOLDER,
  formatRatingLabel,
  getSupportAreaOptions,
  getVerseSupportOptions,
} from "./supportConfig.js";

function SupportOriginPicker({ value, onChange, disabled = false }) {
  return (
    <div className="main-support-segment" role="radiogroup" aria-label="Support surface">
      {[
        { value: "main", label: "Rora Main" },
        { value: "verse", label: "Verse" },
      ].map((option) => (
        <button
          key={option.value}
          type="button"
          className={`main-support-segment__option${value === option.value ? " is-active" : ""}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          disabled={disabled}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SupportMenuPanel({ onOpenFeedback, onOpenBugReport }) {
  return (
    <div className="main-support-menu-card">
      <p className="main-support-menu-card__eyebrow">Quick support</p>
      <div className="main-support-menu-card__actions">
        <button type="button" className="main-support-menu-card__action" onClick={onOpenFeedback}>
          <MessageSquareText size={17} />
          <span>Send feedback</span>
        </button>
        <button type="button" className="main-support-menu-card__action" onClick={onOpenBugReport}>
          <Bug size={17} />
          <span>Report a bug</span>
        </button>
      </div>
    </div>
  );
}

export function FeedbackPanel({
  form,
  setForm,
  submitting,
  onSubmit,
}) {
  const verseOptions = getVerseSupportOptions();
  const needsVerse = form.originArchitecture === "verse" && !form.verseType;
  const needsBody = !form.body.trim();
  const needsRating = !form.rating;

  return (
    <form className="main-support-sheet" onSubmit={onSubmit}>
      <div className="main-support-sheet__intro">
        <p>Tell us what you think about Rora.</p>
      </div>

      <label className="main-support-field">
        <span>About</span>
        <SupportOriginPicker
          value={form.originArchitecture}
          onChange={(nextOrigin) => setForm((current) => ({
            ...current,
            originArchitecture: nextOrigin,
            verseType: nextOrigin === "verse" ? current.verseType : "",
          }))}
          disabled={submitting}
        />
      </label>

      {form.originArchitecture === "verse" ? (
        <label className="main-support-field">
          <span>Which verse</span>
          <select
            value={form.verseType}
            onChange={(event) => setForm((current) => ({ ...current, verseType: event.target.value }))}
            disabled={submitting}
            required
          >
            <option value="">Choose a verse</option>
            {verseOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="main-support-field">
        <span>What do you think?</span>
        <textarea
          value={form.body}
          onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
          placeholder={FEEDBACK_PLACEHOLDER}
          rows={6}
          disabled={submitting}
          required
        />
      </label>

      <div className="main-support-field main-support-field--rating">
        <span>How does it feel?</span>
        <div className="main-support-rating-card">
          <StarRatingInput
            value={form.rating}
            onChange={(rating) => setForm((current) => ({ ...current, rating }))}
            disabled={submitting}
          />
          <div className="main-support-rating-card__meta">
            <strong>rate rora please :)</strong>
            {form.rating ? <small>{formatRatingLabel(form.rating)} / 5</small> : null}
          </div>
        </div>
      </div>

      <div className="main-support-actions">
        <button type="submit" className="main-support-primary-btn" disabled={submitting}>
          {submitting ? "Sending..." : "Send feedback"}
        </button>
      </div>
      <p className="main-support-caption">
        {needsVerse || needsBody || needsRating
          ? [
            needsVerse ? "pick a verse" : "",
            needsBody ? "write a short note" : "",
            needsRating ? "add a rating" : "",
          ].filter(Boolean).join(" • ")
          : "Ready to send."}
      </p>
    </form>
  );
}

export function BugReportPanel({
  form,
  setForm,
  submitting,
  onSubmit,
}) {
  const verseOptions = getVerseSupportOptions();
  const areaOptions = getSupportAreaOptions(form.originArchitecture);
  const needsVerse = form.originArchitecture === "verse" && !form.verseType;
  const needsArea = !form.areaKey;
  const needsDescription = !form.description.trim();

  return (
    <form className="main-support-sheet" onSubmit={onSubmit}>
      <div className="main-support-sheet__intro">
        <p>A few quick answers are enough. Tell us where it happened and what went wrong.</p>
      </div>

      <div className="main-support-grid main-support-grid--two">
        <label className="main-support-field">
          <span>Where did this happen?</span>
          <SupportOriginPicker
            value={form.originArchitecture}
            onChange={(nextOrigin) => setForm((current) => ({
              ...current,
              originArchitecture: nextOrigin,
              verseType: nextOrigin === "verse" ? current.verseType : "",
              areaKey: "",
            }))}
            disabled={submitting}
          />
        </label>

        {form.originArchitecture === "verse" ? (
          <label className="main-support-field">
            <span>Which verse?</span>
            <select
              value={form.verseType}
              onChange={(event) => setForm((current) => ({ ...current, verseType: event.target.value }))}
              disabled={submitting}
              required
            >
              <option value="">Choose a verse</option>
              {verseOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="main-support-field">
            <span>Which part?</span>
            <select
              value={form.areaKey}
              onChange={(event) => setForm((current) => ({ ...current, areaKey: event.target.value }))}
              disabled={submitting}
              required
            >
              <option value="">Choose a section</option>
              {areaOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {form.originArchitecture === "verse" ? (
        <label className="main-support-field">
          <span>Which part of the verse?</span>
          <select
            value={form.areaKey}
            onChange={(event) => setForm((current) => ({ ...current, areaKey: event.target.value }))}
            disabled={submitting}
            required
          >
            <option value="">Choose a section</option>
            {areaOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="main-support-field">
        <div className="main-support-field__label-block">
          <span>What feels closest?</span>
          <p>Pick the one that feels most like the problem. It does not need to be perfect.</p>
        </div>
        <div className="main-support-choice-list main-support-choice-list--stacked">
          {BUG_CATEGORY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`main-support-choice${form.category === option.value ? " is-active" : ""}`}
              onClick={() => setForm((current) => ({ ...current, category: option.value }))}
              disabled={submitting}
            >
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </button>
          ))}
        </div>
      </div>

      <label className="main-support-field">
        <span>Exact spot (optional)</span>
        <input
          type="text"
          value={form.areaDetail}
          onChange={(event) => setForm((current) => ({ ...current, areaDetail: event.target.value }))}
          placeholder="Example: profile card, top bar, messages list, or comment area"
          disabled={submitting}
        />
      </label>

      <label className="main-support-field">
        <span>What happened?</span>
        <textarea
          value={form.description}
          onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          placeholder="Tell us what you were trying to do, what you expected, and what happened instead."
          rows={6}
          disabled={submitting}
          required
        />
      </label>

      <label className="main-support-field">
        <span>Anything else that would help us reproduce it?</span>
        <textarea
          value={form.stepsToReproduce}
          onChange={(event) => setForm((current) => ({ ...current, stepsToReproduce: event.target.value }))}
          placeholder="Optional. A few quick steps or any extra context is enough."
          rows={3}
          disabled={submitting}
        />
      </label>

      <div className="main-support-actions">
        <button
          type="submit"
          className="main-support-primary-btn"
          disabled={submitting}
        >
          {submitting ? "Submitting..." : "Submit report"}
        </button>
      </div>
      <p className="main-support-caption">
        {needsVerse || needsArea || needsDescription
          ? [
            needsVerse ? "pick a verse" : "",
            needsArea ? "choose the affected section" : "",
            needsDescription ? "describe what happened" : "",
          ].filter(Boolean).join(" • ")
          : "Ready to send."}
      </p>
    </form>
  );
}

export function SupportSuccessPanel({
  kind,
  title,
  body,
  onClose,
  onSwitch,
}) {
  return (
    <div className="main-support-success">
      <div className="main-support-success__mark" aria-hidden="true">
        <Sparkles size={20} />
      </div>
      <h4>{title}</h4>
      <p>{body}</p>
      <div className="main-support-actions main-support-actions--center">
        <button type="button" className="main-support-primary-btn" onClick={onClose}>
          Close
        </button>
        <button type="button" className="main-support-secondary-btn" onClick={onSwitch}>
          {kind === "bug" ? "Send feedback instead" : "Report a bug instead"}
        </button>
      </div>
    </div>
  );
}
