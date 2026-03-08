export default function LeaveVerseModal({
  open,
  verse,
  loading = false,
  onClose,
  onConfirm,
}) {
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
          <p>Leaving deactivates your subaccount.</p>
          <p>Your data is retained for 30 days.</p>
          <p>You can rejoin during this window to restore it.</p>
        </div>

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
              void onConfirm(verse.verseKey);
            }}
            disabled={loading}
          >
            {loading ? "Leaving..." : "Confirm Leave"}
          </button>
        </div>
      </div>
    </div>
  );
}
