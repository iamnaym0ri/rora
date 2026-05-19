import { useEffect, useState } from "react";

export default function LeaveVerseModal({
  open,
  verse,
  loading = false,
  onClose,
  onConfirm,
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const verseResetKey = `${verse?.verseKey || ""}:${verse?.verseId || ""}`;

  useEffect(() => {
    if (!open || !verse) {
      setAcknowledged(false);
      return;
    }
    setAcknowledged(false);
  }, [open, verse, verseResetKey]);

  if (!open || !verse) return null;

  return (
    <div className="main-verse-settings-modal-overlay">
      <div className="main-verse-settings-modal">
        <div className="main-verse-settings-modal-head">
          <h3>Leave Verse</h3>
          <button type="button" onClick={onClose} disabled={loading}>Close</button>
        </div>

        <p className="main-verse-settings-modal-subtitle">
          {verse.label} ({verse.verseKey})
        </p>

        <div className="main-verse-settings-modal-copy">
          <p>Leaving this verse deactivates your subaccount and starts a 30-day retention window.</p>
          <p>If you rejoin this verse within 30 days, your subaccount data is restored.</p>
          <p>If you do not rejoin before the window ends, your subaccount data is wiped and you start fresh.</p>
        </div>

        <label className="main-verse-settings-modal-ack">
          <input
            type="checkbox"
            checked={acknowledged}
            disabled={loading}
            onChange={(event) => setAcknowledged(event.target.checked)}
          />
          <span>I understand the 30-day restore window and permanent wipe after expiry.</span>
        </label>

        <div className="main-verse-settings-modal-actions">
          <button
            type="button"
            className="main-verse-settings-modal-btn"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="main-verse-settings-modal-btn is-danger"
            onClick={() => {
              void onConfirm(verse);
            }}
            disabled={loading || !acknowledged}
          >
            {loading ? "Leaving..." : "I Understand, Leave Verse"}
          </button>
        </div>
      </div>
    </div>
  );
}
