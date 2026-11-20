import VerseDescription from '../engagement/VerseDescription.jsx';
import VerseDetailLike, { VerseDetailLikeArea } from '../engagement/VerseDetailLike.jsx';
import VerseFavouriteIcon from '../components/VerseFavouriteIcon.jsx';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../utils/verseDisplay.js';
import './verseDetailSheet.css';

export const VERSE_DETAIL_TITLE_ID = 'main-verses-mobile-detail-title';

// Release 2.2.19l (owner, 20 Nov): the overlay a Verse card's tap opens is the Verse's picture, from under a thin
// handle to the very bottom of the screen (no header, no X). Its controls sit on the picture's top right in one
// row: Enter (joined), Preview, the heart and its count, the favourite star (joined). A double tap on the picture
// likes or unlikes. The title, larger, sits on the picture above the description. `actions` are the Hub's own
// (buildVerseActions), so each button does exactly what it did before; `Backdrop` draws the picture as the cards do
// (VerseHeroBackdrop: protected media, plain black without a picture).
export default function VerseDetailSheetContent({ descriptor, actions = [], Backdrop, verseId, liked = false, onLike, onClose }) {
  const byKey = Object.fromEntries(actions.map(action => [action.key, action]));
  const pill = (action) => action ? (
    <button
      type="button"
      className="main-verse-detail-pill"
      disabled={action.disabled}
      aria-disabled={action.unavailable || undefined}
      onClick={() => {
        action.onClick?.();
        if (action.variant === 'primary' && !action.unavailable) onClose?.();
      }}
    >
      {action.label}
    </button>
  ) : null;
  const favourite = byKey.fav;
  const favourited = typeof descriptor.isFavourite === 'boolean' ? descriptor.isFavourite : descriptor.favourited === true;
  const dismiss = byKey.dismiss;
  return (
    <Backdrop className="main-verse-detail-media" image={descriptor.heroImage}>
      <VerseDetailLikeArea verseId={verseId} likedWithoutId={liked} onToggle={onLike} />
      <div className="main-verse-detail-controls">
        {pill(byKey.open)}
        {pill(byKey.preview)}
        <VerseDetailLike verseId={verseId} likedWithoutId={liked} onToggle={onLike} />
        {favourite ? (
          <button
            type="button"
            className={`main-verses-mobile-favourite main-verse-detail-favourite${favourited ? ' is-on' : ''}`}
            disabled={favourite.disabled}
            aria-pressed={favourited}
            aria-label={favourited ? 'Unfavourite verse' : 'Favourite verse'}
            onClick={() => favourite.onClick?.()}
          >
            <VerseFavouriteIcon active={favourited} />
          </button>
        ) : null}
      </div>
      <div className="main-verse-detail-copy">
        <NativeVerseTitle as="h2" id={VERSE_DETAIL_TITLE_ID} className="main-verse-detail-title" packet={verseDisplayPacket(descriptor.raw)}>
          {descriptor.title}
        </NativeVerseTitle>
        <VerseDescription as="p" className="main-verse-detail-desc" verse={descriptor.raw} />
        {dismiss ? (
          <button type="button" className="main-verse-detail-dismiss" onClick={() => dismiss.onClick?.()}>{dismiss.label}</button>
        ) : null}
      </div>
    </Backdrop>
  );
}
