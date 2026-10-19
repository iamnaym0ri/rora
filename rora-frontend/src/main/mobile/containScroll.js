export function atScrollBoundary(delta, top, height, visible) {
  return delta < 0 ? top <= 0 : delta > 0 && top + visible >= height - 1;
}

// Keep a gesture that began in the inner list there until the finger lifts.
// Native scrolling owns the middle; prevent scroll chaining at either edge.
export function containScroll(element) {
  let y = null;
  const start = event => { y = event.touches.length === 1 ? event.touches[0].clientY : null; event.stopPropagation(); };
  const move = event => {
    event.stopPropagation();
    if (y === null || event.touches.length !== 1) return;
    const next = event.touches[0].clientY, delta = y - next;
    y = next;
    if (event.cancelable && atScrollBoundary(delta, element.scrollTop, element.scrollHeight, element.clientHeight)) event.preventDefault();
  };
  const end = event => { y = null; event.stopPropagation(); };
  const wheel = event => {
    event.stopPropagation();
    if (atScrollBoundary(event.deltaY, element.scrollTop, element.scrollHeight, element.clientHeight)) event.preventDefault();
  };
  element.addEventListener('touchstart', start, { passive: true });
  element.addEventListener('touchmove', move, { passive: false });
  element.addEventListener('touchend', end);
  element.addEventListener('touchcancel', end);
  element.addEventListener('wheel', wheel, { passive: false });
  return () => {
    element.removeEventListener('touchstart', start); element.removeEventListener('touchmove', move);
    element.removeEventListener('touchend', end); element.removeEventListener('touchcancel', end); element.removeEventListener('wheel', wheel);
  };
}
