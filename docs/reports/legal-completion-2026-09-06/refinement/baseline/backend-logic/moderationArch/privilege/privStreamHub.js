// PRIVILEGED PORTAL STREAM — THE CONNECTION HUB.
//
// The in-memory registry of privileged streams on THIS instance: who is
// connected, what they are subscribed to, and how a frame reaches them.
//
// This is deliberately NOT `realtimeArch/realtimeHub.js`. That hub is keyed by
// `userId` and authorizes through `authorizeTopic`, which knows about verse
// memberships and thread participation. A privileged session is a different
// principal — different lifetime, different revocation path, different blast
// radius — and merging the two would put one authorization function in charge
// of both. The first mistake in it would be a cross-principal leak, and the
// blast radius on this side is the platform's emergency controls. The bounded,
// re-authorizing shape is reused; the registry is not.

import crypto from "node:crypto";

import { logger } from "../../shared/logger.js";
import { canDo } from "./privilegePolicyGate.js";
import {
  PRIV_FRAME,
  PRIV_STREAM_END,
  PRIV_TOPIC,
  TOPIC_ACTION,
  parsePrivTopic,
  privStreamLimits,
} from "./privStreamContract.js";

// connectionId -> connection
const connections = new Map();
// privileged account id -> Set<connectionId>
const byActor = new Map();
// topic -> Set<connectionId>
const byTopic = new Map();

const counters = {
  opened: 0,
  closed: 0,
  refusedOverLimit: 0,
  subscriptionsGranted: 0,
  subscriptionsRefused: 0,
  subscriptionsRevoked: 0,
  framesDelivered: 0,
  framesDropped: 0,
  resyncsSent: 0,
  slowConsumers: 0,
  reauthorizationSweeps: 0,
  sessionsRevoked: 0,
};

let reauthorizeTimer = null;

/**
 * How a session is re-checked. INJECTED rather than imported.
 *
 * The hub used to import `privilegeAuthService`, which pulls in the Supabase
 * client at import time — so merely importing the connection registry opened a
 * database client, and an isolated test of the delivery path could not be
 * written without one. The registry does not need to know how a session is
 * looked up; it needs to know whether one is still valid. The router supplies
 * the real lookup; a test supplies its own.
 */
let sessionLookup = async () => null;

export function setSessionLookup(lookup) {
  sessionLookup = typeof lookup === "function" ? lookup : (async () => null);
}

function indexTopic(topic, connectionId) {
  if (!byTopic.has(topic)) byTopic.set(topic, new Set());
  byTopic.get(topic).add(connectionId);
}

function unindexTopic(topic, connectionId) {
  const set = byTopic.get(topic);
  if (!set) return;
  set.delete(connectionId);
  if (!set.size) byTopic.delete(topic);
}

/**
 * Open a privileged stream.
 *
 * Refuses over the per-instance and per-actor ceilings rather than growing:
 * repeated mounts of a component that forgets to close would otherwise
 * accumulate connections until the process runs out of sockets, and a portal
 * bug must not become an outage.
 */
export function openConnection({ actor, session, write, close }) {
  const limits = privStreamLimits();

  if (connections.size >= limits.maxConnections) {
    counters.refusedOverLimit += 1;
    return { ok: false, reason: PRIV_STREAM_END.TOO_MANY };
  }

  const existing = byActor.get(actor.id);
  if (existing && existing.size >= limits.maxConnectionsPerActor) {
    // The OLDEST is closed, not the new one refused: an operator whose tab
    // crashed should not be locked out of their own portal by the ghost of it.
    const oldest = [...existing][0];
    closeConnection(oldest, PRIV_STREAM_END.TOO_MANY);
  }

  const connectionId = crypto.randomUUID();
  const connection = {
    id: connectionId,
    actorId: actor.id,
    actorTier: actor.tier,
    sessionId: session?.id || null,
    // The session TOKEN is never held here. Re-authorization goes through the
    // session id and the auth service, so a leaked heap holds no credential.
    topics: new Set(),
    queue: [],
    write,
    close,
    openedAt: Date.now(),
    lastSentAt: Date.now(),
    // What this connection has been TOLD, so a duplicate revision can be
    // rejected rather than re-delivered.
    revisions: new Map(),
    closed: false,
  };

  connections.set(connectionId, connection);
  if (!byActor.has(actor.id)) byActor.set(actor.id, new Set());
  byActor.get(actor.id).add(connectionId);
  counters.opened += 1;

  ensureReauthorizeTimer();
  return { ok: true, connectionId };
}

