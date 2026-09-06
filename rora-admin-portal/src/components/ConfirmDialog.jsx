import { useEffect, useState } from "react";
import Modal from "./Modal.jsx";

/**
 * The portal's confirmation, replacing `window.confirm` and `window.prompt`.
 *
 * R1 / F-45. Three sites used native dialogs: deleting a case note
 * (`window.confirm`), approving an observer recommendation (`window.confirm`)
 * and dismissing one (`window.prompt` for the reason). A native dialog is
 * unstyled, unlabelled, blocked in some contexts, and — for the prompt —
 * accepts a reason with no validation at all, in a portal whose every other
 * reason field is required and recorded.
 *
 * This keeps the requirements those sites had: a reason when one is needed, a
 * typed acknowledgement when the action warrants one, and a busy state that
 * does not let the operator dismiss a request already in flight.
 */
export default function ConfirmDialog({
  open,
  title,
  eyebrow = "Confirm",
  description = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "warning",
  reasonLabel = "",
  reasonPlaceholder = "",
  reasonRequired = false,
  typedAckExpected = "",
  typedAckLabel = "",
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState("");
  const [typedAck, setTypedAck] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) { setReason(""); setTypedAck(""); setError(""); setBusy(false); }
  }, [open]);

  const ackSatisfied = !typedAckExpected || typedAck.trim().toUpperCase() === typedAckExpected.toUpperCase();
  const reasonSatisfied = !reasonRequired || reason.trim().length > 0;

  async function confirm() {
    if (!ackSatisfied || !reasonSatisfied) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm({ reason: reason.trim(), typedAck: typedAck.trim() });
    } catch (failure) {
      setError(failure?.message || "The action failed.");
      setBusy(false);
      return;
    }
    setBusy(false);
  }

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      eyebrow={eyebrow}
      description={description}
      busy={busy}
    >
      <div className="overlay-panel__body">
        {reasonLabel ? (
          <label className="field">
            <span>{reasonLabel}{reasonRequired ? " *" : ""}</span>
            <input
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={reasonPlaceholder}
              disabled={busy}
            />
          </label>
        ) : null}

        {typedAckExpected ? (
          <label className="field">
            <span>{typedAckLabel || `Type ${typedAckExpected} to confirm`}</span>
            <input
              type="text"
              value={typedAck}
              onChange={(event) => setTypedAck(event.target.value)}
              placeholder={typedAckExpected}
              autoComplete="off"
              disabled={busy}
            />
          </label>
        ) : null}

        {error ? <div className="inline-error" role="alert">{error}</div> : null}

        <div className="inline-actions">
          <button
            type="button"
            className={`button button--${tone === "danger" ? "danger" : tone === "accent" ? "accent" : "warning"}`}
            onClick={confirm}
            disabled={busy || !ackSatisfied || !reasonSatisfied}
            aria-busy={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
          <button type="button" className="button button--ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
