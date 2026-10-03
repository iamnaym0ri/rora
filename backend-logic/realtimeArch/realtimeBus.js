// RORA REALTIME GATEWAY — CROSS-INSTANCE EVENT BUS
// ============================================================================
// A client is connected to ONE backend instance. The write that should notify it
// may land on another. This module is the only thing that closes that gap.
//
//   emit() ─┬─► publishLocal()            the connections on THIS instance
//           └─► Redis PUBLISH ──► every other instance ──► publishLocal()
//
// Two deliberate constraints:
//
// 1. IT CREATES ITS OWN REDIS CONNECTIONS. `shared/rateLimit.js` holds a client
//    but does not export it, and that is correct: an ioredis connection that has
//    SUBSCRIBEd enters subscriber mode and can no longer serve INCR/EXPIRE.
//    Sharing it would silently break rate limiting. The pattern is reused —
//    `REDIS_URL`, lazy connect, bounded retries — the instance is not.
//
// 2. WITHOUT REDIS IT DEGRADES, IT DOES NOT FAIL. No `REDIS_URL` means
//    single-instance fan-out: every connection on this instance still works, and
//    a client attached to another instance simply keeps getting its state from
//    the polling and read APIs that are authoritative anyway. That is reported
//    in health rather than hidden, because "realtime silently only works for
//    some users" is the failure mode worth being loud about.
//
// One Redis channel carries every topic. Fan-out is O(instances), not
// O(topics), and each instance filters against its own subscriber map — which
// it must consult regardless.
//
// The same channel carries one control message: SESSIONS ENDED, so a sign-out
// or a revocation handled by one instance also closes that session's streams
// on the others. It carries opaque session tags and an account id, never a
// session id or a cookie. An instance that predates it reads it as an event
// for no topic, which reaches nobody.

import crypto from "node:crypto";

import { logger } from "../shared/logger.js";
import { closeSessionConnections, publishLocal } from "./realtimeHub.js";

const BUS_CHANNEL = "rora:realtime:v1";
const KIND_SESSIONS_ENDED = "sessions.ended";
// Identifies frames this instance published, so it does not deliver its own
// events twice when they come back around the loop.
const INSTANCE_ID = crypto.randomUUID();

let publisher = null;
let subscriber = null;
let redisReady = false;
let initPromise = null;
let lastError = null;
const counters = { published: 0, received: 0, publishFailures: 0 };

function redisUrl() {
  return String(process.env.REDIS_URL || "").trim();
}

async function connect() {
  const url = redisUrl();
  if (!url) return null;
  const { default: Redis } = await import("ioredis");
  const options = {
    maxRetriesPerRequest: 2,
    connectTimeout: 3000,
    lazyConnect: true,
    // A realtime bus that gives up permanently on one blip is worse than one
    // that keeps trying quietly; the cap keeps the backoff bounded.
    retryStrategy: (attempt) => Math.min(30_000, attempt * 1000),
  };

  const pub = new Redis(url, options);
  const sub = new Redis(url, options);
  pub.on("error", (err) => { lastError = err?.message || String(err); redisReady = false; });
  sub.on("error", (err) => { lastError = err?.message || String(err); redisReady = false; });
  pub.on("ready", () => { redisReady = true; lastError = null; });

  await Promise.all([pub.connect(), sub.connect()]);
  await sub.subscribe(BUS_CHANNEL);
  sub.on("message", (_channel, raw) => {
    counters.received += 1;
    let frame;
    try { frame = JSON.parse(raw); } catch { return; }
    if (!frame || frame.from === INSTANCE_ID) return;
    if (frame.kind === KIND_SESSIONS_ENDED) {
      // Both fields must be present: a message that omits them closes nothing.
      closeSessionConnections({ userId: frame.userId, sessionTags: frame.sessionTags, keepTags: frame.keepTags ?? null });
      return;
    }
    publishLocal({
      topic: frame.topic,
      event: frame.event,
      data: frame.data ?? null,
      audienceUserId: frame.audienceUserId ?? null,
    });
  });

  redisReady = true;
  publisher = pub;
  subscriber = sub;
  logger.info({ channel: BUS_CHANNEL }, "[realtime] cross-instance bus connected");
  return pub;
}

export async function startRealtimeBus() {
  if (initPromise) return initPromise;
  initPromise = connect().catch((error) => {
    lastError = error?.message || String(error);
    redisReady = false;
    logger.warn(
      { err: error },
      "[realtime] cross-instance bus unavailable — realtime is single-instance; polling and read APIs remain authoritative",
    );
    return null;
  });
  return initPromise;
}

export async function stopRealtimeBus() {
  const closing = [publisher, subscriber].filter(Boolean);
  publisher = null; subscriber = null; redisReady = false; initPromise = null;
  await Promise.allSettled(closing.map((client) => client.quit()));
}

/**
 * Publish one semantic event.
 *
 * Local delivery happens FIRST and unconditionally, so a Redis failure can never
 * stop this instance's own clients from being notified. The cross-instance hop
 * is best-effort by design — a lost hop costs a doorbell, and every doorbell has
 * an authoritative read behind it.
 */
export function emit({ topic, event, data = null, audienceUserId = null }) {
  if (!topic || !event) return 0;
  const delivered = publishLocal({ topic, event, data, audienceUserId });

  if (publisher && redisReady) {
    const frame = JSON.stringify({ from: INSTANCE_ID, topic, event, data, audienceUserId });
    publisher.publish(BUS_CHANNEL, frame).then(
      () => { counters.published += 1; },
      (error) => {
        counters.publishFailures += 1;
        logger.debug({ err: error }, "[realtime] bus publish failed");
      },
    );
  }
  return delivered;
}

/**
 * Close the streams of sessions that have ended, on every instance.
 *
 * The same shape as `emit`: this instance first and unconditionally, then the
 * others best-effort. A lost hop is bounded by each stream's own session check
 * on its heartbeat (`realtimeRoutes.js`), so it costs at most one interval.
 */
export function endSessionsEverywhere({ userId, sessionTags, keepTags = [] }) {
  const closed = closeSessionConnections({ userId, sessionTags, keepTags });

  if (publisher && redisReady) {
    const message = JSON.stringify({ from: INSTANCE_ID, kind: KIND_SESSIONS_ENDED, userId, sessionTags, keepTags });
    publisher.publish(BUS_CHANNEL, message).then(
      () => { counters.published += 1; },
      (error) => {
        counters.publishFailures += 1;
        logger.debug({ err: error }, "[realtime] bus publish failed");
      },
    );
  }
  return closed;
}

export function realtimeBusSnapshot() {
  return {
    instanceId: INSTANCE_ID,
    configured: Boolean(redisUrl()),
    ready: redisReady,
    // The honest name for "events only reach clients on this instance".
    multiInstance: Boolean(publisher && redisReady),
    counters: { ...counters },
    lastError,
  };
}
