import { useCallback } from "react";
import { X } from "lucide-react";
import { getVerseMeta } from "../../utils/verseVisuals.js";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';

function resolveVerseFontClass(verseType) {
  if (!verseType) return "verse-font-default";
  const meta = getVerseMeta(verseType);
  return meta?.fontClass || "verse-font-default";
}

function resolveVerseDisplayName(verseType) {
  if (!verseType) return "Verse";
  const meta = getVerseMeta(verseType);
  return meta?.displayName || `${verseType.charAt(0).toUpperCase()}${verseType.slice(1)} Verse`;
}

export default function JoinVerseModal({ open, verseType, onJoin, onClose }) {
  const fontClass = resolveVerseFontClass(verseType);
  const verseDisplayName = resolveVerseDisplayName(verseType);

  const handleBackdrop = useCallback((e) => {
    if (e.target === e.currentTarget) onClose?.();
  }, [onClose]);

  if (!open) return null;

  return (
    <div className="join-verse-modal-overlay" onClick={handleBackdrop}>
      <div className="join-verse-modal-card">
        <button type="button" className="join-verse-modal-close" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>

        <div className={`join-verse-modal-verse-name ${fontClass}`}>
          <NativeVerseTitle packet={verseDisplayPacket({verseType,name:verseDisplayName})}>{verseDisplayName}</NativeVerseTitle>
        </div>

        <p className="join-verse-modal-body">
          You&rsquo;re not in this verse yet. Join to view this board and explore everything inside.
        </p>

        <div className="join-verse-modal-actions">
          <button type="button" className="join-verse-modal-join" onClick={onJoin}>
            Join Verse
          </button>
          <button type="button" className="join-verse-modal-dismiss" onClick={onClose}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
