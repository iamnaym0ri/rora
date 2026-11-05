import { useLayoutEffect, useRef } from 'react';

// These are the existing focused views, including the full-surface recipes.
// This is presentation only: their own loaders still select/authorize content.
const FOCUS = '.v-postFocus, [data-role="phone-post-focus"], [data-role="reader-view"], [data-role="showcase-workview"], [data-role="entry-ledger"], [data-role="dl-detail"]';
const LAYER = '[aria-modal="true"], dialog[open], .main-mobile-sheet-layer, .main-mobile-drawer-layer, .rora-device-overlay';
const visible = node => node.getClientRects().length > 0
  && !node.closest('[inert], [aria-hidden="true"]')
  && getComputedStyle(node).visibility !== 'hidden';

export default function useFocusLinkLanding(rootRef, location) {
  const pending = useRef(null);
  const lastLink = useRef('');
  useLayoutEffect(() => {
    const verse = location.pathname.match(/^\/verse\/[^/]+/)?.[0];
    const surface = location.pathname.replace(/\/feed\/item\/?$/, '/feed').replace(/\/$/, '');
    const query = new URLSearchParams(location.search);
    const id = query.get('focusPostId') || query.get('work')
      || (/\/feed\/item\/?$/.test(location.pathname) ? query.get('postId') : '');
    const link = id ? `${verse}:${id}` : '';
    if (link && link !== lastLink.current) pending.current = { verse, surface };
    lastLink.current = link;
    if (!verse || (pending.current && (pending.current.verse !== verse || pending.current.surface !== surface))) pending.current = null;
    if (!pending.current) return undefined;

    let frame = 0;
    const align = () => {
      frame = 0;
      const root = rootRef.current;
      if (!pending.current || !root) return;
      const target = [...root.querySelectorAll(FOCUS)].find(visible);
      if (!target) return;
      // A sheet/keyboard already in use wins. Never dismiss it or move focus.
      if ([...document.querySelectorAll(LAYER)].some(node => node !== target
        && !node.contains(target) && visible(node))) return;
      if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;

      const ancestors = [];
      for (let node = target.parentElement; node; node = node.parentElement) {
        ancestors.push([node, node.style.scrollBehavior]);
        node.style.scrollBehavior = 'auto';
      }
      const margin = target.style.scrollMarginTop;
      target.style.scrollMarginTop = `calc(max(env(safe-area-inset-top, 0px), var(--verse-safe-top, 0px)) + ${window.visualViewport?.offsetTop || 0}px)`;
      // Instant landing avoids moving the page under the reader, including
      // prefers-reduced-motion and a site's inherited smooth-scroll setting.
      target.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
      target.style.scrollMarginTop = margin;
      for (const [node, behavior] of ancestors) node.style.scrollBehavior = behavior;
      pending.current = null;
      observer.disconnect();
    };
    const schedule = () => { if (!frame && pending.current) frame = requestAnimationFrame(align); };
    const observer = new MutationObserver(schedule);
    // Entry and lazy recipe content may mount after the URL is consumed. Also
    // resume a deferred landing when a pre-existing overlay closes.
    observer.observe(document.body, { childList: true, subtree: true, attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'inert', 'aria-hidden', 'open'] });
    const retire = () => { pending.current = null; observer.disconnect(); cancelAnimationFrame(frame); };
    document.addEventListener('wheel', retire, { passive: true });
    document.addEventListener('touchmove', retire, { passive: true });
    document.addEventListener('focusout', schedule);
    schedule();
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame);
      document.removeEventListener('wheel', retire);
      document.removeEventListener('touchmove', retire);
      document.removeEventListener('focusout', schedule);
    };
  }, [rootRef, location.pathname, location.search]);
}
