import { useId } from 'react';
import { MobileBottomSheet } from '../../main/mobile/MobileOverlayPrimitives.jsx';
import './commandChoice.css';

// The existing sheet owns focus, dimming and native dismissal. Closing it
// always keeps the draft; only the explicit discard button leaves the page.
export default function CommandLeaveSheet({ open, onKeepEditing, onDiscard, returnFocus }) {
  const id = useId();
  return <div className="cp-choice cp-leave">
    <MobileBottomSheet open={open} onClose={onKeepEditing} returnFocus={returnFocus}
      title="Keep editing?" labelledBy={id} handleLabel="unsaved changes" className="cp-choice-sheet">
      <p>Leaving discards edits in these fields. Submitted changes are kept until their status is confirmed.</p>
      <div className="cp-leave-actions">
        <button type="button" className="cp-leave-primary" onClick={onKeepEditing}>Keep editing</button>
        <button type="button" onClick={onDiscard}>Discard changes</button>
      </div>
    </MobileBottomSheet>
  </div>;
}
