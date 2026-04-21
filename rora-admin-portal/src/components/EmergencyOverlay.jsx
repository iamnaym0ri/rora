import { useEffect, useState } from "react";
import PasswordInput from "./PasswordInput.jsx";

export default function EmergencyOverlay({
  action,
  error,
  submitting,
  locked,
  attempts,
  onCancel,
  onExecute,
}) {
  const [form, setForm] = useState({
    acknowledge: false,
    password: "",
    totpCode: "",
    message: "",
    reason: "",
    typedAck: "",
  });

  useEffect(() => {
    setForm({
      acknowledge: false,
      password: "",
      totpCode: "",
      message: action?.message || "",
      reason: "",
      typedAck: "",
    });
  }, [action]);

  if (!action) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (locked) return;
    if (!form.reason.trim()) return;
    if (action.typedAckExpected && form.typedAck.trim().toUpperCase() !== action.typedAckExpected.toUpperCase()) return;
    await onExecute(form);
  }

  return (
    <div className="overlay-shell">
      <div className="overlay-panel" role="dialog" aria-modal="true" aria-labelledby="emergency-action-title">
        <form onSubmit={handleSubmit} className="overlay-panel__body">
          <div className="overlay-panel__header">
            <div>
              <p className="eyebrow">Emergency control</p>
              <h2 id="emergency-action-title">{action.title}</h2>
              <p>{action.effect}</p>
            </div>
          </div>

          {action.allowMessage ? (
            <label className="field">
              <span>Operator message</span>
              <textarea
                value={form.message}
                onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
                rows={3}
              />
            </label>
          ) : null}

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={form.acknowledge}
              onChange={(event) => setForm((current) => ({ ...current, acknowledge: event.target.checked }))}
            />
            <span>{action.ackLabel}</span>
          </label>

          <div className="field-grid field-grid--two">
            <label className="field">
              <span>Reason *</span>
              <input
                type="text"
                value={form.reason}
                onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                placeholder={action.reasonPlaceholder || "Operational reason"}
                required
              />
            </label>
            <label className="field">
              <span>Typed acknowledgement</span>
              <input
                type="text"
                value={form.typedAck}
                onChange={(event) => setForm((current) => ({ ...current, typedAck: event.target.value }))}
                placeholder={action.typedAckExpected}
                required
              />
            </label>
          </div>

          <div className="field-grid field-grid--two">
            <label className="field">
              <span>Password</span>
              <PasswordInput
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

          {locked ? (
            <div className="inline-error">Too many failed attempts. This action is locked for this session.</div>
          ) : null}
          {!locked && error ? <div className="inline-error">{error}</div> : null}

          <div className="overlay-panel__meta">
            <span>Failed attempts this session: {attempts}</span>
          </div>

          <div className="inline-actions">
            <button
              type="submit"
              className="button button--danger"
              disabled={
                submitting ||
                locked ||
                !form.acknowledge ||
                !form.reason.trim() ||
                (action.typedAckExpected && form.typedAck.trim().toUpperCase() !== action.typedAckExpected.toUpperCase())
              }
            >
              {submitting ? "Executing…" : action.confirmLabel}
            </button>
            <button type="button" className="button button--ghost" onClick={onCancel} disabled={submitting}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
