import { Bug, Info, MessageSquareText, Signpost, Sparkles } from "lucide-react";
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../utils/verseDisplay.js';
import StarRatingInput from "./StarRatingInput.jsx";
import {
  FEEDBACK_AREA_OPTIONS,
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PLACEHOLDER,
  FREQUENCY_OPTIONS,
  IMPACT_OPTIONS,
  SUPPORT_AREAS,
  SUPPORT_LIMITS,
  describeClientContext,
  formatRatingLabel,
  getBugCategoryOptions,
  getVerseSupportOptions,
  isVerseArea,
  originForArea,
} from "./supportConfig.js";

// Release 2.2.19k (owner, 19 Nov: R1/R3): "Where did it happen?" names Rora's parts as the app does today (one list,
// supportConfig SUPPORT_AREAS), in place of the Rora Main / Verse switch. A Verse's own part asks, optionally, which
// kind of Verse. What is missing is said by a 5-second toast on Send (MainSupportContext), so the forms skip the
// browser's own validation bubbles (`noValidate`) and keep `required` for screen readers.
function VerseKindField({ value, onChange, disabled }) {
  const verseOptions = getVerseSupportOptions();
  return (
    <label className="main-support-field">
      <span>What kind of Verse? (optional)</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">Not sure</option>
        {verseOptions.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function stillNeeded(items) {
  const missing = items.filter(Boolean);
  return missing.length ? `Still needed: ${missing.join(" • ")}` : "Ready to send.";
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
  // Track A / A2c — support opened from inside a Verse already knows which
  // one. The picker is then a statement, not a question.
  const pinnedVerse = form.verseId ? (form.verseName || "this Verse") : null;

  return (
    <form className="main-support-sheet" onSubmit={onSubmit} noValidate>
      <div className="main-support-sheet__intro">
        <p>Tell us what you think of Rora.</p>
      </div>

      <label className="main-support-field">
        <span>What's it about?</span>
        {pinnedVerse ? (
          <NativeVerseTitle className="main-support-pinned" data-role="support-verse-context" packet={verseDisplayPacket(form)}>{pinnedVerse}</NativeVerseTitle>
        ) : (
          <select
            value={form.areaKey}
            onChange={(event) => {
              const areaKey = event.target.value;
              setForm((current) => ({ ...current, areaKey, verseType: isVerseArea(areaKey) ? current.verseType : "" }));
            }}
            disabled={submitting}
          >
            {FEEDBACK_AREA_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        )}
      </label>

      {!pinnedVerse && isVerseArea(form.areaKey) ? (
        <VerseKindField
          value={form.verseType}
          onChange={(verseType) => setForm((current) => ({ ...current, verseType }))}
          disabled={submitting}
        />
      ) : null}

      <ChoiceRow
        legend="What kind of feedback?"
        options={FEEDBACK_CATEGORY_OPTIONS}
        value={form.category}
        onChange={(category) => setForm((current) => ({ ...current, category }))}
        disabled={submitting}
      />

      <label className="main-support-field">
        <span>Your feedback</span>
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
        <span>How would you rate Rora?</span>
        <div className="main-support-rating-card">
          <StarRatingInput
            value={form.rating}
            onChange={(rating) => setForm((current) => ({ ...current, rating }))}
            disabled={submitting}
          />
          <div className="main-support-rating-card__meta">
            <strong>{form.rating ? `${formatRatingLabel(form.rating)} out of 5` : "Tap a star"}</strong>
          </div>
        </div>
      </div>

      <div className="main-support-actions">
        <button type="submit" className="main-support-primary-btn" disabled={submitting}>
          {submitting ? "Sending..." : "Send feedback"}
        </button>
      </div>
      <p className="main-support-caption">
        {stillNeeded([
          !form.category ? "what kind of feedback" : "",
          !form.body.trim() ? "a short note" : "",
          !form.rating ? "a rating" : "",
        ])}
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
  const verseArea = isVerseArea(form.areaKey);
  const categoryOptions = getBugCategoryOptions(originForArea(form.areaKey));
  const contextSummary = describeClientContext(clientContext);

  return (
    <form className="main-support-sheet" onSubmit={onSubmit} noValidate>
      <div className="main-support-sheet__intro">
        <p>Where it happened, what went wrong, and a sentence about it. That's all we need.</p>
      </div>

      {/* ── 1. Where ─────────────────────────────────────────────────────── */}
      <div className="main-support-grid main-support-grid--two">
        <label className="main-support-field">
          <span>Where did it happen?</span>
          <select
            value={form.areaKey}
            onChange={(event) => {
              const areaKey = event.target.value;
              // A kind that is not offered for the new part (Main and a Verse differ by one) does not silently survive.
              const offered = getBugCategoryOptions(originForArea(areaKey)).map((option) => option.value);
              setForm((current) => ({
                ...current,
                areaKey,
                verseType: isVerseArea(areaKey) ? current.verseType : "",
                category: offered.includes(current.category) ? current.category : "",
              }));
            }}
            disabled={submitting}
            required
          >
            <option value="">Choose a part of Rora</option>
            {SUPPORT_AREAS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {verseArea ? (
          <VerseKindField
            value={form.verseType}
            onChange={(verseType) => setForm((current) => ({ ...current, verseType }))}
            disabled={submitting}
          />
        ) : null}
      </div>

      {/* ── 2. What went wrong ───────────────────────────────────────────── */}
      <div className="main-support-field">
        <div className="main-support-field__label-block">
          <span>What went wrong?</span>
          <p>Pick the closest one.</p>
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

      {/* ── 3. What happened, and how to make it happen again ───────────── */}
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

      <label className="main-support-field">
        <span>Steps to make it happen again (optional)</span>
        <textarea
          value={form.stepsToReproduce}
          onChange={(event) => setForm((current) => ({ ...current, stepsToReproduce: event.target.value }))}
          placeholder={"1. Open …\n2. Tap …\n3. …"}
          maxLength={SUPPORT_LIMITS.guidedSteps}
          rows={3}
          disabled={submitting}
        />
      </label>

      {/* ── 4. How much it got in the way, and how often (optional) ──────── */}
      <div className="main-support-grid main-support-grid--two">
        <ChoiceRow
          legend="Could you keep going?"
          options={IMPACT_OPTIONS}
          value={form.impact}
          onChange={(impact) => setForm((current) => ({ ...current, impact }))}
          disabled={submitting}
        />
        <ChoiceRow
          legend="How often does it happen?"
          options={FREQUENCY_OPTIONS}
          value={form.frequency}
          onChange={(frequency) => setForm((current) => ({ ...current, frequency }))}
          disabled={submitting}
        />
      </div>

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
          {submitting ? "Sending..." : "Send report"}
        </button>
      </div>
      <p className="main-support-caption">
        {stillNeeded([
          !form.areaKey ? "where it happened" : "",
          !form.category ? "what went wrong" : "",
          !form.description.trim() ? "what happened" : "",
        ])}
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
