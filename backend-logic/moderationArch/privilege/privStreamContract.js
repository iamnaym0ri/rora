// PRIVILEGED PORTAL STREAM — THE CONTRACT.
//
// R6. One shared update facility for the four things an operator must not learn
// about late: the emergency state, the automation posture, runs needing an
// operator, and the run they are watching right now. Everything else in the
// portal stays manual — but manual is not the same as immutable, so every
// manual surface still says when it last observed its data.
//
// FIVE RULES, EACH OF WHICH SHAPES SOMETHING BELOW.
//
// 1. THIS IS NOT `/rora/realtime`. That gateway authorizes ordinary user
//    sessions against user-scoped topics. A privileged session is a different
//    principal with a different lifetime, a different revocation path and a
//    different blast radius. Sharing the hub would mean one `authorizeTopic`
//    deciding both, and the first mistake in it would be a cross-principal
//    leak. Separate registry, separate channel, separate authorization.
//
// 2. FRAMES CARRY STATE AND INVALIDATION, NEVER AUTHORITY. Nothing on this
//    stream grants a capability or commands an execution. A frame at most says
//    "the emergency state changed, refetch it" or carries the small read-only
//    projection the header needs. An operator who receives every frame this
//    stream can send gains no permission they did not already have.
//
// 3. A DURABLE ROW IS NOT AN EVENT PRODUCER. `emergency_state` changing in the
//    database notifies nobody. Delivery needs a producer, and there are three:
//    the mutation paths emit directly, a bounded snapshot watcher catches
//    changes made by another process or by raw SQL, and a reconnect always
//    re-fetches an authorized snapshot. Adding an SSE route alone would not
//    have completed delivery, and this contract says so where it can be read.
//
// 4. A HEARTBEAT DOES NOT PROVE FRESHNESS. Transport state and
//    data-last-observed are two different facts and the UI shows them apart. A
//    stream can be perfectly connected while the watcher behind it is stuck.
//
// 5. BOUNDED, ALWAYS. Connections per instance and per actor, topics per
//    connection, frames queued for a slow consumer. When the queue fills, the
//    backlog is dropped and one `resync` is sent — safe precisely because these
//    are doorbells, and the authoritative answer is one refetch away.

export const PRIV_STREAM_PROTOCOL_VERSION = 1;

/** Mounted INSIDE the concealed portal base, behind the privileged session. */
export const PRIV_STREAM_PATH = "/stream";
export const PRIV_STREAM_HEALTH_PATH = "/stream/health";

/**
 * SSE event names.
 *
 * `hello` carries the snapshot revision so a client can reject an obsolete or
 * duplicate one; `resync` tells a client its view may have gaps and it must
 * refetch rather than trust what it holds.
 */
export const PRIV_FRAME = Object.freeze({
  HELLO: "hello",
  HEARTBEAT: "heartbeat",
  STATE: "state",
  INVALIDATE: "invalidate",
  RESYNC: "resync",
  REVOKED: "revoked",
});

/**
 * The five topics, and nothing else.
 *
 * Deliberately a CLOSED set with a fixed tier requirement each. A topic is not
 * a string a client may invent: an unknown topic is refused, and a run topic is
 * authorized against the run, not against the shape of its id.
 *
 * `growth` is the fifth: "an account was created". Its frames carry a time and
 * nothing about who — the screen refetches the counts through the endpoint
 * that enforces its own tier check, like every other topic here.
 */
export const PRIV_TOPIC = Object.freeze({
  EMERGENCY: "emergency",
  AUTOMATION: "automation",
  OPEN_RUNS: "open_runs",
  RUN: "run",
  GROWTH: "growth",
});

/** Which action each topic requires. Checked on subscribe AND before every send. */
export const TOPIC_ACTION = Object.freeze({
  [PRIV_TOPIC.EMERGENCY]: "review_queue",
  [PRIV_TOPIC.AUTOMATION]: "view_automation_policies",
  [PRIV_TOPIC.OPEN_RUNS]: "view_control_plane",
  [PRIV_TOPIC.RUN]: "view_control_plane",
  [PRIV_TOPIC.GROWTH]: "view_platform_growth",
});

