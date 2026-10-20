import { useLayoutEffect } from 'react';
import { nativeKeyboardCover, nativeKeyboardReports, onNativeKeyboard } from '../../platform/nativeKeyboard.js';

// A keyboard covers a bottom sheet; it must not reposition or resize its
// surface. Only its active field and Send island become a floating toolbar.
export default function useAnchoredSheetKeyboard(surfaceRef, enabled, host) {
  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!enabled || !surface || !window.matchMedia('(max-width: 599.98px)').matches) return undefined;
    const viewport = window.visualViewport;
    const layer = surface.closest('.main-share-sheet-overlay, .main-mobile-sheet-layer, .main-surface-modal-overlay');
    const previousReveal = surface.getAttribute('data-field-reveal');
    const previousAnimation = surface.style.animation;
    surface.setAttribute('data-field-reveal', 'contained');
    let layoutHeight = window.innerHeight, restingHeight = null, frozenHeight = null, frame = 0;
    const pinned = new Map();
    const restore = () => {
      for (const [element, style] of pinned) {
        element.style.cssText = style;
        element.removeAttribute('data-keyboard-toolbar');
      }
      pinned.clear();
      surface.classList.remove('is-keyboard-anchored');
      surface.style.removeProperty('--anchored-sheet-height');
      frozenHeight = null;
    };
    const pin = (element, top, width, left) => {
      if (!pinned.has(element)) pinned.set(element, element.style.cssText);
      element.setAttribute('data-keyboard-toolbar', 'true');
      Object.assign(element.style, { position: 'fixed', top: `${top}px`, bottom: 'auto', left: `${left}px`,
        width: `${width}px`, margin: '0', boxSizing: 'border-box', zIndex: '10' });
    };
    const sync = () => {
      frame = 0;
      const bottom = Math.min(viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
        nativeKeyboardReports() ? window.innerHeight - nativeKeyboardCover() : Infinity);
      const covered = layoutHeight - bottom > 80;
      const field = document.activeElement;
      if (!covered) {
        restore();
        restingHeight = surface.getBoundingClientRect().height;
        layoutHeight = window.innerHeight;
        layer?.style.setProperty('--sheet-layout-height', `${layoutHeight}px`);
        return;
      }
      if (!surface.contains(field) || !field.matches?.('input, textarea, [contenteditable="true"]')) return;
      if (frozenHeight === null) frozenHeight = restingHeight || surface.getBoundingClientRect().height;
      // Do not replay the entry animation when the keyboard closes.
      surface.style.animation = 'none';
      surface.style.setProperty('--anchored-sheet-height', `${frozenHeight}px`);
      surface.classList.add('is-keyboard-anchored');
      const toolbar = field.closest('.main-share-recipient-search, .main-mobile-sheet-footer, .main-comments-input-row') || field;
      const island = surface.querySelector('.main-share-send-island');
      for (const [element, style] of pinned) {
        if (element !== toolbar && element !== island) {
          element.style.cssText = style; element.removeAttribute('data-keyboard-toolbar'); pinned.delete(element);
        }
      }
      const bounds = surface.getBoundingClientRect(), left = bounds.left + 14, width = bounds.width - 28;
      const sendHeight = island && !toolbar.contains(island) ? island.offsetHeight : 0;
      if (sendHeight) pin(island, bottom - sendHeight - 8, width, left);
      pin(toolbar, bottom - sendHeight - toolbar.offsetHeight - (sendHeight ? 16 : 8), width, left);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
    const focusIn = () => {
      // Fonts, validation and additional form fields can change an open
      // sheet's resting size without a viewport resize. Capture that settled
      // size synchronously, before the focus opens the keyboard.
      const bottom = Math.min(viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
        nativeKeyboardReports() ? window.innerHeight - nativeKeyboardCover() : Infinity);
      if (layoutHeight - bottom <= 80) restingHeight = surface.getBoundingClientRect().height;
      schedule();
    };
    layer?.style.setProperty('--sheet-layout-height', `${layoutHeight}px`);
    surface.addEventListener('focusin', focusIn);
    viewport?.addEventListener('resize', schedule); viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    const unsubscribe = onNativeKeyboard(schedule);
    sync();
    return () => {
      cancelAnimationFrame(frame); unsubscribe(); restore();
      surface.removeEventListener('focusin', focusIn);
      viewport?.removeEventListener('resize', schedule); viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      layer?.style.removeProperty('--sheet-layout-height');
      surface.style.animation = previousAnimation;
      if (previousReveal === null) surface.removeAttribute('data-field-reveal'); else surface.setAttribute('data-field-reveal', previousReveal);
    };
  }, [surfaceRef, enabled, host]);
}
