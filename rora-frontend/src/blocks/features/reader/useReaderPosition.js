import { useLayoutEffect, useRef } from 'react';
import { restoreElementScroll } from '../../../platform/restoreElementScroll.js';

// Mount/account/Verse/layout scoped: no durable cache can revive a former
// session. Refreshes of the same route never overwrite the user's position.
export default function useReaderPosition({ mainRef, scope, route, enabled }) {
  const positions = useRef(new Map());
  useLayoutEffect(() => { positions.current.clear(); }, [scope]);
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const scroller = mainRef.current?.closest('.rd-scroll');
    if (!scroller) return undefined;
    const cancel = restoreElementScroll(scroller, positions.current.get(route) || 0);
    const remember = () => positions.current.set(route, scroller.scrollTop);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => { cancel(); scroller.removeEventListener('scroll', remember); };
  }, [enabled, mainRef, scope, route]);
}