const RUN_TOPIC = /^run:(\d{1,18})$/;

/**
 * Parse a topic string into something authorizable, or null.
 *
 * Returns null rather than throwing, and never returns the caller's string: a
 * topic reaches a subscription map, and a map keyed by unvalidated client input
 * is how one connection ends up receiving another's frames.
 */
export function parsePrivTopic(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 64) return null;

  if (raw === PRIV_TOPIC.EMERGENCY || raw === PRIV_TOPIC.AUTOMATION || raw === PRIV_TOPIC.OPEN_RUNS
    || raw === PRIV_TOPIC.GROWTH) {
    return { kind: raw, topic: raw, runId: null };
  }

  const run = RUN_TOPIC.exec(raw);
  if (run) {
    const runId = Number.parseInt(run[1], 10);
    if (!Number.isSafeInteger(runId) || runId <= 0) return null;
    return { kind: PRIV_TOPIC.RUN, topic: `run:${runId}`, runId };
  }

  return null;
}

export function buildRunTopic(runId) {
  const id = Number.parseInt(runId, 10);
  return Number.isSafeInteger(id) && id > 0 ? `run:${id}` : null;
}

/**
 * Bounds. Every one of these is a memory ceiling that an abandoned tab, a slow
 * client and a hostile one must all respect.
 */
export function privStreamLimits() {
  const int = (name, fallback, min, max) => {
    const parsed = Number.parseInt(process.env[name], 10);
    return Number.isInteger(parsed) ? Math.min(Math.max(parsed, min), max) : fallback;
  };
  return Object.freeze({
    maxConnections: int("PRIV_STREAM_MAX_CONNECTIONS", 200, 1, 5000),
    maxConnectionsPerActor: int("PRIV_STREAM_MAX_PER_ACTOR", 4, 1, 20),
    maxTopicsPerConnection: int("PRIV_STREAM_MAX_TOPICS", 8, 1, 32),
    // A slow consumer is bounded by frames, not by bytes: the frames are small
    // and fixed-shape, so a count is the honest ceiling.
    maxQueuedFrames: int("PRIV_STREAM_MAX_QUEUE", 32, 4, 512),
    heartbeatMs: int("PRIV_STREAM_HEARTBEAT_MS", 15_000, 1_000, 120_000),
    // How often a live subscription is re-authorized. A subscription is not a
    // grant that lasts as long as the socket.
    reauthorizeMs: int("PRIV_STREAM_REAUTH_MS", 20_000, 2_000, 120_000),
    // The snapshot watcher's interval. This is the LIVE path's floor for a
    // change made by another process; direct emits are immediate.
    watchIntervalMs: int("PRIV_STREAM_WATCH_MS", 3_000, 1_000, 60_000),
    // The labelled degraded interval, used when the live path is unavailable.
    // A longer interval is not the same freshness claim and is shown as such.
    fallbackPollMs: int("PRIV_STREAM_FALLBACK_MS", 15_000, 5_000, 300_000),
    maxConnectionMs: int("PRIV_STREAM_MAX_LIFETIME_MS", 30 * 60_000, 60_000, 8 * 3_600_000),
  });
}

/** Reasons a stream ends, so the client can tell "retry" from "stop". */
export const PRIV_STREAM_END = Object.freeze({
  SESSION_INVALID: "session_invalid",
  TIER_CHANGED: "tier_changed",
  LIFETIME_REACHED: "lifetime_reached",
  SERVER_DRAINING: "server_draining",
  CLIENT_CLOSED: "client_closed",
  TOO_MANY: "too_many_connections",
});

/**
 * Whether a client should reconnect after this ending.
 *
 * `session_invalid` must NOT reconnect: an authenticated client retrying
 * forever after its session is gone is a self-inflicted denial of service
 * against its own backend, and it will never succeed.
 */
export function shouldReconnect(reason) {
  return reason === PRIV_STREAM_END.LIFETIME_REACHED
    || reason === PRIV_STREAM_END.SERVER_DRAINING;
}
