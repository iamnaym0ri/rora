import { Bug, Info, MessageSquareText, Signpost, Sparkles } from "lucide-react";
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../utils/verseDisplay.js';
import StarRatingInput from "./StarRatingInput.jsx";
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PLACEHOLDER,
  FREQUENCY_OPTIONS,
  IMPACT_OPTIONS,
  SUPPORT_LIMITS,
  describeClientContext,
  formatRatingLabel,
  getBugCategoryOptions,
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

export function SupportMenuPanel({ onOpenFeedback, onOpenBugReport, onTakeTour = null }) {
  return (
    <div className="main-support-menu-card">
      <p className="main-support-menu-card__eyebrow">Quick support</p>
      <div className="main-support-menu-card__actions">
        {onTakeTour ? (
          <button type="button" className="main-support-menu-card__action" onClick={onTakeTour}>
            <Signpost size={17} />
            <span>Take the tour</span>
          </button>
        ) : null}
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
  // Track A / A2c — support opened from inside a Verse already knows which
  // one. The picker is then a statement, not a question.
  const pinnedVerse = form.verseId ? (form.verseName || "this Verse") : null;
  const needsVerse = form.originArchitecture === "verse" && !form.verseType && !form.verseId;
  const needsCategory = !form.category;
  const needsBody = !form.body.trim();
  const needsRating = !form.rating;

  return (
    <form className="main-support-sheet" onSubmit={onSubmit}>
      <div className="main-support-sheet__intro">
        <p>Tell us what you think about Rora.</p>
      </div>

      <label className="main-support-field">
        <span>About</span>
        {pinnedVerse ? (
          <NativeVerseTitle className="main-support-pinned" data-role="support-verse-context" packet={verseDisplayPacket(form)}>{pinnedVerse}</NativeVerseTitle>
        ) : (
        <SupportOriginPicker
          value={form.originArchitecture}
          onChange={(nextOrigin) => setForm((current) => ({
            ...current,
            originArchitecture: nextOrigin,
            verseType: nextOrigin === "verse" ? current.verseType : "",
          }))}
          disabled={submitting}
        />
        )}
      </label>

      {form.originArchitecture === "verse" && !pinnedVerse ? (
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

      <ChoiceRow
        legend="What kind of note is this?"
        options={FEEDBACK_CATEGORY_OPTIONS}
        value={form.category}
        onChange={(category) => setForm((current) => ({ ...current, category }))}
        disabled={submitting}
      />

      <label className="main-support-field">
        <span>What do you think?</span>
        <textarea
          value={form.body}
          onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
          placeholder={FEEDBACK_PLACEHOLDER}
          maxLength={SUPPORT_LIMITS.guidedFeedback}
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
        {needsVerse || needsCategory || needsBody || needsRating
          ? [
            needsVerse ? "pick a verse" : "",
            needsCategory ? "pick what kind of note this is" : "",
            needsBody ? "write a short note" : "",
            needsRating ? "add a rating" : "",
          ].filter(Boolean).join(" • ")
          : "Ready to send."}
      </p>
    </form>
  );
}

function ChoiceRow({ legend, hint, options, value, onChange, disabled }) {
  return (
    <div className="main-support-field">
      <div className="main-support-field__label-block">
        <span>{legend}</span>
        {hint ? <p>{hint}</p> : null}
      </div>
      <div className="main-support-chips" role="radiogroup" aria-label={legend}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={`main-support-chip${value === option.value ? " is-active" : ""}`}
            onClick={() => onChange(option.value)}
            disabled={disabled}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BugReportPanel({
  form,
  setForm,
  submitting,
  onSubmit,
  clientContext,
}) {
  const verseOptions = getVerseSupportOptions();
  const areaOptions = getSupportAreaOptions(form.originArchitecture);
  const categoryOptions = getBugCategoryOptions(form.originArchitecture);
  const needsVerse = form.originArchitecture === "verse" && !form.verseType;
  const needsArea = !form.areaKey;
  const needsCategory = !form.category;
  const needsDescription = !form.description.trim();
  const contextSummary = describeClientContext(clientContext);

  return (
    <form className="main-support-sheet" onSubmit={onSubmit}>
      <div className="main-support-sheet__intro">
        <p>Four quick answers and a sentence about what happened.</p>
      </div>

      {/* ── 1. Where ─────────────────────────────────────────────────────── */}
      <div className="main-support-grid main-support-grid--two">
        <label className="main-support-field">
          <span>Where were you?</span>
          <SupportOriginPicker
            value={form.originArchitecture}
            onChange={(nextOrigin) => setForm((current) => ({
              ...current,
              originArchitecture: nextOrigin,
              verseType: nextOrigin === "verse" ? current.verseType : "",
              areaKey: "",
              // The category lists differ between Main and a verse, so a
              // selection that no longer exists must not silently survive.
              category: "",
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
        ) : null}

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
      </div>

      {/* ── 2. What kind ─────────────────────────────────────────────────── */}
      <div className="main-support-field">
        <div className="main-support-field__label-block">
          <span>What kind of problem?</span>
          <p>Pick the closest. It does not need to be exact.</p>
        </div>
        <div className="main-support-choice-grid">
          {categoryOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`main-support-choice${form.category === option.value ? " is-active" : ""}`}
              onClick={() => setForm((current) => ({ ...current, category: option.value }))}
              disabled={submitting}
              aria-pressed={form.category === option.value}
            >
              <strong>{option.label}</strong>
              <small>{option.hint}</small>
            </button>
          ))}
        </div>
      </div>

      {/* ── 3. How much it got in the way, and how often ─────────────────── */}
      <div className="main-support-grid main-support-grid--two">
        <ChoiceRow
          legend="Could you carry on?"
          options={IMPACT_OPTIONS}
          value={form.impact}
          onChange={(impact) => setForm((current) => ({ ...current, impact }))}
          disabled={submitting}
        />
        <ChoiceRow
          legend="How often?"
          options={FREQUENCY_OPTIONS}
          value={form.frequency}
          onChange={(frequency) => setForm((current) => ({ ...current, frequency }))}
          disabled={submitting}
        />
      </div>

      {/* ── 4. What happened ─────────────────────────────────────────────── */}
      <label className="main-support-field">
        <span>What happened?</span>
        <textarea
          value={form.description}
          onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          placeholder="What you were doing, what you expected, and what happened instead."
          maxLength={SUPPORT_LIMITS.guidedDescription}
          rows={5}
          disabled={submitting}
          required
        />
      </label>

      <details className="main-support-more">
        <summary>Add more detail</summary>
        <div className="main-support-more__body">
          <label className="main-support-field">
            <span>Exact spot</span>
            <input
              type="text"
              value={form.areaDetail}
              onChange={(event) => setForm((current) => ({ ...current, areaDetail: event.target.value }))}
              placeholder="Example: the profile card, or the comment box"
              maxLength={SUPPORT_LIMITS.guidedSpot}
              disabled={submitting}
            />
          </label>
          <label className="main-support-field">
            <span>Steps to reproduce it</span>
            <textarea
              value={form.stepsToReproduce}
              onChange={(event) => setForm((current) => ({ ...current, stepsToReproduce: event.target.value }))}
              placeholder="A few quick steps, if you can retrace them."
              maxLength={SUPPORT_LIMITS.guidedSteps}
              rows={3}
              disabled={submitting}
            />
          </label>
        </div>
      </details>

      {/* Shown, not hidden: the person should be able to see exactly what is
          attached on their behalf before they send it. */}
      {contextSummary ? (
        <p className="main-support-context" title="Attached automatically so you do not have to describe your setup. No page addresses, account details or full browser signature are included.">
          <Info size={13} aria-hidden="true" />
          <span>Sent with your report: <code>{contextSummary}</code></span>
        </p>
      ) : null}

      <div className="main-support-actions">
        <button type="submit" className="main-support-primary-btn" disabled={submitting}>
          {submitting ? "Submitting..." : "Submit report"}
        </button>
      </div>
      <p className="main-support-caption">
        {needsVerse || needsArea || needsCategory || needsDescription
          ? [
            needsVerse ? "pick a verse" : "",
            needsArea ? "choose the section" : "",
            needsCategory ? "pick a problem kind" : "",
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
