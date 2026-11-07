import { setIncomingRing } from './callDevice.js';

// One bounded vibration per incoming session. Poll gaps, route changes and
// foreground resumes cannot turn an old ring into another 35 seconds.
export function createIncomingRing({ ring = setIncomingRing, now = Date.now } = {}) {
  const seen = new Set();
  let active = null;
  return {
    update({ sessionId, foreground, ringUntil }) {
      const next = foreground && ringUntil > now() ? sessionId : null;
      if (next === active) return;
      if (active) void ring(false);
      active = null;
      if (!next || seen.has(next)) return;
      seen.add(next); active = next;
      void ring(true, { maxMs: Math.max(1000, Math.min(35000, ringUntil - now())) });
    },
    stop() { if (active) void ring(false); active = null; },
    reset() { this.stop(); seen.clear(); },
  };
}