export function closeConnection(connectionId, reason = PRIV_STREAM_END.CLIENT_CLOSED) {
  const connection = connections.get(connectionId);
  if (!connection) return;
  connection.closed = true;

  for (const topic of connection.topics) unindexTopic(topic, connectionId);
  connection.topics.clear();
  // Purge anything queued for a connection that is going away, so a revoked
  // session cannot receive a frame that was already in flight for it.
  connection.queue.length = 0;
  connection.revisions.clear();

  const actorSet = byActor.get(connection.actorId);
  if (actorSet) {
    actorSet.delete(connectionId);
    if (!actorSet.size) byActor.delete(connection.actorId);
  }
  connections.delete(connectionId);
  counters.closed += 1;

  try { connection.close?.(reason); } catch { /* the socket is already gone */ }
  if (!connections.size) stopReauthorizeTimer();
}

export function getConnection(connectionId) {
  return connections.get(connectionId) || null;
}

/**
 * Set a connection's subscriptions, authorizing each one.
 *
 * Returns the granted set and the refusals separately: a client that asked for
 * something it may not have is told so, rather than silently receiving less
 * than it believes it is watching.
 */
export function setSubscriptions(connectionId, requestedTopics, { authorizeRun } = {}) {
  const connection = connections.get(connectionId);
  if (!connection) return { granted: [], refused: [] };
  const limits = privStreamLimits();

  const granted = [];
  const refused = [];
  const seen = new Set();

  for (const requested of Array.isArray(requestedTopics) ? requestedTopics : []) {
    if (granted.length >= limits.maxTopicsPerConnection) {
      refused.push({ topic: String(requested).slice(0, 64), reason: "too_many_topics" });
      continue;
    }
    const parsed = parsePrivTopic(requested);
    if (!parsed) {
      refused.push({ topic: String(requested).slice(0, 64), reason: "unknown_topic" });
      continue;
    }
    if (seen.has(parsed.topic)) continue;
    seen.add(parsed.topic);

    const action = TOPIC_ACTION[parsed.kind];
    if (!canDo({ tier: connection.actorTier }, action)) {
      counters.subscriptionsRefused += 1;
      refused.push({ topic: parsed.topic, reason: "unauthorized" });
      continue;
    }
    // A run topic is authorized against the RUN, not against the shape of its
    // id: an operator who may view the control plane may not thereby watch a
    // run in a scope they cannot reach.
    if (parsed.kind === PRIV_TOPIC.RUN && typeof authorizeRun === "function"
      && !authorizeRun(parsed.runId, connection)) {
      counters.subscriptionsRefused += 1;
      refused.push({ topic: parsed.topic, reason: "unauthorized" });
      continue;
    }

    granted.push(parsed.topic);
  }

  for (const topic of connection.topics) {
    if (!granted.includes(topic)) unindexTopic(topic, connectionId);
  }
  connection.topics = new Set(granted);
  for (const topic of granted) indexTopic(topic, connectionId);
  counters.subscriptionsGranted += granted.length;

  return { granted, refused };
}

function enqueue(connection, frame) {
  const limits = privStreamLimits();

  if (connection.queue.length >= limits.maxQueuedFrames) {
    // The backlog is DROPPED and one resync is sent. Not killed, not grown:
    // every frame here is either a doorbell or a small projection, so a client
    // told to resynchronize is immediately correct again.
    counters.slowConsumers += 1;
    counters.framesDropped += connection.queue.length;
    connection.queue.length = 0;
    connection.revisions.clear();
    connection.queue.push({ event: PRIV_FRAME.RESYNC, data: { reason: "slow_consumer" } });
    counters.resyncsSent += 1;
  } else {
    connection.queue.push(frame);
  }

  flush(connection);
}

function flush(connection) {
  if (connection.closed) return;
  while (connection.queue.length) {
    const frame = connection.queue.shift();
    try {
      connection.write(frame);
      connection.lastSentAt = Date.now();
      counters.framesDelivered += 1;
    } catch (err) {
      logger.warn({ err, context: "privStreamHub" }, "Privileged stream write failed; closing");
      closeConnection(connection.id, PRIV_STREAM_END.CLIENT_CLOSED);
      return;
    }
  }
}

/**
 * Deliver to every local subscriber of a topic.
 *
 * The tier check is repeated HERE, not only at subscribe time. A promotion or
 * demotion between subscribing and sending is exactly the window in which a
 * subscription-time-only check leaks.
 */
export function publishLocal({ topic, event, data = null, revision = null }) {
  const subscribers = byTopic.get(topic);
  if (!subscribers || !subscribers.size) return 0;

  const parsed = parsePrivTopic(topic);
  const action = parsed ? TOPIC_ACTION[parsed.kind] : null;

  let delivered = 0;
  for (const connectionId of [...subscribers]) {
    const connection = connections.get(connectionId);
    if (!connection || connection.closed) continue;
    if (action && !canDo({ tier: connection.actorTier }, action)) {
      revokeTopic(connection, topic, "tier_no_longer_permits");
      continue;
    }
    // A revision the connection already holds is not re-sent. Reconnects and
    // the watcher can both produce the same revision, and delivering it twice
    // makes a client redraw for nothing.
    if (revision !== null && connection.revisions.get(topic) === revision) continue;
    if (revision !== null) connection.revisions.set(topic, revision);

    enqueue(connection, { event, data: { topic, revision, ...(data || {}) } });
    delivered += 1;
  }
  return delivered;
}

