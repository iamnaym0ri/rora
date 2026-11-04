import { useRef, useState } from 'react';

// Shared pointer handling for the full-call island and the floating mini call.
// A drag is distinct from an avatar tap and settles into a screen corner.
export default function useCallDock(value, onChange) {
  const [localCorner, setLocalCorner] = useState('top-right');
  const [offset, setOffset] = useState(null);
  const gesture = useRef(null), suppressClickUntil = useRef(0);
  const corner = value || localCorner;
  const commit = next => { setLocalCorner(next); onChange?.(next); };
  const finish = (event, cancelled = false) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    setOffset(null);
    if (current.moved) {
      suppressClickUntil.current = performance.now() + 500;
      event.preventDefault(); event.stopPropagation();
      if (!cancelled) {
        const rect = event.currentTarget.getBoundingClientRect();
        commit(`${rect.y + rect.height / 2 < innerHeight / 2 ? 'top' : 'bottom'}-${rect.x + rect.width / 2 < innerWidth / 2 ? 'left' : 'right'}`);
      }
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return { corner, props: {
    'data-corner': corner,
    'data-dragging': offset ? 'true' : undefined,
    style: offset ? { transform: `translate(${offset.x}px,${offset.y}px)` } : undefined,
    onPointerDown: event => {
      if (!event.isPrimary || event.button !== 0 || gesture.current) return;
      event.stopPropagation();
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rect: event.currentTarget.getBoundingClientRect(), moved: false };
    },
    onPointerMove: event => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId) return;
      let x = event.clientX - current.x, y = event.clientY - current.y;
      if (!current.moved && Math.hypot(x, y) < 9) return;
      current.moved = true;
      event.preventDefault(); event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      x = Math.max(6 - current.rect.left, Math.min(innerWidth - 6 - current.rect.right, x));
      y = Math.max(6 - current.rect.top, Math.min(innerHeight - 6 - current.rect.bottom, y));
      setOffset({ x, y });
    },
    onPointerUp: event => finish(event),
    onPointerCancel: event => finish(event, true),
    // Touch starts with implicit capture on the avatar button. Its bubbled
    // lost-capture event during transfer is not cancellation of the dock drag.
    onLostPointerCapture: event => { if (event.target === event.currentTarget) finish(event, true); },
    onClickCapture: event => {
      if (performance.now() < suppressClickUntil.current) { event.preventDefault(); event.stopPropagation(); }
    },
    onKeyDown: event => {
      if (!event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const [vertical, horizontal] = corner.split('-');
      commit(`${event.key === 'ArrowUp' ? 'top' : event.key === 'ArrowDown' ? 'bottom' : vertical}-${event.key === 'ArrowLeft' ? 'left' : event.key === 'ArrowRight' ? 'right' : horizontal}`);
    },
  } };
}
