import { useEffect, useRef } from 'react';
import { overlayOpen, startsOnSideways, trackSidewaysSwipe } from '../../mobile/swipeGestures.js';

const IGNORE = 'button, a, label, option, [data-message-carousel], .shared-post-card-media, .shared-post-overlay-media, .main-chat-media-grid, .main-message-composer';
const selecting = () => Boolean(window.getSelection()?.toString());

export function phoneListDestination(tab, dx) {
  if (!['dms', 'lookInto'].includes(tab) || !Number.isFinite(dx) || Math.abs(dx) < 60) return null;
  if (dx < 0) return tab === 'dms' ? 'lookInto' : null;
  return tab === 'lookInto' ? 'dms' : 'back';
}

export default function usePhoneListNavigation({ enabled, surfaceRef, tab, onDms, onLookInto, onBack }) {
  const latest = useRef(null);
  latest.current = { enabled, tab, onDms, onLookInto, onBack };
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!enabled || !surface) return undefined;
    let startedTab = null;
    return trackSidewaysSwipe(surface, {
      canStart(target, touch) {
        startedTab = null;
        // Native/browser edge navigation owns both edges. Text selection and
        // sideways media retain their own gestures everywhere.
        if (!latest.current.enabled || touch.clientX <= 32 || touch.clientX >= window.innerWidth - 32
          || overlayOpen() || selecting() || startsOnSideways(target, surface, IGNORE)) return false;
        startedTab = latest.current.tab;
        return true;
      },
      onRelease(dx) {
        const start = startedTab; startedTab = null;
        const current = latest.current;
        if (!surface.isConnected || !current.enabled || current.tab !== start || overlayOpen() || selecting()) return;
        const destination = phoneListDestination(start, dx);
        if (destination === 'lookInto') current.onLookInto();
        else if (destination === 'dms') current.onDms();
        else if (destination === 'back') current.onBack();
      },
    });
  }, [enabled, surfaceRef]);
}
