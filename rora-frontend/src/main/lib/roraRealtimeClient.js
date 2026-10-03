// RORA REALTIME CLIENT
// ============================================================================
// One Server-Sent Events stream per tab, carrying every topic the tab is
// subscribed to — the same multiplexed shape the Supabase client had, without
// the Supabase hostname, the anon key, or a bearer token of any kind.
//
// The browser opens `GET /rora/realtime/v1/stream` with its ordinary session
// cookie. There is nothing else to configure and nothing to leak.
//
// The exported `subscribeRealtime` deliberately returns the SAME shape the
// existing Supabase adapters return — `{ ok, reason, unsubscribe }` — and
// reports the SAME status vocabulary (`SUBSCRIBED`, `CHANNEL_ERROR`, `CLOSED`,
// `TIMED_OUT`). Every consumer's state machine and `formatRealtimeReason`
// therefore keep working unchanged, which is what makes the remaining call-site
// migration mechanical rather than a rewrite.
//
// RESYNC IS THE CONTRACT. Nine of the ten flows are doorbells, so this client's
// job is not to guarantee delivery — it is to tell a consumer when to reread.
// It emits a `resync` to every affected handler on connect, on reconnect, and
// whenever the server says a backlog was dropped. A consumer that refetches on
// resync is correct even if it misses every individual event.

import axios from "../../axios.jsx";

const STREAM_PATH = "/rora/realtime/v1/stream";
const SUBSCRIBE_PATH = "/rora/realtime/v1/subscriptions";
const DEBUG_LIMIT = 200;

// Same reason vocabulary the Supabase adapters use, so consumers that render it
// need no change.
export const REALTIME_REASON = Object.freeze({
  DISABLED: "disabled",
  NOT_CONFIGURED: "not_configured",
  SUBSCRIBED: "subscribed",
  INVALID_TOPIC: "invalid_topic",
});

function apiOrigin() {
  const base = import.meta.env?.VITE_BACKEND_URL || import.meta.env?.VITE_API_BASE_URL || "";
  return String(base || "").replace(/\/+$/, "");
}

function enabled() {
  const raw = String(import.meta.env?.VITE_RORA_REALTIME ?? "").trim();
  return raw === "1" || raw === "true";
}

// topic -> Set<handler>
const handlers = new Map();
const debugLog = [];

let source = null;
let connectionId = null;
let status = "closed";
let syncing = false;
let pendingSync = false;
let reconnectAttempt = 0;
let reconnectTimer = null;
let suspended = false;
let streamGeneration = 0;
// Topics the server has confirmed on this stream. One it confirms later (a
// conversation opened while the stream was already open) gets its own resync:
// anything that changed between the consumer's first read and the
// subscription taking effect rang nobody (8B round 3).
let confirmedTopics = new Set();

function emitDebug(event, extra = {}) {
  debugLog.push({ at: Date.now(), event, ...extra });
  if (debugLog.length > DEBUG_LIMIT) debugLog.shift();
  if (typeof window !== "undefined") window.__roraRealtimeGatewayDebug = debugLog;
}

function notify(topic, payload) {
  const set = handlers.get(topic);
  if (!set) return;
  for (const handler of [...set]) {
    try { handler(payload); } catch { /* one bad consumer must not stop the rest */ }
  }
}

/** Tell every handler on every live topic to reread from its own endpoint. */
function notifyAllResync(reason) {
  for (const topic of handlers.keys()) {
    notify(topic, { type: "resync", topic, reason });
  }
}

function currentTopics() {
  return [...handlers.keys()];
}

/**
 * Push the full desired topic set to the server.
 *
 * A full-set replace rather than incremental add/remove: it is idempotent, so a
 * retry or two racing UI changes converge on the same state, and a lost
 * unsubscribe cannot leak a subscription.
 *
 * A 409 means the server does not know this connection — in a multi-instance
 * deployment the stream usually lives on another instance. Reopening the stream
 * with the topics on the URL is self-healing and needs no cross-instance
 * routing, so that is exactly what happens.
 */
async function syncSubscriptions() {
  if (!connectionId) return;
  if (syncing) { pendingSync = true; return; }
  syncing = true;
  const generation = streamGeneration;
  try {
    const topics = currentTopics();
    const { data } = await axios.post(`${SUBSCRIBE_PATH}`, { connectionId, topics });
    if (generation !== streamGeneration || suspended) return;
    emitDebug("subscribed", { count: data?.topics?.length ?? 0, refused: data?.refused?.length ?? 0 });
    for (const entry of data?.refused || []) {
      notify(entry.topic, { type: "refused", topic: entry.topic, code: entry.code });
    }
    const accepted = new Set(Array.isArray(data?.topics) ? data.topics : []);
    for (const topic of accepted) {
      if (!confirmedTopics.has(topic)) notify(topic, { type: "resync", topic, reason: "subscribed" });
    }
    confirmedTopics = accepted;
  } catch (error) {
    if (generation !== streamGeneration || suspended) return;
    if (error?.response?.status === 409) {
      emitDebug("connection_lost");
      reopen();
    } else {
      emitDebug("subscribe_failed", { status: error?.response?.status ?? null });
    }
  } finally {
    syncing = false;
    if (pendingSync) { pendingSync = false; void syncSubscriptions(); }
  }
}

function scheduleReconnect() {
  if (suspended) return;
  if (reconnectTimer || reconnectAttempt >= 8) return;
  // EventSource reconnects on its own, but only for a clean stream end. An
  // explicit close (a drain, a lifetime expiry, an auth failure) needs this.
  const delay = Math.min(30_000, 1000 * 2 ** Math.min(reconnectAttempt, 5));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => { reconnectTimer = null; open(); }, delay);
}

