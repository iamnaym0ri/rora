import { useState, useCallback, useEffect } from "react";
import { Lock } from "lucide-react";
import axios from "../../../axios.jsx";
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

export default function SharedBoardCard({
  sharedContent,
  senderDisplayName,
  isInVerse,
  onRequestJoinVerse,
  onDeepLinkToBoard,
}) {
  const navTarget = sharedContent?.navTarget || {};
  const verseType = String(navTarget.verseType || sharedContent?.verseType || "").toLowerCase();
  const verseId = navTarget.verseId ?? sharedContent?.verseId ?? null;
  const boardId = String(navTarget.boardId || sharedContent?.contentId || "");

  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!boardId) { setLoading(false); return; }
    let cancelled = false;

    (async () => {
      try {
        const res = await axios.get(`/verses/boards/${boardId}`, {
          params: { verseType: verseType || undefined, verseId: verseId || undefined },
        });
        if (!cancelled) setBoard(res.data?.board || null);
      } catch {
        // Fallback to sharedContent data
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [boardId, verseId, verseType]);

  // Use enriched sharedContent fields (from backend) as immediate fallback before API fetch
  const boardName = board?.name || board?.title || sharedContent?.boardName || sharedContent?.contentPreview || sharedContent?.text || "Board";
  const itemCount = board?.itemCount ?? board?.item_count ?? sharedContent?.itemCount ?? (Array.isArray(board?.items) ? board.items.length : null);
  const isPrivate = board?.is_private === true || board?.private === true || sharedContent?.isPrivate === true;

  const coverUrl =
    board?.displayImageUrl ||
    board?.cover_image_url ||
    board?.coverUrl ||
    board?.cover ||
    sharedContent?.displayImageUrl ||
    (Array.isArray(board?.items) && board.items[0]
      ? (board.items[0].mediaUrl || board.items[0].media || board.items[0].coverUrl || board.items[0].thumb || null)
      : null) ||
    null;

  const fontClass = resolveVerseFontClass(verseType);
  const verseDisplayName = resolveVerseDisplayName(verseType);

  const handleClick = useCallback(() => {
    if (!isInVerse) {
      onRequestJoinVerse?.();
    } else {
      onDeepLinkToBoard?.();
    }
  }, [isInVerse, onRequestJoinVerse, onDeepLinkToBoard]);

  if (loading) {
    return (
      <div className="shared-board-card">
        <div className="shared-board-card-loading">Loading board...</div>
      </div>
    );
  }

  return (
    <div className="shared-board-card" onClick={handleClick} role="button" tabIndex={0}>
      <div className={`shared-board-card-verse-label ${fontClass}`}>
        <NativeVerseTitle packet={verseDisplayPacket({...sharedContent,verseId,verseType})}>{verseDisplayName}</NativeVerseTitle>
      </div>

      <div className="shared-board-card-preview">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={boardName}
            className="shared-board-card-img"
            draggable={false}
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="shared-board-card-img-fallback" />
        )}
        <div className="shared-board-card-overlay">
          {isPrivate ? (
            <span className="shared-board-card-lock">
              <Lock size={13} />
            </span>
          ) : null}
          <span className="shared-board-card-name">{boardName}</span>
          {itemCount != null ? (
            <span className="shared-board-card-count">{itemCount}</span>
          ) : null}
        </div>
      </div>

      <div className="shared-board-card-cta">
        click to view {senderDisplayName || "their"}{senderDisplayName && senderDisplayName !== "your" ? "\u2019s" : ""} board
      </div>
    </div>
  );
}
