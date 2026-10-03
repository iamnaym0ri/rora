// RORA REALTIME GATEWAY — CONNECTION HUB
// ============================================================================
// The in-memory registry of live streams on THIS backend instance: who is
// connected, what they are subscribed to, and how a frame reaches them.
//
// Everything here is bounded, because an abandoned tab, a slow client and a
// hostile one must all cost a fixed, known amount of memory:
//
//   · connections per instance, and per account;
//   · topics per connection;
//   · frames queued for one slow client — and when that fills, the connection
//     is not killed and the queue is not grown. It is sent one `resync` frame
//     and the backlog is dropped. That is safe precisely because nine of the ten
//     flows are doorbells: the client refetches from the authoritative endpoint
//     and is immediately correct again.
//
// The other half of this file is the re-authorization sweep. A subscription is
// not a grant that lasts as long as the socket: every live subscription is
// re-checked on a timer, so a revoked membership, a closed thread or a withdrawn
// owner capability stops delivery within one sweep. It is the realtime
// counterpart of the Media Gateway rule that a private byte route re-runs its
// authority on every request.

import crypto from "node:crypto";

import { logger } from "../shared/logger.js";
import {
  FRAME,
  SUB_ERROR,
  realtimeLimits,
} from "./realtimeContract.js";
import { authorizeTopic, isSelfScopedTopic } from "./realtimeTopics.js";

// connectionId -> connection
const connections = new Map();
// userId -> Set<connectionId>
const byUser = new Map();
// topic -> Set<connectionId>
const byTopic = new Map();

const counters = {
  connectionsOpened: 0,
  connectionsClosed: 0,
  subscriptionsGranted: 0,
  subscriptionsRefused: 0,
  subscriptionsRevoked: 0,
  eventsDelivered: 0,
  eventsDropped: 0,
  resyncsSent: 0,
  slowClients: 0,
  authoritySweeps: 0,
  sessionClosures: 0,
};

let sweepTimer = null;

function addTo(map, key, value) {
  let set = map.get(key);
  if (!set) { set = new Set(); map.set(key, set); }
  set.add(value);
}

function removeFrom(map, key, value) {
  const set = map.get(key);
  if (!set) return;
  set.delete(value);
  if (set.size === 0) map.delete(key);
}

// ─── Connection lifecycle ────────────────────────────────────────────────────

/**
 * Register a live stream.
 *
 * `write(frameName, data)` is supplied by the transport so the hub never needs
 * to know it is speaking SSE — the same hub would serve a WebSocket unchanged.
 *
 * `sessionTag` names the session that opened the stream, so ending that
 * session can end its streams (`closeSessionConnections`). It is an opaque
 * digest minted by `realtimeSessions.js` — never the session id — and it is
 * never logged, reported in a snapshot or written to a frame.
 */
export function openConnection({ userId, sessionTag = null, write, close }) {
  const limits = realtimeLimits();
  if (connections.size >= limits.maxConnections) {
    return { ok: false, code: "connection_limit" };
  }
  const existing = byUser.get(userId);
  if (existing && existing.size >= limits.maxConnectionsPerUser) {
    // The OLDEST stream is closed rather than the new one refused: a person who
    // opens a ninth tab should get realtime in the tab they are looking at, and
    // an abandoned tab is the one that should lose it.
    const oldest = [...existing][0];
    closeConnection(oldest, "superseded");
  }

  const id = crypto.randomUUID();
  const connection = {
    id,
    userId,
    sessionTag: sessionTag || null,
    write,
    close,
    topics: new Set(),
    queue: [],
    draining: false,
    overflowed: false,
    openedAt: Date.now(),
  };
  connections.set(id, connection);
  addTo(byUser, userId, id);
  counters.connectionsOpened += 1;
  ensureSweep();
  return { ok: true, connection };
}

export function closeConnection(connectionId, reason = "closed") {
  const connection = connections.get(connectionId);
  if (!connection) return false;
  for (const topic of connection.topics) removeFrom(byTopic, topic, connectionId);
  connection.topics.clear();
  connection.queue.length = 0;
  removeFrom(byUser, connection.userId, connectionId);
  connections.delete(connectionId);
  counters.connectionsClosed += 1;
  try { connection.close?.(reason); } catch { /* the socket is already gone */ }
  if (connections.size === 0) stopSweep();
  return true;
}

export function getConnection(connectionId) {
  return connections.get(connectionId) || null;
}

/**
 * Close this instance's streams for sessions that have ended.
 *
 * `sessionTags` (an array) names the ended sessions — a sign-out, one device
 * revoked by its owner. `sessionTags: null` means every session of the account
 * ended except the ones in `keepTags` — sign out everywhere else, a password
 * change or reset, deletion, deactivation, a moderation action. Anything else
 * closes nothing, so a malformed bus message can never widen into an
 * account-wide close.
 *
 * Only the named account's streams are considered, so a tag can never reach
 * another account's stream. A stream with no tag cannot be attributed to a
 * session, so it ends only in the account-wide case.
 */
