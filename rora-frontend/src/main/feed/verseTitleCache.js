import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';

// Reuse title metadata already fetched by Overview. No network, persistence,
// profile data, or cross-session fallback belongs in this cache.
export function createVerseTitleCache(boundary) {
  let rows = new Map(), sequence = 0, applied = 0;
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener());
  boundary.onReset(() => { rows = new Map(); applied = 0; notify(); });
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    get(account, verseId) { return String(boundary.account()) === String(account) ? rows.get(String(verseId)) || null : null; },
    capture(account) {
      const generation = boundary.capture(), request = ++sequence;
      return payloads => {
        if (!boundary.current(generation) || String(boundary.account()) !== String(account) || request < applied) return;
        applied = request;
        rows = new Map(Object.entries(payloads || {}).map(([id, payload]) => [id, {
          recipeKey: payload?.recipeKey,
          identity: { fontClass: payload?.identity?.fontClass, nativeFontFamily: payload?.identity?.nativeFontFamily },
        }]));
        notify();
      };
    },
  };
}

export const verseTitleCache = createVerseTitleCache(nativeSessionBoundary);
