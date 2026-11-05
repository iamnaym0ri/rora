import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../../../platform/motionPreference.js';

export default function useCallTileMotion(gridRef, layoutKey) {
  const previous = useRef(new Map());
  const remember = () => {
    previous.current = new Map([...gridRef.current?.querySelectorAll('[data-person-sid]') || []]
      .map(node => [node.dataset.personSid, node.getBoundingClientRect()]));
  };
  useLayoutEffect(() => {
    const animations = [];
    const rects = new Map();
    for (const node of gridRef.current?.querySelectorAll('[data-person-sid]') || []) {
      const next = node.getBoundingClientRect(), old = previous.current.get(node.dataset.personSid);
      rects.set(node.dataset.personSid, next);
      if (!next.width || !next.height || prefersReducedMotion()) continue;
      if (!old?.width || !old?.height) {
        animations.push(node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' }));
        continue;
      }
      const x = old.x - next.x, y = old.y - next.y, sx = old.width / next.width, sy = old.height / next.height;
      if (Math.abs(x) + Math.abs(y) + Math.abs(sx - 1) + Math.abs(sy - 1) < .1) continue;
      animations.push(node.animate([
        { transformOrigin: 'top left', transform: `translate(${x}px,${y}px) scale(${sx},${sy})` },
        { transformOrigin: 'top left', transform: 'translate(0,0) scale(1)' },
      ], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' }));
    }
    previous.current = rects;
    return () => animations.forEach(animation => animation.cancel());
  }, [gridRef, layoutKey]);
  return remember;
}
