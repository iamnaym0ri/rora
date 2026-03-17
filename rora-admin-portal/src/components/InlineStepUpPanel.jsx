import { useState } from "react";

export default function InlineStepUpPanel({
  title,
  description,
  confirmLabel = "Confirm",
  onSubmit,
  onCancel,
}) {
  const [form, setForm] = useState({
    password: "",
    totpCode: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      await onSubmit(form);
      setForm({
        password: "",
        totpCode: "",
      });
    } catch (submitError) {
      setError(submitError?.message || "Step-up verification failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="step-up-panel" onSubmit={handleSubmit}>
      <div className="step-up-panel__header">
        <div>
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        {onCancel ? (
          <button type="button" className="button button--ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>

      <div className="field-grid field-grid--two">
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            required
          />
        </label>
        <label className="field">
          <span>TOTP Code</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={form.totpCode}
            onChange={(event) => setForm((current) => ({ ...current, totpCode: event.target.value }))}
            required
          />
        </label>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="inline-actions">
        <button type="submit" className="button button--accent" disabled={submitting}>
          {submitting ? "Verifying…" : confirmLabel}
        </button>
      </div>
    </form>
  );
}
