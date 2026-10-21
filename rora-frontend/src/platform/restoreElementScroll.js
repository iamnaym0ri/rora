// Restore only this live element. Late content may grow into the saved offset,
// but the first new user gesture owns the scroll from then on.
export function restoreElementScroll(element, top, { observe = globalThis.ResizeObserver, mutations = globalThis.MutationObserver } = {}) {
  if (!element) return () => {};
  const desired = Math.max(0, Number(top) || 0);
  let stopped = false;
  let observer;
  let contentObserver;
  const inputs = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
  const stop = () => {
    stopped = true;
    observer?.disconnect();
    contentObserver?.disconnect();
    inputs.forEach(type => element.removeEventListener(type, stop));
  };
  const apply = () => {
    if (stopped || !element.isConnected) return stop();
    const available = Math.max(0, element.scrollHeight - element.clientHeight);
    element.scrollTop = Math.min(desired, available);
    if (available >= desired) stop();
  };
  inputs.forEach(type => element.addEventListener(type, stop, { passive: true }));
  if (observe) {
    observer = new observe(apply);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
  }
  if (mutations) {
    contentObserver = new mutations(() => {
      if (stopped) return;
      for (const child of element.children) observer?.observe(child);
      apply();
    });
    contentObserver.observe(element, { childList: true, subtree: true });
  }
  apply();
  return stop;
}
