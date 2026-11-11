import { useVerse } from '../../verseContext.js';
import MasonryFeed from '../../largeScreen/aesthetic/MasonryFeed.jsx';

// Owner-authorized iPad feed presentation. Reuse all existing tablet actions;
// the single-post viewer and other sections keep their existing layout.
export default function TabletAestheticFeed({ original: Original, blockProps }) {
  const { tabletSection } = useVerse();
  return <MasonryFeed columnLimit={2} enabled={tabletSection === 'feed'}><Original {...blockProps} /></MasonryFeed>;
}