function teardown() {
  streamGeneration += 1;
  if (source) {
    try { source.close(); } catch { /* already closed */ }
    source = null;
  }
  connectionId = null;
}

function reopen() {
  teardown();
  open();
}

function open() {
  if (typeof window === "undefined" || typeof EventSource === "undefined") return;
  if (suspended || source || handlers.size === 0 || !enabled()) return;

  const origin = apiOrigin();
  // Topics ride on the URL so a reconnect restores the whole subscription set
  // in one round trip instead of a second POST — which is also what makes a
  // reconnect onto a different instance immediately correct.
  const initialTopics = currentTopics().join(",");
  const query = new URLSearchParams({ topics: initialTopics });
  const url = `${origin}${STREAM_PATH}?${query.toString()}`;

  status = "connecting";
  // `withCredentials` is what carries the session cookie cross-origin; the
  // browser sends no other credential and the server accepts no other.
  source = new EventSource(url, { withCredentials: true });

  const ownedSource = source;
  const currentStream = () => source === ownedSource && !suspended;
  source.addEventListener("ready", (event) => {
    if (!currentStream()) return;
    try {
      const data = JSON.parse(event.data || "{}");
      connectionId = data.connectionId || null;
    } catch { connectionId = null; }
    status = "open";
    reconnectAttempt = 0;
    emitDebug("ready");
    // On EVERY connect, including a reconnect, tell consumers to reread. This
    // is the missed-event recovery: there is no replay log, and none is needed,
    // because each flow's authoritative endpoint is the source of truth.
    notifyAllResync("connected");
    confirmedTopics = new Set(currentTopics());
    if (currentTopics().join(",") !== initialTopics) void syncSubscriptions();
  });

  source.addEventListener("subscribed", (event) => {
    if (!currentStream()) return;
    try {
      const data = JSON.parse(event.data || "{}");
      for (const entry of data.refused || []) {
        notify(entry.topic, { type: "refused", topic: entry.topic, code: entry.code });
      }
    } catch { /* a malformed frame is ignored, never thrown */ }
  });

  source.addEventListener("ev", (event) => {
    if (!currentStream()) return;
    let frame;
    try { frame = JSON.parse(event.data || "{}"); } catch { return; }
    if (!frame?.topic) return;
    emitDebug("event", { topic: frame.topic, event: frame.event });
    notify(frame.topic, { type: "event", topic: frame.topic, event: frame.event, data: frame.data ?? null, at: frame.at });
  });

  source.addEventListener("resync", (event) => {
    if (!currentStream()) return;
    let frame = {};
    try { frame = JSON.parse(event.data || "{}"); } catch { /* reason is optional */ }
    emitDebug("resync", { reason: frame.reason ?? null });
    if (frame.topic) notify(frame.topic, { type: "resync", topic: frame.topic, reason: frame.reason });
    else notifyAllResync(frame.reason || "server");
  });

  source.addEventListener("hb", () => { /* liveness only; keeps proxies open */ });

  source.onerror = () => {
    if (!currentStream()) return;
    status = "error";
    emitDebug("error");
    // readyState CLOSED means EventSource has given up and will not retry.
    teardown(); scheduleReconnect();
  };
}

/**
 * Subscribe to one semantic topic.
 *
 * @param {string} topic    a topic built by `roraTopics.js` — never a table name
 * @param {(payload: {type:"event"|"resync"|"refused", ...}) => void} handler
 * @returns {{ ok: boolean, reason: string, unsubscribe: () => void }}
 */
export function subscribeRealtime(topic, handler) {
  if (!enabled()) return { ok: false, reason: REALTIME_REASON.DISABLED, unsubscribe: () => {} };
  if (!apiOrigin()) return { ok: false, reason: REALTIME_REASON.NOT_CONFIGURED, unsubscribe: () => {} };
  if (typeof topic !== "string" || !topic) {
    return { ok: false, reason: REALTIME_REASON.INVALID_TOPIC, unsubscribe: () => {} };
  }

  let set = handlers.get(topic);
  const isNewTopic = !set;
  if (!set) { set = new Set(); handlers.set(topic, set); }
  set.add(handler);

  if (!source) open();
  else if (isNewTopic) void syncSubscriptions();

  let released = false;
  return {
    ok: true,
    reason: REALTIME_REASON.SUBSCRIBED,
    unsubscribe() {
      if (released) return;
      released = true;
      const current = handlers.get(topic);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) {
        handlers.delete(topic);
        // The last consumer of the last topic closes the stream, so an idle tab
        // holds no server connection.
        if (handlers.size === 0) {
          if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
          teardown();
        }
        else void syncSubscriptions();
      }
    },
  };
}

/**
 * Drop every subscription and close the stream.
 *
 * Called on logout. The Supabase path had no equivalent — `clearRealtimeToken`
 * exists but has never had a caller, so a signed-out tab kept the previous
 * account's JWT on a shared socket until it expired. Here there is no token to
 * leak, and the stream is closed outright.
 */
export function closeRealtime() {
  handlers.clear();
  reconnectAttempt = 0;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  teardown();
  status = "closed";
}

export function realtimeStatus() {
  return { status, connectionId, topics: currentTopics(), enabled: enabled() };
}

// Native lifecycle only; keep desired topics so ready triggers their rereads.
export function suspendRealtime() {
  suspended = true;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  teardown();
  status = "closed";
}
export function resumeRealtime() {
  suspended = false;
  reconnectAttempt = 0;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  open();
}

export function realtimeDebugSnapshot() {
  return [...debugLog];
}
