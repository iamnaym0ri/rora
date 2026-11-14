import { useEffect, useRef, useState } from 'react';

// Pull-to-refresh for the phone profile. The profile itself follows the
// finger; releasing past the threshold is the trigger. The profile then
// springs to a short hold with the spinner above it, and once the refresh
// ends the spinner fades and the profile springs back up.
const TRIGGER = 60, HOLD = 52, MAX = 84, SPRING_MS = 380, MIN_SPIN_MS = 600, FADE_MS = 160;

export default function useProfilePullRefresh(ref, { enabled, refresh, scope, canStart = true }) {
  const latest = useRef(refresh), busy = useRef(false);
  const allowed = useRef(canStart);
  allowed.current = canStart;
  latest.current = refresh;
  const [state, setState] = useState('idle');
  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return undefined;
    let gesture = null, disposed = false;
    const timers = new Set();
    const later = (fn, ms) => { if (disposed) return; const id = setTimeout(() => { timers.delete(id); if (!disposed) fn(); }, ms); timers.add(id); };
    const setPull = (distance, opacity = Math.min(1, distance / 30)) => {
      root.style.setProperty('--profile-pull', `${distance}px`);
      root.style.setProperty('--profile-pull-opacity', String(opacity));
    };
    // The transform exists only while a pull is under way, so fixed layers
    // inside the profile never gain a transformed containing block at rest.
    const settle = () => {
      root.classList.remove('is-pull-dragging');
      setPull(0);
      later(() => { if (!busy.current && !gesture) root.classList.remove('is-pull-active'); }, SPRING_MS);
    };
    setState('idle');
    // `is-pull-ready` turns off the native overscroll only while the profile
    // sits at its top, where this pull takes over; the bottom keeps its bounce.
    const syncReady = () => root.classList.toggle('is-pull-ready', root.scrollTop <= 1);
    syncReady();
    root.addEventListener('scroll', syncReady, { passive: true });
    const start = event => {
      gesture = null;
      if (!allowed.current || busy.current || event.touches.length !== 1 || event.target.closest('input,textarea,button,a,[role="dialog"],.main-profile-comments-compact')) return;
      for (let node = event.target; node; node = node.parentElement) if (node.scrollTop > 1) return;
      if (document.scrollingElement?.scrollTop > 1) return;
      const touch = event.touches[0];
      gesture = { x: touch.clientX, y: touch.clientY, distance: 0, pulling: false };
    };
    const move = event => {
      if (!gesture) return;
      if (event.touches.length !== 1) { const was = gesture.pulling; gesture = null; if (was) settle(); return; }
      const touch = event.touches[0], dy = touch.clientY - gesture.y, dx = touch.clientX - gesture.x;
      if (!gesture.pulling && (dy < 0 || Math.abs(dx) > Math.max(12, dy))) { gesture = null; return; }
      if (!gesture.pulling && dy < 8) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      if (!gesture.pulling) { gesture.pulling = true; root.classList.add('is-pull-active', 'is-pull-dragging'); }
      gesture.distance = Math.max(0, Math.min(MAX, dy * .45));
      setPull(gesture.distance);
    };
    const end = event => {
      const pulled = gesture?.pulling, ready = gesture?.distance >= TRIGGER;
      gesture = null;
      if (!pulled) return;
      // Release 2.2.19 (owner item 17): the pull owned this touch. Its moves were kept from the content below, so the
      // finger lifting must be too, or the post it started on reads a tap and opens in full view as the feed reloads.
      event?.stopPropagation?.();
      if (event?.cancelable) event.preventDefault();
      if (!ready || !allowed.current || busy.current) { settle(); return; }
      busy.current = true;
      root.classList.remove('is-pull-dragging');
      setPull(HOLD, 1);
      setState('refreshing');
      const started = Date.now();
      const refreshThisScope = latest.current;
      Promise.resolve().then(() => { if (!disposed) return refreshThisScope(); })
        .then(() => 'idle', () => 'failed')
        .then(next => later(() => {
          setState(next);
          root.style.setProperty('--profile-pull-opacity', '0');
          later(() => { busy.current = false; settle(); }, FADE_MS);
        }, Math.max(0, MIN_SPIN_MS - (Date.now() - started))));
    };
    const cancel = () => { const was = gesture?.pulling; gesture = null; if (was && !busy.current) settle(); };
    root.addEventListener('touchstart', start, { capture: true, passive: true });
    root.addEventListener('touchmove', move, { capture: true, passive: false });
    root.addEventListener('touchend', end, true); root.addEventListener('touchcancel', cancel, true);
    return () => {
      disposed = true; busy.current = false;
      for (const id of timers) clearTimeout(id);
      root.removeEventListener('scroll', syncReady);
      root.classList.remove('is-pull-active', 'is-pull-dragging', 'is-pull-ready'); setPull(0);
      root.removeEventListener('touchstart', start, true); root.removeEventListener('touchmove', move, true);
      root.removeEventListener('touchend', end, true); root.removeEventListener('touchcancel', cancel, true);
    };
  }, [enabled, ref, scope]);
  return state;
}
