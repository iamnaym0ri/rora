import { useRef } from 'react';
import useVerseEngagement from './useVerseEngagement.js';
import VerseLikeIcon from '../components/VerseLikeIcon.jsx';
import { compactCount } from '../utils/verseCardData.js';
import { useDoubleTapAction } from '../../utils/useDoubleTapAction.js';

function useOverlayLike(verseId, likedWithoutId) {
  const model = useVerseEngagement(verseId, undefined, { overlay: true });
  const stats = verseId ? model.item?.stats : null;
  const liked = verseId ? stats?.viewerLiked === true : likedWithoutId === true;
  return { model, stats, liked };
}

// Release 2.2.19l (owner, 20 Nov): the Verse overlay's like, a plain heart with the Verse's like count on its right.
// Both answer at once from the shared engagement store (the one the card's heart uses), which sends one request at a
// time and puts the heart and the count back if the server refuses. A built-in Verse without an id has no count.
export default function VerseDetailLike({ verseId, likedWithoutId = false, onToggle }) {
  const { model, stats, liked } = useOverlayLike(verseId, likedWithoutId);
  const total = stats ? Number(stats.likeCount || 0) : null;
  return (
    <button
      type="button"
      className={`main-verse-detail-like${liked ? ' is-on' : ''}`}
      disabled={Boolean(verseId) && !model.item}
      aria-pressed={liked}
      aria-label={`${liked ? 'Unlike' : 'Like'} Verse${total == null ? '' : `, ${total.toLocaleString()} likes`}`}
      onClick={() => onToggle?.(!liked)}
    >
      <VerseLikeIcon active={liked} />
      {total == null ? null : <span className="main-verse-detail-like-count" aria-hidden="true">{compactCount(total)}</span>}
    </button>
  );
}

// Release 2.2.19l (owner, 20 Nov: "Allow double tapping to unlike or like instantly"): the layer over the overlay's
// picture. A double tap likes, and on a liked Verse unlikes, at once through the same store as the heart, which
// answers with its own motion. Unlike a card's double tap (2.2.18 item 21), it goes both ways. A single tap does
// nothing; until the Verse's counts are in, or where it cannot be liked, the picture ignores taps.
export function VerseDetailLikeArea({ verseId, likedWithoutId = false, onToggle }) {
  const { model, liked } = useOverlayLike(verseId, likedWithoutId);
  const likedRef = useRef(liked);
  likedRef.current = liked;
  const tap = useDoubleTapAction({
    enabled: verseId ? Boolean(model.item?.viewer?.canLike) : true,
    maxDelay: 240,
    onDoubleTap: () => onToggle?.(!likedRef.current),
  });
  return (
    <span
      className="main-verse-detail-like-area"
      aria-hidden="true"
      onDoubleClick={tap.onDoubleClick}
      onTouchStart={tap.onTouchStart}
      onTouchMove={tap.onTouchMove}
      onTouchEnd={tap.onTouchEnd}
      onTouchCancel={tap.onTouchCancel}
    />
  );
}