function revokeTopic(connection, topic, reason) {
  unindexTopic(topic, connection.id);
  connection.topics.delete(topic);
  connection.revisions.delete(topic);
  counters.subscriptionsRevoked += 1;
  enqueue(connection, { event: PRIV_FRAME.REVOKED, data: { topic, reason } });
}

export function sendHeartbeat(connectionId, payload) {
  const connection = connections.get(connectionId);
  if (!connection) return;
  enqueue(connection, { event: PRIV_FRAME.HEARTBEAT, data: payload });
}

export function sendTo(connectionId, event, data) {
  const connection = connections.get(connectionId);
  if (!connection) return;
  enqueue(connection, { event, data });
}

/**
 * Re-authorize every live subscription.
 *
 * A subscription is not a grant that lasts as long as the socket. This runs on
 * a timer so a revoked session, a demoted tier or a logged-out operator stops
 * receiving privileged state within one sweep rather than at whatever point
 * they happen to reload.
 */
export async function reauthorizeSweep() {
  counters.reauthorizationSweeps += 1;
  const limits = privStreamLimits();
  const now = Date.now();

  for (const connection of [...connections.values()]) {
    if (now - connection.openedAt > limits.maxConnectionMs) {
      closeConnection(connection.id, PRIV_STREAM_END.LIFETIME_REACHED);
      continue;
    }

    let session = null;
    try {
      session = connection.sessionId ? await sessionLookup(connection.sessionId) : null;
    } catch (err) {
      logger.warn({ err, context: "privStreamHub" }, "Privileged stream re-authorization lookup failed");
      // A lookup failure is NOT treated as authorized. The stream closes and
      // the client reconnects, which re-runs the full authorization path.
      closeConnection(connection.id, PRIV_STREAM_END.SESSION_INVALID);
      continue;
    }

    const invalid = !session
      || session.invalidated_at
      || (session.expires_at && new Date(session.expires_at).getTime() <= now);
    if (invalid) {
      counters.sessionsRevoked += 1;
      closeConnection(connection.id, PRIV_STREAM_END.SESSION_INVALID);
      continue;
    }

    // A tier recorded at session creation that no longer matches means the
    // account moved. Close rather than downgrade: the client will reconnect and
    // be authorized as it now stands.
    if (session.tier_at_creation && session.tier_at_creation !== connection.actorTier) {
      closeConnection(connection.id, PRIV_STREAM_END.TIER_CHANGED);
      continue;
    }

    for (const topic of [...connection.topics]) {
      const parsed = parsePrivTopic(topic);
      const action = parsed ? TOPIC_ACTION[parsed.kind] : null;
      if (action && !canDo({ tier: connection.actorTier }, action)) {
        revokeTopic(connection, topic, "tier_no_longer_permits");
      }
    }
  }
}

function ensureReauthorizeTimer() {
  if (reauthorizeTimer) return;
  const limits = privStreamLimits();
  reauthorizeTimer = setInterval(() => {
    reauthorizeSweep().catch((err) =>
      logger.error({ err, context: "privStreamHub" }, "Privileged stream sweep failed"));
  }, limits.reauthorizeMs);
  // Never keeps the process alive on its own.
  reauthorizeTimer.unref?.();
}

function stopReauthorizeTimer() {
  if (!reauthorizeTimer) return;
  clearInterval(reauthorizeTimer);
  reauthorizeTimer = null;
}

export function drainAll(reason = PRIV_STREAM_END.SERVER_DRAINING) {
  for (const connectionId of [...connections.keys()]) closeConnection(connectionId, reason);
  stopReauthorizeTimer();
}

export function privStreamSnapshot() {
  const topics = {};
  for (const [topic, set] of byTopic) topics[topic] = set.size;
  return {
    connections: connections.size,
    actors: byActor.size,
    topics,
    counters: { ...counters },
    limits: privStreamLimits(),
  };
}

export const __test = Object.freeze({
  reset() {
    sessionLookup = async () => null;
    for (const connectionId of [...connections.keys()]) closeConnection(connectionId, "test_reset");
    connections.clear();
    byActor.clear();
    byTopic.clear();
    for (const key of Object.keys(counters)) counters[key] = 0;
    stopReauthorizeTimer();
  },
  connections,
  byTopic,
});
