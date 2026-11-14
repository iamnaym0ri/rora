import { useEffect, useRef, useState } from "react";
import { useDismissLayer } from "../../../platform/useDismissLayer.js";
import useModalFocus from "../../mobile/useModalFocus.js";

// Release 2.2.19 (owner item 19): the dialog scrolls inside itself when it is taller than the screen (its buttons were
// out of reach on a small phone), Android's Back closes it, and it names the Verse by its name rather than
// "Name (template_key)". Leaving is only offered for a Verse you don't own (VerseJoinedManager).
export default function LeaveVerseModal({
  open,
  verse,
  loading = false,
  onClose,
  onConfirm,
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const dialogRef = useRef(null);
  const verseResetKey = `${verse?.verseKey || ""}:${verse?.verseId || ""}`;
  const visible = Boolean(open && verse);
  const close = () => { if (!loading) onClose?.(); };

  useEffect(() => {
    setAcknowledged(false);
  }, [open, verseResetKey]);

  useDismissLayer(visible, close);
  useModalFocus({ active: visible, containerRef: dialogRef, onEscape: close });

  if (!visible) return null;
  // `label` is the display name Join Manager lists (useJoinedVerseList.joinedVerseLabel); `name` can be a bare slug.
  const verseName = String(verse.label || verse.name || "").trim() || "This Verse";

  return (
    <div className="main-verse-settings-modal-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close();
    }}>
      <div
        ref={dialogRef}
        className="main-verse-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-verse-title"
        aria-describedby="leave-verse-subtitle"
      >
        <div className="main-verse-settings-modal-head">
          <h3 id="leave-verse-title">Leave Verse</h3>
          <button type="button" onClick={close} disabled={loading}>Close</button>
        </div>

        <p id="leave-verse-subtitle" className="main-verse-settings-modal-subtitle">{verseName}</p>

        <div className="main-verse-settings-modal-copy">
          <p>Leaving this verse deactivates your subaccount and starts a 30-day retention window.</p>
          <p>If you rejoin this verse within 30 days, your subaccount data is restored.</p>
          <p>If you do not rejoin before the window ends, your subaccount data is wiped and you start fresh.</p>
        </div>

        <label className="main-verse-settings-modal-ack">
          <input
            type="checkbox"
            className="main-verse-settings-check"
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
            onClick={close}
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
