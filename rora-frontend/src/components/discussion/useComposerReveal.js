import { useLayoutEffect } from 'react';

// Reveal only inside the owning scroller. The keyboard, sheet detent and font
// can all change its bounds after focus; observe those bounds, not a timer.
// Once the reader starts scrolling, their position wins for this edit visit.
export default function useComposerReveal(formRef, activeKey) {
  useLayoutEffect(() => {
    if (!activeKey) return undefined;
    const form = formRef.current;
    const field = form?.querySelector('textarea');
    if (!form?.isConnected || !field) return undefined;
    let scroller = form.parentElement;
    while (scroller && scroller !== document.body && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller || scroller === document.body) scroller = null;
    let retired = false, frame = 0;
    const shell = form.closest('.main-shell-root, .rora-verse-runtime');
    const reveal = () => {
      frame = 0;
      if (retired || !form.isConnected || !scroller?.isConnected || form.hidden) return;
      const bounds = scroller.getBoundingClientRect();
      if (!bounds.height || !form.getClientRects().length) return;
      const viewport = window.visualViewport;
      const shellStyle = shell && getComputedStyle(shell);
      const pixels = name => { const value = shellStyle?.getPropertyValue(name).trim(); return value?.endsWith('px') ? parseFloat(value) : NaN; };
      const visibleTop = pixels('--mobile-visible-top');
      const visibleHeight = pixels('--mobile-visible-height');
      const top = Math.max(bounds.top + scroller.clientTop, Number.isFinite(visibleTop) ? visibleTop : viewport?.offsetTop || 0) + 8;
      const bottom = Math.min(bounds.top + scroller.clientTop + scroller.clientHeight,
        Number.isFinite(visibleHeight) ? (visibleTop || 0) + visibleHeight : (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight)) - 8;
      if (bottom <= top) return;
      const rect = form.getBoundingClientRect();
      // If enlarged text makes the whole form taller than the available area,
      // reveal its start; the internal scroller still exposes every action.
      const delta = rect.height > bottom - top ? rect.top - top : rect.bottom > bottom ? rect.bottom - bottom : rect.top < top ? rect.top - top : 0;
      if (Math.abs(delta) > 1) scroller.scrollTop += delta;
    };
    const schedule = () => { if (!retired && !frame) frame = requestAnimationFrame(reveal); };
    const stop = () => { retired = true; cancelAnimationFrame(frame); };
    const key = event => { if (!event.target.closest('textarea, input, [contenteditable="true"]') && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) stop(); };
    field.focus({ preventScroll: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(form);
    if (scroller) resize.observe(scroller);
    const mutation = new MutationObserver(schedule);
    if (shell) mutation.observe(shell, { attributes: true, attributeFilter: ['style', 'data-mobile-keyboard'] });
    scroller?.addEventListener('wheel', stop, { passive: true });
    scroller?.addEventListener('touchmove', stop, { passive: true });
    scroller?.addEventListener('keydown', key);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    reveal();
    return () => {
      stop(); resize.disconnect(); mutation.disconnect();
      scroller?.removeEventListener('wheel', stop);
      scroller?.removeEventListener('touchmove', stop);
      scroller?.removeEventListener('keydown', key);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('scroll', schedule);
    };
  }, [formRef, activeKey]);
}