export function closeSessionConnections({ userId, sessionTags, keepTags = [], reason = "session_ended" }) {
  const owner = Number(userId);
  if (!Number.isInteger(owner) || owner <= 0) return 0;
  if (sessionTags !== null && !Array.isArray(sessionTags)) return 0;
  if (!Array.isArray(keepTags)) return 0;

  const only = sessionTags ? new Set(sessionTags) : null;
  const keep = new Set(keepTags);
  let closed = 0;
  for (const [ownerId, ids] of [...byUser]) {
    if (Number(ownerId) !== owner) continue;
    for (const connectionId of [...ids]) {
      const tag = connections.get(connectionId)?.sessionTag || null;
      const ended = only ? Boolean(tag && only.has(tag)) : !(tag && keep.has(tag));
      if (ended && closeConnection(connectionId, reason)) closed += 1;
    }
  }
  counters.sessionClosures += closed;
  return closed;
}

// ─── Delivery ────────────────────────────────────────────────────────────────

function deliver(connection, frameName, data) {
  const limits = realtimeLimits();
  if (connection.queue.length >= limits.maxQueuedFrames) {
    // The backlog is dropped and replaced by a single instruction to reread.
    // Growing the queue would let one stalled reader hold unbounded memory.
    if (!connection.overflowed) {
      connection.overflowed = true;
      counters.slowClients += 1;
      counters.eventsDropped += connection.queue.length;
      connection.queue.length = 0;
      connection.queue.push([FRAME.RESYNC, { topic: null, reason: "slow_client" }]);
      counters.resyncsSent += 1;
    } else {
      counters.eventsDropped += 1;
    }
  } else {
    connection.queue.push([frameName, data]);
  }
  flush(connection);
}

function flush(connection) {
  if (connection.draining) return;
  connection.draining = true;
  try {
    while (connection.queue.length) {
      // PEEK, then write, then dequeue. Shifting first would silently DROP the
      // frame whenever the socket applied backpressure — the one case the queue
      // exists to survive.
      const [frameName, data] = connection.queue[0];
      const wrote = connection.write(frameName, data);
      // `write` returns false when the socket buffer is full. Leave the frame in
      // place and let the transport call `flush` again on drain, so backpressure
      // propagates instead of being absorbed by an ever-growing array.
      if (wrote === false) break;
      connection.queue.shift();
    }
    if (connection.queue.length === 0) connection.overflowed = false;
  } catch (error) {
    logger.debug({ err: error }, "[realtime] write failed; closing connection");
    connection.draining = false;
    closeConnection(connection.id, "write_failed");
    return;
  }
  connection.draining = false;
}

export function resumeConnection(connectionId) {
  const connection = connections.get(connectionId);
  if (connection) flush(connection);
}

/**
 * Deliver one event to every connection subscribed to `topic`.
 *
 * `audienceUserId` is the safety catch for self-scoped topics. `inbox` is one
 * topic string shared by every signed-in account, so an inbox event MUST name
 * its recipient or it would reach everybody holding the string. A self-scoped
 * topic with no audience is refused outright rather than broadcast.
 */
export function publishLocal({ topic, event, data = null, audienceUserId = null }) {
  const subscribers = byTopic.get(topic);
  if (!subscribers || subscribers.size === 0) return 0;

  if (isSelfScopedTopic(topic) && audienceUserId == null) {
    logger.warn({ topic }, "[realtime] refused to fan out a self-scoped topic with no audience");
    return 0;
  }

  const frame = { topic, event, at: new Date().toISOString(), ...(data ? { data } : {}) };
  let delivered = 0;
  for (const connectionId of subscribers) {
    const connection = connections.get(connectionId);
    if (!connection) continue;
    if (audienceUserId != null && Number(connection.userId) !== Number(audienceUserId)) continue;
    deliver(connection, FRAME.EVENT, frame);
    delivered += 1;
  }
  counters.eventsDelivered += delivered;
  return delivered;
}

export function sendResync(connectionId, topic, reason) {
  const connection = connections.get(connectionId);
  if (!connection) return;
  counters.resyncsSent += 1;
  deliver(connection, FRAME.RESYNC, { topic, reason });
}

// ─── Subscriptions ───────────────────────────────────────────────────────────

/**
 * Replace a connection's subscription set with `topics`.
 *
 * A full-set replace rather than incremental add/remove, because it is
 * idempotent: a client that reconnects, retries, or races two UI changes always
 * converges on the same state, and there is no way to leak a subscription by
 * losing an `unsubscribe`.
 */
