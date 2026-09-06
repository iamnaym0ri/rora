import { useState } from "react";

export default function InlineConfirmPanel({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "warning",
  reasonLabel = "",
  reasonPlaceholder = "",
  reasonRequired = false,
  onSubmit,
  onCancel,
  busy = false,
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  async function handleConfirm() {
    if (reasonLabel && reasonRequired && !reason.trim()) {
      setError("Reason is required.");
      return;
    }
    setError("");
    try {
      await onSubmit(reasonLabel ? reason.trim() : undefined);
    } catch (submitError) {
      setError(submitError?.message || "Action failed.");
    }
  }

  const confirmClass =
    tone === "danger"
      ? "button button--danger"
      : tone === "accent"
        ? "button button--accent"
        : "button button--warning";

  return (
    <div className={`inline-confirm${tone === "danger" ? " inline-confirm--destructive" : ""}`}>
      {title ? <h4 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>{title}</h4> : null}
      {description ? <p style={{ fontSize: "0.84rem", opacity: 0.8, margin: "0 0 10px" }}>{description}</p> : null}

      {reasonLabel ? (
        <label className="field">
          <span>{reasonLabel}{reasonRequired ? " *" : ""}</span>
          <input
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={reasonPlaceholder}
            autoComplete="off"
          />
        </label>
      ) : null}

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions">
        <button type="button" className={confirmClass} onClick={handleConfirm} disabled={busy}>
          {busy ? "Working…" : confirmLabel}
        </button>
        <button type="button" className="button button--ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
