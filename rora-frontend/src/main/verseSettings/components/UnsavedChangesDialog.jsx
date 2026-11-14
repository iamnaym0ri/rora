import { useRef } from "react";
import { useDismissLayer } from "../../../platform/useDismissLayer.js";
import useModalFocus from "../../mobile/useModalFocus.js";

// Release 2.2.19 (owner item 19): leaving Verse Settings (its back button, the edge swipe, Android's Back) with
// switches changed but not saved asks first, instead of dropping them without a word. Keep editing is the safe
// default: it is what Back, Escape and a tap outside the dialog do.
export default function UnsavedChangesDialog({ open, saving = false, count = 0, onKeepEditing, onDiscard, onSave }) {
  const dialogRef = useRef(null);
  const keep = () => { if (!saving) onKeepEditing?.(); };
  useDismissLayer(open, keep);
  useModalFocus({ active: open, containerRef: dialogRef, onEscape: keep });
  if (!open) return null;

  return (
    <div className="main-verse-settings-modal-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) keep();
    }}>
      <div
        ref={dialogRef}
        className="main-verse-settings-modal is-compact"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="verse-settings-unsaved-title"
        aria-describedby="verse-settings-unsaved-copy"
      >
        <div className="main-verse-settings-modal-head">
          <h3 id="verse-settings-unsaved-title">Save your changes?</h3>
        </div>
        <p id="verse-settings-unsaved-copy" className="main-verse-settings-modal-subtitle">
          {count === 1 ? "One section has" : `${count} sections have`} changes that aren&apos;t saved yet.
        </p>
        <div className="main-verse-settings-modal-actions is-stacked">
          <button type="button" className="main-verse-settings-modal-btn is-primary" disabled={saving} onClick={onSave}>
            {saving ? "Saving..." : "Save and leave"}
          </button>
          <button type="button" className="main-verse-settings-modal-btn is-danger" disabled={saving} onClick={onDiscard}>
            Discard changes
          </button>
          <button type="button" className="main-verse-settings-modal-btn" disabled={saving} onClick={keep}>
            Keep editing
          </button>
        </div>
      </div>
    </div>
  );
}