export async function setSubscriptions(connectionId, topics) {
  const connection = connections.get(connectionId);
  if (!connection) return { ok: false, code: "unknown_connection" };

  const limits = realtimeLimits();
  const requested = [...new Set((Array.isArray(topics) ? topics : []).map((t) => String(t || "").trim()).filter(Boolean))];
  if (requested.length > limits.maxTopicsPerConnection) {
    return { ok: false, code: SUB_ERROR.LIMIT_EXCEEDED };
  }

  const granted = [];
  const refused = [];
  for (const topic of requested) {
    if (connection.topics.has(topic)) { granted.push(topic); continue; }
    const verdict = await authorizeTopic({ userId: connection.userId, topic });
    if (verdict.ok) {
      granted.push(topic);
      counters.subscriptionsGranted += 1;
    } else {
      refused.push({ topic, code: verdict.code });
      counters.subscriptionsRefused += 1;
    }
  }

  // Anything no longer requested is dropped, so closing a thread actually stops
  // its delivery rather than leaving a subscription behind for the tab's life.
  for (const topic of [...connection.topics]) {
    if (!granted.includes(topic)) {
      connection.topics.delete(topic);
      removeFrom(byTopic, topic, connectionId);
    }
  }
  for (const topic of granted) {
    if (!connection.topics.has(topic)) {
      connection.topics.add(topic);
      addTo(byTopic, topic, connectionId);
    }
  }

  return { ok: true, topics: [...connection.topics], refused };
}

// ─── Re-authorization sweep ──────────────────────────────────────────────────

function sweepIntervalMs() {
  const raw = Number(process.env.RORA_REALTIME_AUTHORITY_SWEEP_SECONDS);
  const seconds = Number.isFinite(raw) ? Math.min(600, Math.max(15, Math.trunc(raw))) : 60;
  return seconds * 1000;
}

/**
 * Re-check every live subscription and drop the ones that no longer hold.
 *
 * This is what makes revocation real. Without it a subscription authorized once
 * would keep delivering for as long as the tab stayed open, which is exactly the
 * "checked once, then travels on its own" property the Media Gateway phase spent
 * its effort removing.
 *
 * Self-scoped topics are skipped: they carry no id, their audience is the
 * connection's own account, and they are already re-checked implicitly by the
 * session being valid.
 */
export async function sweepAuthority() {
  counters.authoritySweeps += 1;
  for (const connection of [...connections.values()]) {
    for (const topic of [...connection.topics]) {
      if (isSelfScopedTopic(topic)) continue;
      const verdict = await authorizeTopic({ userId: connection.userId, topic });
      if (verdict.ok) continue;
      // An infrastructure failure is not a revocation. Dropping on
      // `unavailable` would turn a database blip into a mass unsubscribe.
      if (verdict.code === SUB_ERROR.UNAVAILABLE) continue;
      connection.topics.delete(topic);
      removeFrom(byTopic, topic, connection.id);
      counters.subscriptionsRevoked += 1;
      deliver(connection, FRAME.SUBSCRIBED, {
        topics: [...connection.topics],
        refused: [{ topic, code: verdict.code }],
      });
    }
  }
}

function ensureSweep() {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    sweepAuthority().catch((error) => logger.warn({ err: error }, "[realtime] authority sweep failed"));
  }, sweepIntervalMs());
  if (typeof sweepTimer.unref === "function") sweepTimer.unref();
}

function stopSweep() {
  if (!sweepTimer) return;
  clearInterval(sweepTimer);
  sweepTimer = null;
}

// ─── Drain ───────────────────────────────────────────────────────────────────

/**
 * Close every stream, for a rolling deploy.
 *
 * `server.close()` does NOT end an in-flight SSE response, so without this a
 * deploy would wait out the 10-second force-exit every time. Each client is told
 * to resync before the close, so it reconnects to the new instance and refetches
 * rather than silently missing whatever happened during the gap.
 */
export function drainAll(reason = "draining") {
  for (const connection of [...connections.values()]) {
    try { connection.write(FRAME.RESYNC, { topic: null, reason }); } catch { /* going away anyway */ }
    closeConnection(connection.id, reason);
  }
  stopSweep();
}

// ─── Observability ───────────────────────────────────────────────────────────

export function realtimeSnapshot() {
  const topicFlows = new Map();
  for (const topic of byTopic.keys()) {
    const flow = topic.includes(":") ? topic.slice(0, topic.indexOf(":")) : topic;
    topicFlows.set(flow, (topicFlows.get(flow) || 0) + (byTopic.get(topic)?.size || 0));
  }
  return {
    // Counts and coarse shapes only. No user id, no topic parameter, no payload
    // — an operational snapshot must not become a directory of who is reading
    // which thread.
    connections: connections.size,
    distinctUsers: byUser.size,
    distinctTopics: byTopic.size,
    subscriptionsByFlow: Object.fromEntries(topicFlows),
    counters: { ...counters },
    limits: realtimeLimits(),
  };
}

export const __test = Object.freeze({
  reset() {
    for (const id of [...connections.keys()]) closeConnection(id, "test_reset");
    connections.clear(); byUser.clear(); byTopic.clear();
    for (const key of Object.keys(counters)) counters[key] = 0;
    stopSweep();
  },
  connections, byUser, byTopic, counters,
});
