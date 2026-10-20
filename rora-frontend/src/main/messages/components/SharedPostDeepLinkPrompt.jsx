import useDismissLayer from "../../../platform/useDismissLayer.js";
import { X } from "lucide-react";
import { getVerseMeta } from "../../utils/verseVisuals.js";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';

function resolveVerseDisplayName(verseType) {
  const key = String(verseType || "").trim();
  if (!key) return "this verse";
  const meta = getVerseMeta(key);
  return meta?.displayName || `${key.charAt(0).toUpperCase()}${key.slice(1)} Verse`;
}

function resolveVerseFontClass(verseType) {
  const meta = getVerseMeta(verseType);
  return meta?.fontClass || "verse-font-default";
}

export default function SharedPostDeepLinkPrompt({
  open,
  verseType,
  isMember,
  canAutoJoin = true,
  busy,
  onConfirm,
  onJoinAndOpen,
  onClose,
}) {
  useDismissLayer(Boolean(open), onClose);
  if (!open) return null;

  const verseDisplayName = resolveVerseDisplayName(verseType);
  const fontClass = resolveVerseFontClass(verseType);
  const primaryLabel = isMember || !canAutoJoin
    ? (busy ? "Opening..." : "Open post")
    : (busy ? "Joining..." : "Join and open");

  return (
    <div className="shared-post-deeplink-overlay" role="dialog" aria-modal="true" aria-label="Open shared verse post"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div className="shared-post-deeplink-card">
        <button type="button" className="shared-post-deeplink-close" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>

        <div className={`shared-post-deeplink-verse ${fontClass}`}>
          <NativeVerseTitle packet={verseDisplayPacket({verseType,name:verseDisplayName})}>{verseDisplayName}</NativeVerseTitle>
        </div>

        <h3>{isMember || !canAutoJoin ? "Open this content in the Verse?" : "Join this verse to open the post?"}</h3>
        <p>
          {isMember || !canAutoJoin
            ? "You will leave Messages and land on the exact shared content. The Verse will enforce its current access rules when it opens."
            : "Joining unlocks the post, then Rora will take you straight to it so you can interact with it."}
        </p>

        <div className="shared-post-deeplink-actions">
          <button
            type="button"
            className="shared-post-deeplink-primary"
            onClick={isMember || !canAutoJoin ? onConfirm : onJoinAndOpen}
            disabled={busy}
          >
            {primaryLabel}
          </button>
          <button type="button" className="shared-post-deeplink-secondary" onClick={onClose} disabled={busy}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
