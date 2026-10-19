import { useEffect, useRef, useState } from 'react';

export default function useProfilePullRefresh(ref, { enabled, refresh, scope }) {
  const latest = useRef(refresh), busy = useRef(false);
  latest.current = refresh;
  const [state, setState] = useState('idle');
  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return undefined;
    let gesture = null, disposed = false;
    const setPull = distance => { root.style.setProperty('--profile-pull', `${distance}px`); root.style.setProperty('--profile-pull-opacity', String(Math.min(1, distance / 30))); };
    setState('idle');
    const start = event => {
      gesture = null;
      if (busy.current || event.touches.length !== 1 || event.target.closest('input,textarea,button,a,[role="dialog"],.main-profile-comments-compact')) return;
      for (let node = event.target; node; node = node.parentElement) if (node.scrollTop > 1) return;
      if (document.scrollingElement?.scrollTop > 1) return;
      const touch = event.touches[0];
      gesture = { x: touch.clientX, y: touch.clientY, distance: 0 };
    };
    const move = event => {
      if (!gesture) return;
      if (event.touches.length !== 1) { gesture = null; setPull(0); return; }
      const touch = event.touches[0], dy = touch.clientY - gesture.y, dx = touch.clientX - gesture.x;
      if (dy < 0 || Math.abs(dx) > Math.max(12, dy)) { gesture = null; setPull(0); return; }
      if (dy < 8) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      gesture.distance = Math.min(80, dy * .45);
      setPull(gesture.distance);
    };
    const end = () => {
      const ready = gesture?.distance >= 60;
      gesture = null;
      if (!ready || busy.current) { setPull(0); return; }
      busy.current = true; setState('refreshing'); setPull(40);
      Promise.resolve().then(() => latest.current()).then(() => { if (!disposed) setState('idle'); }, () => { if (!disposed) setState('failed'); })
        .finally(() => { busy.current = false; if (!disposed) setPull(0); });
    };
    const cancel = () => { gesture = null; setPull(0); };
    root.addEventListener('touchstart', start, { capture: true, passive: true });
    root.addEventListener('touchmove', move, { capture: true, passive: false });
    root.addEventListener('touchend', end, true); root.addEventListener('touchcancel', cancel, true);
    return () => {
      disposed = true; setPull(0);
      root.removeEventListener('touchstart', start, true); root.removeEventListener('touchmove', move, true);
      root.removeEventListener('touchend', end, true); root.removeEventListener('touchcancel', cancel, true);
    };
  }, [enabled, ref, scope]);
  return state;
}
