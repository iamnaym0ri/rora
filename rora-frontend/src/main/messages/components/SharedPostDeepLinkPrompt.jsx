import { X } from "lucide-react";
import { getVerseMeta } from "../../utils/verseVisuals.js";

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
  busy,
  onConfirm,
  onJoinAndOpen,
  onClose,
}) {
  if (!open) return null;

  const verseDisplayName = resolveVerseDisplayName(verseType);
  const fontClass = resolveVerseFontClass(verseType);
  const primaryLabel = isMember
    ? (busy ? "Opening..." : "Open post")
    : (busy ? "Joining..." : "Join and open");

  return (
    <div className="shared-post-deeplink-overlay" role="dialog" aria-modal="true" aria-label="Open shared verse post">
      <div className="shared-post-deeplink-card">
        <button type="button" className="shared-post-deeplink-close" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>

        <div className={`shared-post-deeplink-verse ${fontClass}`}>
          {verseDisplayName}
        </div>

        <h3>{isMember ? "Open this post in the verse?" : "Join this verse to open the post?"}</h3>
        <p>
          {isMember
            ? "You will leave Messages and land on the shared post so you can like, comment, view, or share it there."
            : "Joining unlocks the post, then Rora will take you straight to it so you can interact with it."}
        </p>

        <div className="shared-post-deeplink-actions">
          <button
            type="button"
            className="shared-post-deeplink-primary"
            onClick={isMember ? onConfirm : onJoinAndOpen}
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
