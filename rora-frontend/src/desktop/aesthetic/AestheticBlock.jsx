import { useLayoutEffect, useRef } from 'react';
import { useVerse } from '../../verseContext.js';
import AestheticNavbar from './AestheticNavbar.jsx';
import AestheticFeed from './AestheticFeed.jsx';
import AestheticExplore from './AestheticExplore.jsx';
import AestheticActivity from './AestheticActivity.jsx';
import MasonryFeed from '../../largeScreen/aesthetic/MasonryFeed.jsx';
import useOverlayReturnFocus from './useOverlayReturnFocus.js';
import './aesthetic-desktop.css';

const presentations = { navbar: AestheticNavbar, aestheticFeed: AestheticFeed, explore: AestheticExplore, activity: AestheticActivity };
const scopes = new WeakMap();

// These are desktop presentation variants of the current components. The
// canonical provider, intents, authority and all other blocks stay current.
export default function AestheticBlock({ type, original: Original, blockProps }) {
  const { verseName, routeState } = useVerse();
  const anchor = useRef(null);
  const aesthetic = ['aesthetic', 'aesthetics'].includes(String(verseName).toLowerCase());
  const Presentation = aesthetic ? presentations[type] : null;
  useOverlayReturnFocus(anchor, Boolean(Presentation && type === 'navbar' && blockProps.ui?.mode !== 'vertical'), Boolean(routeState?.overlayOverride));

  useLayoutEffect(() => {
    const root = anchor.current?.closest('.rora-verse-runtime');
    if (!root || !Presentation) return undefined;
    scopes.set(root, (scopes.get(root) || 0) + 1);
    root.setAttribute('data-aesthetic-large', 'desktop');
    return () => {
      const remaining = (scopes.get(root) || 1) - 1;
      if (remaining) scopes.set(root, remaining);
      else {
        scopes.delete(root);
        root.removeAttribute('data-aesthetic-large');
      }
    };
  }, [Presentation]);

  if (!Presentation) return <Original {...blockProps} />;
  return <div ref={anchor} style={{ display: 'contents' }}>{type === 'aestheticFeed'
    ? <MasonryFeed><Presentation {...blockProps} /></MasonryFeed>
    : <Presentation {...blockProps} />}</div>;
}
