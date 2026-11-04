import { useEffect, useRef } from 'react';
import { cornerTarget, settleSlots, springStep, wellLayout } from '../lib/callMotion.js';

// One pointer owner, one animation clock; no platform-specific gesture path.
export default function useCallMotion(containerRef, keys, mode, onTap, onDoubleTap, onCycle) {
  const nodes = useRef(new Map());
  const callbacks = useRef({ onTap, onDoubleTap, onCycle });
  const engine = useRef(null);
  useEffect(() => { callbacks.current = { onTap, onDoubleTap, onCycle }; }, [onTap, onDoubleTap, onCycle]);
  const signature = keys.join('|');
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const ids = signature ? signature.split('|') : [];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let bodies = [], targets = [], width = 0, height = 0, frame = 0, last = 0, drag = null, tapTimer = 0, lastTap = null;
    const paint = () => bodies.forEach((b, i) => {
      const node = nodes.current.get(ids[i]);
      if (!node) return;
      node.style.width = `${b.diameter}px`; node.style.height = `${b.diameter}px`;
      node.style.transform = `translate3d(${b.x - b.diameter / 2}px, ${b.y - b.diameter / 2}px, 0)`;
    });
    const resize = () => {
      ({ width, height } = container.getBoundingClientRect());
      targets = mode === 'voice' ? wellLayout(ids.length, width, height) : ids.map((_, i) => ({
        x: width - 68 - Math.min(i, 2) * 9, y: 72 + Math.min(i, 2) * 9, diameter: 96,
      }));
      bodies = targets.map(t => ({ ...t, vx: 0, vy: 0 }));
      drag = null; paint();
    };
    const tick = now => {
      bodies = springStep(bodies, targets, last ? (now - last) / 1000 : 0, { reduced: motion.matches, dragged: drag?.index, collide: mode === 'voice' });
      last = now; paint(); frame = requestAnimationFrame(tick);
    };
    engine.current = {
      down(event, key) {
        if (drag || event.button !== 0) return;
        const index = ids.indexOf(key); if (index < 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag = { index, pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: bodies[index].x, startY: bodies[index].y, moved: false };
      },
      move(event) {
        if (!drag || drag.pointer !== event.pointerId) return;
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        drag.moved ||= Math.hypot(dx, dy) > 8;
        const b = bodies[drag.index], radius = b.diameter / 2;
        b.x = Math.max(radius, Math.min(width - radius, drag.startX + dx * .62));
        b.y = Math.max(radius, Math.min(height - radius, drag.startY + dy * .62)); paint();
      },
      up(event, cancelled = false) {
        if (!drag || drag.pointer !== event.pointerId) return;
        const { index, moved, x, y } = drag; drag = null;
        const key = ids[index];
        if (mode === 'voice') targets = settleSlots(bodies, targets);
        if (cancelled) return;
        if (moved) {
          if (mode === 'stack' && Math.abs(event.clientX - x) > 42 && Math.abs(event.clientY - y) < 42) callbacks.current.onCycle?.(event.clientX < x ? 1 : -1);
          else if (mode !== 'voice') {
            const target = cornerTarget(bodies[index].x, bodies[index].y, width, height, bodies[index].diameter);
            targets = targets.map((t, i) => ({ ...t, x: target.x - Math.min(i, 2) * 9, y: target.y + Math.min(i, 2) * 9 }));
          }
          return;
        }
        const now = performance.now();
        if (lastTap?.key === key && now - lastTap.time < 300) {
          clearTimeout(tapTimer); lastTap = null; callbacks.current.onDoubleTap?.(key);
        } else {
          lastTap = { key, time: now };
          clearTimeout(tapTimer); tapTimer = setTimeout(() => { lastTap = null; callbacks.current.onTap?.(key); }, 300);
        }
      },
    };
    const observer = new ResizeObserver(resize); observer.observe(container); resize();
    frame = requestAnimationFrame(tick);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(tapTimer); engine.current = null; };
  }, [containerRef, signature, mode]);
  return key => ({
    ref: node => { if (node) nodes.current.set(key, node); else nodes.current.delete(key); },
    onPointerDown: event => engine.current?.down(event, key),
    onPointerMove: event => engine.current?.move(event),
    onPointerUp: event => engine.current?.up(event),
    onPointerCancel: event => engine.current?.up(event, true),
    onLostPointerCapture: event => engine.current?.up(event, true),
  });
}
