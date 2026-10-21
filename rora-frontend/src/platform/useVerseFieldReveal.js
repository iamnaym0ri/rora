import { useLayoutEffect } from 'react';

const EDITABLE = 'input:not([type=file]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true]';

// Adapt the existing contained form reveal to Verse pages with nested live
// scrollports. The runtime's keyboard hook owns geometry; this owns only the
// focused field's inner scroll. User scrolling wins until another focus.
export default function useVerseFieldReveal(rootRef, enabled) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return undefined;
    let field = null, scroller = null, retired = false, frame = 0;
    const reveal = () => {
      frame = 0;
      if (retired || !field?.isConnected || document.activeElement !== field || field.closest('[inert]') || !scroller?.isConnected) return;
      const bounds = scroller.getBoundingClientRect();
      if (!bounds.height) return;
      const top = bounds.top + scroller.clientTop + 8;
      const bottom = bounds.top + scroller.clientTop + scroller.clientHeight - 8;
      const form = field.closest('form');
      // Include the existing submit row when it fits. Large forms retain their
      // own scroll range; never move an entire long form above the viewport.
      const target = form && scroller.contains(form) && form.getBoundingClientRect().height <= bottom - top ? form : field;
      const rect = target.getBoundingClientRect();
      const delta = rect.height > bottom - top ? rect.top - top
        : rect.bottom > bottom ? rect.bottom - bottom : rect.top < top ? rect.top - top : 0;
      if (Math.abs(delta) > 1) scroller.scrollTop += delta;
    };
    const schedule = () => { if (!retired && !frame) frame = requestAnimationFrame(reveal); };
    const resize = new ResizeObserver(schedule);
    const focus = () => {
      const next = document.activeElement;
      if (!root.contains(next) || !next.matches?.(EDITABLE)) return;
      resize.disconnect();
      field = next; scroller = next.parentElement; retired = false;
      while (scroller && root.contains(scroller) && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      if (!root.contains(scroller)) scroller = null;
      resize.observe(field);
      if (scroller) resize.observe(scroller);
      schedule();
    };
    const retire = () => { retired = true; cancelAnimationFrame(frame); frame = 0; };
    const key = event => {
      if (!event.target.matches?.(EDITABLE) && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) retire();
    };
    const shell = root.closest('.rora-verse-runtime');
    let previousCover = 0;
    const mutation = new MutationObserver(() => {
      const cover = parseFloat(shell.style.getPropertyValue('--mobile-keyboard-inset')) || 0;
      if (cover > 0 && previousCover === 0) focus();
      previousCover = cover;
      schedule();
    });
    if (shell) mutation.observe(shell, { attributes: true, attributeFilter: ['style'] });
    root.addEventListener('focusin', focus);
    root.addEventListener('input', schedule);
    root.addEventListener('keydown', key);
    root.addEventListener('wheel', retire, { passive: true });
    root.addEventListener('touchmove', retire, { passive: true });
    focus();
    return () => {
      retire(); resize.disconnect(); mutation.disconnect();
      root.removeEventListener('focusin', focus);
      root.removeEventListener('input', schedule);
      root.removeEventListener('keydown', key);
      root.removeEventListener('wheel', retire);
      root.removeEventListener('touchmove', retire);
    };
  }, [enabled, rootRef]);
}
