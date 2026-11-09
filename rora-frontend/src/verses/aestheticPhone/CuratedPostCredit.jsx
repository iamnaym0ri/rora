import { curatedPostCredit } from './curatedPosts.js';

export default function CuratedPostCredit({ post }) {
  const credit = curatedPostCredit(post);
  if (!credit) return null;
  return <div className="av-phone-curatedCredit" data-role="curated-post-credit">
    <strong>{credit.label}</strong>
    {credit.text && (credit.sourceUrl
      ? <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{credit.text}</a>
      : <span>{credit.text}</span>)}
    <div>
      {credit.creatorUrl && <a href={credit.creatorUrl} target="_blank" rel="noopener noreferrer">{credit.creatorName || 'Photographer'}</a>}
      {credit.licenseUrl && <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.licenseName || 'License'}</a>}
    </div>
  </div>;
}
