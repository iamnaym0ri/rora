import { useState } from "react";
import PasswordInput from "./PasswordInput.jsx";

export default function InlineStepUpPanel({
  title,
  description,
  confirmLabel = "Confirm",
  reasonLabel = "",
  reasonPlaceholder = "",
  reasonRequired = false,
  typedAckLabel = "",
  typedAckExpected = "",
  requireTotp = true,
  onSubmit,
  onCancel,
}) {
  const [form, setForm] = useState({
    password: "",
    totpCode: "",
    reason: "",
    typedAck: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    if (reasonRequired && !form.reason.trim()) {
      setError("Reason is required.");
      setSubmitting(false);
      return;
    }
    if (typedAckExpected && form.typedAck.trim().toUpperCase() !== typedAckExpected.toUpperCase()) {
      setError(`Type ${typedAckExpected} to confirm.`);
      setSubmitting(false);
      return;
    }

    try {
      await onSubmit({
        ...form,
        reason: form.reason.trim(),
        typedAck: form.typedAck.trim(),
      });
      setForm({
        password: "",
        totpCode: "",
        reason: "",
        typedAck: "",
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

      {reasonLabel || typedAckExpected ? (
        <div className="field-grid field-grid--two">
          {reasonLabel ? (
            <label className="field">
              <span>{reasonLabel}{reasonRequired ? " *" : ""}</span>
              <input
                type="text"
                value={form.reason}
                onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                placeholder={reasonPlaceholder}
                required={reasonRequired}
              />
            </label>
          ) : null}
          {typedAckExpected ? (
            <label className="field">
              <span>{typedAckLabel || "Typed acknowledgement"}</span>
              <input
                type="text"
                value={form.typedAck}
                onChange={(event) => setForm((current) => ({ ...current, typedAck: event.target.value }))}
                placeholder={typedAckExpected}
                required
              />
            </label>
          ) : null}
        </div>
      ) : null}

      <div className={`field-grid${requireTotp ? " field-grid--two" : ""}`}>
        <label className="field">
          <span>Password</span>
          <PasswordInput
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            required
          />
        </label>
        {requireTotp ? (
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
        ) : null}
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions">
        <button type="submit" className="button button--accent" disabled={submitting}>
          {submitting ? "Verifying…" : confirmLabel}
        </button>
      </div>
    </form>
  );
}
