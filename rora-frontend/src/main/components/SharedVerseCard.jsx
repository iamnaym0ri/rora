import { verseDisplayPacket } from '../utils/verseDisplay.js';
import VersePostPresentation, { VersePostStats } from '../profileLibrary/VersePostPresentation.jsx';

// Release 2.2.18 (owner item 3): a Verse shared in a DM is the owner's profile Verse post, card for card: the same
// header (owner, name, audience line), stats row and "Preview Verse" button. The counts are display only here.
// The audience line is the post's own when the server sends it (`card.publication`), else the profile's default.
export default function SharedVerseCard({ card, onPreview, onAuthor }) {
  if (!card) return null;
  const verse = { ...card, stats: { ...card.stats, memberCount: card.memberCount } };
  return <div className="main-profile-card-placement">
    <VersePostPresentation verse={verse} owner={card.author || {}} shared publication={card.publication || {}}
      packet={verseDisplayPacket(card)}
      onAuthor={card.author?.tappable === true ? onAuthor : undefined}>
      <VersePostStats stats={verse.stats} onPreview={onPreview} verseName={card.name || ''} />
    </VersePostPresentation>
  </div>;
}
