import useVerseEngagement from './useVerseEngagement.js';
import VerseLikeIcon from '../components/VerseLikeIcon.jsx';
import { compactCount } from '../utils/verseCardData.js';

// Release 2.2.19l (owner, 20 Nov): the Verse overlay's like, a plain heart with the Verse's like count on its right.
// Both answer at once from the shared engagement store (the one the card's heart uses), which sends one request at a
// time and puts the heart and the count back if the server refuses. A built-in Verse without an id has no count.
export default function VerseDetailLike({ verseId, likedWithoutId = false, onToggle }) {
  const model = useVerseEngagement(verseId, undefined, { overlay: true });
  const stats = verseId ? model.item?.stats : null;
  const liked = verseId ? stats?.viewerLiked === true : likedWithoutId === true;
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
