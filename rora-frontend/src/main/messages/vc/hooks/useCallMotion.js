import { useEffect, useRef } from 'react';
import { gravityStep, wellLayout } from '../lib/callMotion.js';

// Shared native/Web pointer input and one physics clock; never platform forks.
export default function useCallMotion(containerRef, keys, mode, onTap) {
  const nodes = useRef(new Map()), callback = useRef(onTap), engine = useRef(null);
  const saved = useRef({ bodies: new Map(), width: 0, height: 0 });
  useEffect(() => { callback.current = onTap; }, [onTap]);
  const signature = keys.join('|');
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const ids = signature ? signature.split('|') : [];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let bodies = [], width = 0, height = 0, frame = 0, last = 0, drag = null, visible = false;
    const paint = () => bodies.forEach((body, i) => {
      const node = nodes.current.get(ids[i]);
      if (!node) return;
      node.style.width = `${body.diameter}px`; node.style.height = `${body.diameter}px`;
      node.style.transform = `translate3d(${body.x - body.diameter / 2}px, ${body.y - body.diameter / 2}px,0)`;
    });
    const resize = () => {
      const rect = container.getBoundingClientRect(); visible = rect.width > 0 && rect.height > 0;
      if (!visible) { drag = null; return; }
      if (width === rect.width && height === rect.height && bodies.length) return;
      const oldWidth = width || saved.current.width, oldHeight = height || saved.current.height;
      const existing = bodies.length ? new Map(ids.map((id, i) => [id, bodies[i]])) : saved.current.bodies;
      width = rect.width; height = rect.height;
      bodies = wellLayout(ids.length, width, height).map((target, i) => {
        const old = existing.get(ids[i]);
        if (old) return { ...old, diameter: target.diameter,
          x: old.x * (oldWidth ? width / oldWidth : 1), y: old.y * (oldHeight ? height / oldHeight : 1) };
        if (!existing.size || motion.matches) return { ...target, vx: 0, vy: 0 };
        const angle = -Math.PI / 2 + i * 2.4, r = Math.min(width, height) / 2 - target.diameter / 2 - 12;
        return { ...target, x: width / 2 + Math.cos(angle) * r, y: height / 2 + Math.sin(angle) * r, vx: 0, vy: 0 };
      });
      drag = null; paint();
    };
    const tick = now => {
      if (visible && mode === 'voice') {
        if (drag) {
          const body = bodies[drag.index], dt = Math.min(1 / 30, Math.max(1 / 120, (now - last) / 1000));
          const follow = motion.matches ? 1 : 1 - Math.exp(-28 * dt);
          const x = body.x + (drag.targetX - body.x) * follow, y = body.y + (drag.targetY - body.y) * follow;
          body.vx = Math.max(-550, Math.min(550, (x - body.x) / dt));
          body.vy = Math.max(-550, Math.min(550, (y - body.y) / dt));
          body.x = x; body.y = y;
        }
        bodies = gravityStep(bodies, width, height, last ? (now - last) / 1000 : 0, { reduced: motion.matches, dragged: drag?.index });
        paint();
      }
      last = now; frame = requestAnimationFrame(tick);
    };
    engine.current = {
      down(event, key) {
        if (drag || event.button !== 0 || mode !== 'voice') return;
        const index = ids.indexOf(key); if (index < 0 || !bodies[index]) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        bodies[index].vx = 0; bodies[index].vy = 0;
        drag = { index, pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: bodies[index].x, startY: bodies[index].y, targetX: bodies[index].x, targetY: bodies[index].y, moved: false, lastTime: performance.now() };
      },
      move(event) {
        if (!drag || drag.pointer !== event.pointerId) return;
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        drag.moved ||= Math.hypot(dx, dy) > 8;
        const body = bodies[drag.index], radius = body.diameter / 2, now = performance.now();
        const x = Math.max(radius, Math.min(width - radius, drag.startX + dx * .62));
        const y = Math.max(radius, Math.min(height - radius, drag.startY + dy * .62));
        drag.targetX = x; drag.targetY = y; drag.lastTime = now;
      },
      up(event, cancelled = false) {
        if (!drag || drag.pointer !== event.pointerId) return;
        const { index, moved, lastTime } = drag; drag = null;
        if (cancelled || performance.now() - lastTime > 120) { bodies[index].vx = 0; bodies[index].vy = 0; }
        if (!cancelled && !moved) callback.current?.(ids[index]);
      },
    };
    const observer = new ResizeObserver(resize); observer.observe(container); resize();
    frame = requestAnimationFrame(tick);
    return () => {
      if (bodies.length) saved.current = { bodies: new Map(ids.map((id, i) => [id, bodies[i]])), width, height };
      observer.disconnect(); cancelAnimationFrame(frame); engine.current = null;
    };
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
