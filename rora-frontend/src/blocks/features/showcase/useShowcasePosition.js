import { useLayoutEffect, useRef } from 'react';
import { restoreElementScroll } from '../../../platform/restoreElementScroll.js';

const SELECTOR = '[data-showcase-scroll-owner], [data-showcase-position], .sw-reel, .sp-track, .sp-gallerytrack';

// Per mounted account/Verse/layout and URL coordinate. Vertical owners and
// horizontal collections keep separate positions. No durable cross-user cache.
export default function useShowcasePosition(rootRef, scope, route, enabled) {
  const positions = useRef(new Map());
  useLayoutEffect(() => { positions.current.clear(); }, [scope]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return undefined;
    const saved = positions.current.get(route) || new Map();
    positions.current.set(route, saved);
    const attached = new Map();
    const scan = () => {
      [...root.querySelectorAll(SELECTOR)].forEach((node, index) => {
        if (attached.has(node)) return;
        const key = node.getAttribute('data-showcase-position') || node.getAttribute('data-role')
          || (node.hasAttribute('data-showcase-scroll-owner') ? 'canvas' : `${node.className}:${index}`);
        const prior = saved.get(key) || { top: 0, left: 0 };
        const cancel = restoreElementScroll(node, prior.top);
        node.scrollLeft = prior.left;
        const remember = () => saved.set(key, { top: node.scrollTop, left: node.scrollLeft });
        node.addEventListener('scroll', remember, { passive: true });
        attached.set(node, () => { cancel(); node.removeEventListener('scroll', remember); });
      });
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); attached.forEach(cleanup => cleanup()); };
  }, [enabled, rootRef, scope, route]);
}
