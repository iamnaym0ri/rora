import { useEffect, useRef } from 'react';

// Hold then drag: ordinary swipes still scroll the attachment strip. No files
// or object URLs are copied; the caller reorders the same draft identities.
export default function useAttachmentDrag(ref, onReorder, enabled) {
  const latest = useRef(onReorder); latest.current = onReorder;
  useEffect(() => {
    const strip = ref.current;
    if (!strip || !enabled) return undefined;
    let gesture, timer, frame, suppressUntil = 0;
    const clean = () => {
      clearTimeout(timer); cancelAnimationFrame(frame);
      if (gesture) {
        gesture.item.classList.remove('is-dragging');
        gesture.item.style.translate = '';
      }
      strip.querySelector('.is-drop-target')?.classList.remove('is-drop-target');
      gesture = null;
    };
    const start = event => {
      if (event.touches && event.touches.length !== 1) { clean(); return; }
      if (event.button > 0 || event.target.closest('button')) return;
      const item = event.target.closest('[data-attachment-id]');
      if (!item || !latest.current) return;
      const point = event.touches?.[0] || event;
      gesture = { item, x: point.clientX, y: point.clientY, active: false };
      timer = setTimeout(() => { if (gesture) { gesture.active = true; item.classList.add('is-dragging'); } }, 240);
    };
    const move = event => {
      if (!gesture || (event.type === 'pointermove' && event.pointerType !== 'mouse')) return;
      if (event.touches && event.touches.length !== 1) { clean(); return; }
      const point = event.touches?.[0] || event;
      const dx = point.clientX - gesture.x, dy = point.clientY - gesture.y;
      if (!gesture.active) { if (Math.hypot(dx, dy) > 8) clean(); return; }
      event.preventDefault(); event.stopPropagation();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!gesture) return;
        gesture.item.style.translate = `${dx}px ${Math.max(-24, Math.min(24, dy))}px`;
        const items = [...strip.querySelectorAll('[data-attachment-id]')];
        const target = items.filter(item => item !== gesture.item).find(item => {
          const r = item.getBoundingClientRect(); return point.clientX >= r.left && point.clientX <= r.right;
        });
        strip.querySelector('.is-drop-target')?.classList.remove('is-drop-target');
        gesture.target = target; target?.classList.add('is-drop-target');
        const bounds = strip.getBoundingClientRect();
        if (point.clientX > bounds.right - 24) strip.scrollLeft += 12;
        if (point.clientX < bounds.left + 24) strip.scrollLeft -= 12;
      });
    };
    const end = event => {
      if (gesture?.active) {
        event.preventDefault(); event.stopPropagation(); suppressUntil = Date.now() + 500;
        if (gesture.target) latest.current?.(gesture.item.dataset.attachmentId, gesture.target.dataset.attachmentId);
      }
      clean();
    };
    const click = event => { if (gesture?.active || Date.now() < suppressUntil) { event.preventDefault(); event.stopImmediatePropagation(); } };
    const mouse = event => { if (event.pointerType === 'mouse') start(event); };
    strip.addEventListener('touchstart', start, { passive: true });
    strip.addEventListener('pointerdown', mouse);
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('pointermove', move);
    document.addEventListener('touchend', end, { passive: false });
    document.addEventListener('pointerup', end);
    document.addEventListener('touchcancel', clean);
    strip.addEventListener('click', click, true);
    strip.addEventListener('contextmenu', click, true);
    return () => {
      clean(); strip.removeEventListener('touchstart', start); strip.removeEventListener('pointerdown', mouse);
      document.removeEventListener('touchmove', move); document.removeEventListener('pointermove', move);
      document.removeEventListener('touchend', end); document.removeEventListener('pointerup', end);
      document.removeEventListener('touchcancel', clean); strip.removeEventListener('click', click, true); strip.removeEventListener('contextmenu', click, true);
    };
  }, [ref, enabled]);
}
