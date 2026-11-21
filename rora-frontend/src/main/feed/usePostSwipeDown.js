import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../platform/motionPreference.js';

// Refinement list 01 (owner, 21 Nov 2026): an opened post (DMs, the Joined feed, Saved) follows a finger dragged down
// and closes past 90 px or on a flick of at least 0.5 px/ms; anything less springs back. It starts only where the
// post's own scroll is at its top, and never takes a sideways swipe (carousels, swipe back) or a second finger (zoom).
export const SWIPE_CLOSE_PX = 90;
export const SWIPE_FLICK_PX_PER_MS = 0.5;
const AXIS_LOCK_PX = 8;
// A flick still has to travel a little, so a tap that jitters down is not a close.
const FLICK_MIN_PX = 16;

export function swipeDownCloses(dy, speed) {
  return dy > SWIPE_CLOSE_PX || (dy >= FLICK_MIN_PX && speed >= SWIPE_FLICK_PX_PER_MS);
}

// The direction a drag set off in, once it has moved far enough to say: null until then, 'down' when it is the
// post's to take, 'other' (sideways or up) when it belongs to the page.
export function swipeDownAxis(dx, dy) {
  if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return null;
  return dy > 0 && Math.abs(dy) > Math.abs(dx) ? 'down' : 'other';
}

function scrolledFromTop(target, shell) {
  for (let node = target; node && node !== shell.parentElement; node = node.parentElement) {
    if (node.scrollTop > 0) return true;
  }
  return false;
}

export default function usePostSwipeDown(shellRef, backdropRef, onClose, enabled = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const shell = shellRef.current, backdrop = backdropRef.current;
    if (!shell || !enabled) return undefined;
    let gesture = null;
    const settle = () => {
      shell.style.transition = 'transform .28s cubic-bezier(.2, .8, .2, 1)';
      shell.style.transform = '';
      if (backdrop) { backdrop.style.transition = ''; backdrop.style.opacity = ''; }
    };
    const start = event => {
      gesture = null;
      if (event.touches.length !== 1) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest('input, textarea, select, [contenteditable="true"]') || scrolledFromTop(target, shell)) return;
      const touch = event.touches[0];
      gesture = { x: touch.clientX, y: touch.clientY, dy: 0, axis: null, samples: [[touch.clientY, event.timeStamp]] };
    };
    const move = event => {
      if (!gesture) return;
      if (event.touches.length !== 1) {
        // A second finger is a pinch: hand it back at once.
        const dragging = gesture.axis === 'down';
        gesture = null;
        if (dragging) settle();
        return;
      }
      const touch = event.touches[0];
      const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
      if (gesture.axis === null) {
        gesture.axis = swipeDownAxis(dx, dy);
        if (gesture.axis === null) return;
        if (gesture.axis !== 'down') { gesture = null; return; }
        shell.style.transition = 'none';
        if (backdrop) backdrop.style.transition = 'none';
      }
      if (event.cancelable) event.preventDefault();
      gesture.dy = Math.max(0, dy);
      gesture.samples.push([touch.clientY, event.timeStamp]);
      if (gesture.samples.length > 5) gesture.samples.shift();
      shell.style.transform = `translate3d(0, ${gesture.dy}px, 0)`;
      if (backdrop) backdrop.style.opacity = String(Math.max(0.35, 1 - gesture.dy / 520));
    };
    const end = () => {
      const done = gesture;
      gesture = null;
      if (done?.axis !== 'down') return;
      const [first, last] = [done.samples[0], done.samples[done.samples.length - 1]];
      const speed = (last[0] - first[0]) / Math.max(1, last[1] - first[1]);
      if (!swipeDownCloses(done.dy, speed)) { settle(); return; }
      if (!prefersReducedMotion()) {
        shell.style.transition = 'transform .22s cubic-bezier(.32, .72, 0, 1)';
        shell.style.transform = `translate3d(0, ${Math.max(window.innerHeight || 0, 600)}px, 0)`;
      }
      if (backdrop) { backdrop.style.transition = ''; backdrop.style.opacity = ''; }
      closeRef.current?.();
    };
    const cancel = () => {
      const dragging = gesture?.axis === 'down';
      gesture = null;
      if (dragging) settle();
    };
    shell.addEventListener('touchstart', start, { passive: true });
    shell.addEventListener('touchmove', move, { passive: false });
    shell.addEventListener('touchend', end, { passive: true });
    shell.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      shell.removeEventListener('touchstart', start);
      shell.removeEventListener('touchmove', move);
      shell.removeEventListener('touchend', end);
      shell.removeEventListener('touchcancel', cancel);
    };
  }, [shellRef, backdropRef, enabled]);
}
