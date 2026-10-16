import { useLayoutEffect, useRef } from 'react';

const EDITABLE = 'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea, select';

// Focus and keyboard geometry can change independently. Reveal within the
// designated form only, without scrollIntoView (which can pan the document).
// A user's scroll retires automatic geometry adjustments until the next
// field focus or keyboard reopening. Text/caret ownership stays native.
export default function useFormFieldReveal({ enabled, scrollerRef, keyboardOpen }) {
  const rearmRef = useRef(null);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!enabled || !scroller) return undefined;
    let field = null, retired = false, frame = 0;
    const reveal = () => {
      frame = 0;
      if (retired || !field?.isConnected || document.activeElement !== field) return;
      const bounds = scroller.getBoundingClientRect();
      if (!bounds.height) return;
      const rect = field.getBoundingClientRect();
      const top = bounds.top + scroller.clientTop + 8;
      const bottom = bounds.top + scroller.clientTop + scroller.clientHeight - 8;
      const delta = rect.height > bottom - top ? rect.top - top
        : rect.bottom > bottom ? rect.bottom - bottom : rect.top < top ? rect.top - top : 0;
      if (Math.abs(delta) > 1) scroller.scrollTop += delta;
    };
    const schedule = () => { if (!retired && !frame) frame = requestAnimationFrame(reveal); };
    const resize = new ResizeObserver(schedule);
    resize.observe(scroller);
    const focus = () => {
      const next = document.activeElement;
      if (!scroller.contains(next) || !next.matches(EDITABLE)) return;
      if (field) resize.unobserve(field);
      field = next;
      retired = false;
      resize.observe(field);
      schedule();
    };
    const retire = () => { retired = true; cancelAnimationFrame(frame); frame = 0; };
    const key = event => {
      if (!event.target.matches(EDITABLE) && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) retire();
    };
    rearmRef.current = focus;
    scroller.addEventListener('focusin', focus);
    scroller.addEventListener('wheel', retire, { passive: true });
    scroller.addEventListener('touchmove', retire, { passive: true });
    scroller.addEventListener('keydown', key);
    focus();
    return () => {
      rearmRef.current = null;
      retire(); resize.disconnect();
      scroller.removeEventListener('focusin', focus);
      scroller.removeEventListener('wheel', retire);
      scroller.removeEventListener('touchmove', retire);
      scroller.removeEventListener('keydown', key);
    };
  }, [enabled, scrollerRef]);
  useLayoutEffect(() => { if (keyboardOpen) rearmRef.current?.(); }, [keyboardOpen]);
}
