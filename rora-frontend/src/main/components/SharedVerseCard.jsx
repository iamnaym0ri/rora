import VersePostPresentation from '../profileLibrary/VersePostPresentation.jsx';

export default function SharedVerseCard({ card, onPreview, onAuthor }) {
  if (!card) return null;
  const verse = { ...card, stats: { ...card.stats, memberCount: card.memberCount } };
  return <div className="main-profile-card-placement">
    <VersePostPresentation verse={verse} owner={card.author} shared
      packet={{ verse: { verseId: card.verseId, verseName: card.name, recipeKey: card.recipeKey } }}
      onAuthor={card.author?.tappable === true ? onAuthor : undefined} />
    {onPreview ? <button type="button" className="main-shared-profile-open" onClick={onPreview}>Preview</button> : null}
  </div>;
}
