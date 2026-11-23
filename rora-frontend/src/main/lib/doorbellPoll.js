/**
 * A poll a doorbell stands in for (refinement list 03 part 2; owner: "phone
 * calls should just appear when they do … phones have to check if there is a
 * phone call? What would that look like at scale?"). `GET /calls/incoming`
 * was 47% of all GETs: every open app asked every 5 s.
 *
 * The reader reads:
 *  - once when it starts, and on every ring (the topic's event);
 *  - on every resync (the topic confirmed, a reconnect, a dropped backlog);
 *  - when the app comes back to the foreground;
 *  - and as a fallback: at most every `slowMs` (60 s) while the doorbell is
 *    live (its topic confirmed by the server and the stream open), and at its
 *    old rate (`fastMs`) while it is not (no realtime, the stream down, or a
 *    server that does not know the topic yet and refused it). So a ring is
 *    never missed: without a working doorbell nothing changes from today.
 * Reads never overlap; a ring during a read reads once more after it.
 *
 * Several readers of one topic share one doorbell (`doorbell`, a
 * createSharedDoorbell). The realtime client confirms a topic only to the
 * handler that added it, so a second reader subscribing on its own would never
 * hear it confirmed and would stay at its old rate (2.2.19u: `calls/active`
 * every 30 s while a conversation was open).
 */
export const DOORBELL_FALLBACK_MS = 60_000;

export function createDoorbellPoll({
  read,
  subscribe,
  doorbell = null,
  fastMs,
  slowMs = DOORBELL_FALLBACK_MS,
  concerns = () => true,
  // Whether the realtime stream is open (roraRealtimeAdapter.realtimeOpen). Unknown: not live.
  connected = () => false,
  visible = () => typeof document === "undefined" || document.visibilityState !== "hidden",
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  target = typeof document !== "undefined" ? document : null,
} = {}) {
  let confirmed = false;
  let refused = false;
  let lastRead = -Infinity;
  let running = false;
  let again = false;
  let stopped = true;
  let timer = null;
  let subscription = null;
  let unlisten = null;

  const live = () => (doorbell ? doorbell.live() : confirmed && !refused && connected());

  async function run() {
    if (stopped) return;
    if (running) { again = true; return; }
    running = true;
    lastRead = now();
    try { await read(); } catch { /* the reader keeps its own state */ }
    finally {
      running = false;
      if (again && !stopped) { again = false; void run(); }
    }
  }

  function tick() {
    timer = null;
    if (stopped) return;
    if (visible() && (!live() || now() - lastRead >= slowMs)) void run();
    timer = setTimer(tick, fastMs);
  }

  const onVisible = () => {
    if (stopped || !visible()) return;
    // Back in the foreground: what rang meanwhile may have been missed.
    if (now() - lastRead >= 1000) void run();
  };

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      // A shared doorbell rings with the event's data, or null for a resync.
      if (doorbell) unlisten = doorbell.listen((data) => { if (data == null || concerns(data)) void run(); });
      else subscription = subscribe?.({
        onChanged: (data) => { confirmed = true; if (concerns(data)) void run(); },
        // Every (re)connect subscribes again: a refusal from before (an API from
        // before the topic, then deployed) is not kept; an old server refuses
        // again right after, a new one never does.
        onResync: () => { confirmed = true; refused = false; void run(); },
        onStatus: (status) => {
          if (status === "SUBSCRIBED") { confirmed = true; refused = false; }
          else if (status === "CHANNEL_ERROR" || status === "CLOSED") { confirmed = false; refused = true; }
        },
      }) || null;
      target?.addEventListener?.("visibilitychange", onVisible);
      void run();
      timer = setTimer(tick, fastMs);
    },
    stop() {
      stopped = true;
      if (timer !== null) clearTimer(timer);
      timer = null;
      target?.removeEventListener?.("visibilitychange", onVisible);
      subscription?.unsubscribe?.();
      subscription = null;
      unlisten?.();
      unlisten = null;
    },
    /** Read now (a caller's own reason: a modal closed, a send). */
    ring() { void run(); },
    live,
  };
}

/**
 * One doorbell shared by every reader of a topic (held texts: several held
 * lists can be open at once). `listen(onRing)` starts the subscription with
 * the first listener and ends it with the last; `live()` (and `subscribeLive`
 * for React's useSyncExternalStore) say whether the doorbell can ring now, so
 * a reader polls at its fallback rate only while it can.
 */
export function createSharedDoorbell({ subscribe, connected = () => false }) {
  const rings = new Set();
  const watchers = new Set();
  let subscription = null;
  let confirmed = false;
  let refused = false;
  let version = 0;
  const changed = () => { version += 1; watchers.forEach((fn) => { try { fn(); } catch { /* keep going */ } }); };
  const ring = (data) => rings.forEach((fn) => { try { fn(data); } catch { /* keep going */ } });
  const handlers = {
    onChanged: (data) => { if (!confirmed) { confirmed = true; changed(); } ring(data); },
    onResync: () => { const before = confirmed && !refused; confirmed = true; refused = false; if (!before) changed(); ring(null); },
    onStatus: (status) => {
      const before = confirmed && !refused;
      if (status === "SUBSCRIBED") { confirmed = true; refused = false; }
      else if (status === "CHANNEL_ERROR" || status === "CLOSED") { confirmed = false; refused = true; }
      if (before !== (confirmed && !refused)) changed();
    },
  };
  return {
    listen(onRing) {
      rings.add(onRing);
      if (!subscription) subscription = subscribe(handlers) || { unsubscribe() {} };
      return () => {
        rings.delete(onRing);
        if (rings.size === 0 && subscription) {
          subscription.unsubscribe?.();
          subscription = null;
          if (confirmed || refused) { confirmed = false; refused = false; changed(); }
        }
      };
    },
    live: () => confirmed && !refused && connected(),
    subscribeLive: (fn) => { watchers.add(fn); return () => watchers.delete(fn); },
    liveVersion: () => version,
  };
}
