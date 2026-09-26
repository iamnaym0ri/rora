// The existing NativePlatformBridge owns the single OS lifecycle listener.
let active = true;
const observers = new Set();
export const isMediaActive = () => active;
export function setMediaActive(value) {
  active = Boolean(value);
  for (const observer of observers) observer(active);
}
export function observeMediaActivity(observer) {
  observers.add(observer);
  observer(active);
  return () => observers.delete(observer);
}

export function createStreamingMediaController(element, { source, boundary, observe = observeMediaActivity } = {}) {
  const generation = boundary.capture();
  let disposed = false;
  let position = 0;
  let attached = false;
  const valid = () => !disposed && boundary.current(generation);
  function detach() {
    position = Number.isFinite(element.currentTime) ? element.currentTime : position;
    element.pause();
    element.autoplay = false;
    element.removeAttribute('src');
    // Cancels pending media/Range requests and releases the decoder buffer.
    element.load();
    attached = false;
  }
  function restorePosition() {
    if (valid() && attached && position > 0) element.currentTime = position;
  }
  element.addEventListener('loadedmetadata', restorePosition);
  const stopObserving = observe(isActive => {
    if (!valid()) return;
    if (!isActive) { if (attached) detach(); return; }
    if (!attached) {
      // Set CORS mode BEFORE source selection; cookies stay in the WebView.
      element.crossOrigin = 'use-credentials';
      element.src = source;
      attached = true;
      element.load();
    }
  });
  function release() {
    if (disposed) return;
    disposed = true;
    stopObserving();
    element.removeEventListener('loadedmetadata', restorePosition);
    detach();
  }
  const unregister = boundary.register(release);
  return () => { release(); unregister(); };
}
