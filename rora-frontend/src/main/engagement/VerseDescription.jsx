import useVerseIdentity from './useVerseIdentity.js';
import { NO_VERSE_DESCRIPTION, verseDescription } from '../utils/verseDisplay.js';
import { VERSE_RICH_DESCRIPTIONS } from '../contracts/verseMetadata.js';

export default function VerseDescription({ verse, as: Tag = 'span', className = '' }) {
  const row = useVerseIdentity(verse);
  const description = verseDescription(row, VERSE_RICH_DESCRIPTIONS);
  return <Tag className={`${className}${description === NO_VERSE_DESCRIPTION ? ' is-empty' : ''}`.trim()}>{description}</Tag>;
}
