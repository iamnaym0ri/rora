import { useEffect, useState } from "react";
import Modal from "./Modal.jsx";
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
    if (!action) return;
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

  // R1 / F-12 — this declared `role="dialog" aria-modal="true"` and then behaved
  // like a div: Escape did nothing, focus was never moved in, and Tab reached
  // the sidebar behind it. `Modal` supplies the actual pattern — initial focus,
  // containment, Escape, focus return — and refuses to close while the request
  // is in flight, because dismissing the panel must never imply the emergency
  // action was cancelled when it was not.
  return (
    <Modal
      open={Boolean(action)}
      onClose={onCancel}
      eyebrow="Emergency control"
      title={action?.title || ""}
      description={action?.effect || ""}
      busy={submitting}
    >
        <form onSubmit={handleSubmit} className="overlay-panel__body">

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
            <div className="inline-error" role="alert">Paused after three failed attempts in this view. Reload to try again — this is a local pause, not a lockout.</div>
          ) : null}
          {!locked && error ? <div className="inline-error">{error}</div> : null}

          <div className="overlay-panel__meta">
            <span>Failed attempts in this view: {attempts} of {3}. Counted locally; the server applies its own step-up limits.</span>
          </div>

          <div className="inline-actions">
            <button
              type="submit"
              className="button button--danger"
              aria-busy={submitting}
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
    </Modal>
  );
}
