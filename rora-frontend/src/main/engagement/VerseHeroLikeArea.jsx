import useVerseEngagement from './useVerseEngagement.js';
import { useDoubleTapAction } from '../../utils/useDoubleTapAction.js';
import { failRora } from '../../platform/confirmRora.js';
import { verseHeroLikeTap } from './verseHeroLike.js';

// Release 2.2.19 (owner item 13): the layer over the preview hero's picture that a double tap likes through.
export default function VerseHeroLikeArea({ verseId }) {
  const model = useVerseEngagement(verseId);
  const tap = useDoubleTapAction(verseHeroLikeTap(verseId, model, failRora));
  return <span className="main-verse-hero-like-area" aria-hidden="true" onDoubleClick={tap.onDoubleClick}
    onTouchStart={tap.onTouchStart} onTouchMove={tap.onTouchMove} onTouchEnd={tap.onTouchEnd} onTouchCancel={tap.onTouchCancel} />;
}
