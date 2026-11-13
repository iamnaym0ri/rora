import useVerseEngagement from './useVerseEngagement.js';
import { useDoubleTapAction } from '../../utils/useDoubleTapAction.js';
import { failRora } from '../../platform/confirmRora.js';

// Release 2.2.18 (owner item 21): the open control over a Verse card's picture. One tap opens it as before (after the
// 240ms a second tap may take); a double tap likes the Verse and never unlikes it, and the card's own heart pops
// (VerseEngagementActions). Until the Verse's counts are in, or where it cannot be liked, a tap simply opens.
export default function VerseCardTapArea({ verseId, onOpen, className, ariaLabel, style, children }) {
  const model = useVerseEngagement(verseId);
  const canLike = Boolean(verseId && model.item?.viewer?.canLike);
  const tap = useDoubleTapAction({
    enabled: canLike,
    maxDelay: 240,
    onSingleTap: onOpen,
    onDoubleTap: () => { void model.like({ want: true }).catch(error => failRora(error.message)); },
  });
  return <button type="button" className={className} style={style} aria-label={ariaLabel}
    onClick={tap.onClick} onDoubleClick={tap.onDoubleClick}
    onTouchStart={tap.onTouchStart} onTouchMove={tap.onTouchMove} onTouchEnd={tap.onTouchEnd} onTouchCancel={tap.onTouchCancel}>
    {children}
  </button>;
}
