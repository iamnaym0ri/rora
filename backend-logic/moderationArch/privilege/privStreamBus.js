// PRIVILEGED PORTAL STREAM — CROSS-INSTANCE DELIVERY.
//
// An operator is connected to ONE backend instance. The emergency switch they
// need to see may be thrown against another. This module is the only thing that
// closes that gap for privileged frames.
//
//   emit() ─┬─► publishLocal()             the privileged streams on THIS instance
//           └─► Redis PUBLISH ──► every other instance ──► publishLocal()
//
// It follows `realtimeArch/realtimeBus.js` deliberately and closely: same
// `REDIS_URL`, same lazy connect, same bounded retry, same instance-id dedupe
// so an instance does not deliver its own frames twice. What it does NOT do is
// share that module's channel or its `publishLocal`, because that one delivers
// into the ordinary-user hub. A privileged frame must never be able to land in
// a user connection, and the cheapest way to guarantee that is for the two to
// have no code path in common past this point.
//
// WITHOUT REDIS IT DEGRADES, IT DOES NOT FAIL. No `REDIS_URL` means
// single-instance fan-out: streams on this instance still work, and the portal
// falls back to a clearly labelled longer poll for the rest. That is reported
// in health rather than hidden — "live for some operators and silently stale
// for others" is the failure worth being loud about, and on this surface the
// stale operator is the one holding the emergency controls.

import crypto from "node:crypto";

import { logger } from "../../shared/logger.js";
import { publishLocal } from "./privStreamHub.js";

const BUS_CHANNEL = "rora:privstream:v1";
const INSTANCE_ID = crypto.randomUUID();

let publisher = null;
let subscriber = null;
let redisReady = false;
let initPromise = null;
let lastError = null;
const counters = { published: 0, received: 0, publishFailures: 0, localOnly: 0 };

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
    retryStrategy: (attempt) => Math.min(30_000, attempt * 1000),
  };

  // Two clients on purpose: an ioredis connection that has SUBSCRIBEd enters
  // subscriber mode and can no longer PUBLISH.
  publisher = new Redis(url, options);
  subscriber = new Redis(url, options);
  publisher.on("error", (err) => { lastError = err?.message || String(err); });
  subscriber.on("error", (err) => { lastError = err?.message || String(err); });

  await publisher.connect();
  await subscriber.connect();
  await subscriber.subscribe(BUS_CHANNEL);

  subscriber.on("message", (channel, payload) => {
    if (channel !== BUS_CHANNEL) return;
    counters.received += 1;
    try {
      const frame = JSON.parse(payload);
      if (frame.instanceId === INSTANCE_ID) return;   // our own, already delivered
      publishLocal({
        topic: frame.topic,
        event: frame.event,
        data: frame.data || null,
        revision: frame.revision ?? null,
      });
    } catch (err) {
      logger.warn({ err, context: "privStreamBus" }, "Unparseable privileged bus frame");
    }
  });

  redisReady = true;
  lastError = null;
  return publisher;
}

export async function startPrivStreamBus() {
  if (initPromise) return initPromise;
  initPromise = connect().catch((err) => {
    lastError = err?.message || String(err);
    redisReady = false;
    logger.warn({ err, context: "privStreamBus" },
      "Privileged stream bus is single-instance: cross-instance frames will not be delivered");
    return null;
  });
  return initPromise;
}

export async function stopPrivStreamBus() {
  try { await subscriber?.quit(); } catch { /* already gone */ }
  try { await publisher?.quit(); } catch { /* already gone */ }
  subscriber = null;
  publisher = null;
  redisReady = false;
  initPromise = null;
}

/**
 * Publish a privileged frame to every instance.
 *
 * Local delivery is SYNCHRONOUS and happens first, so an operator on the
 * instance that handled the mutation sees it immediately regardless of the
 * bus's state. The Redis publish is best-effort on top of that.
 */
export function emit({ topic, event, data = null, revision = null }) {
  const delivered = publishLocal({ topic, event, data, revision });

  if (!redisReady || !publisher) {
    counters.localOnly += 1;
    return { delivered, crossInstance: false };
  }

  const payload = JSON.stringify({ instanceId: INSTANCE_ID, topic, event, data, revision });
  publisher.publish(BUS_CHANNEL, payload).then(
    () => { counters.published += 1; },
    (err) => {
      counters.publishFailures += 1;
      lastError = err?.message || String(err);
    },
  );
  return { delivered, crossInstance: true };
}

/**
 * What the portal is told about its own delivery guarantee.
 *
 * `crossInstance: false` is not an error, and the portal does not hide it: it
 * means a change made on another instance reaches this operator through the
 * snapshot watcher's interval or the labelled fallback poll, not instantly.
 */
export function privStreamBusSnapshot() {
  return {
    configured: Boolean(redisUrl()),
    ready: redisReady,
    crossInstance: redisReady,
    channel: BUS_CHANNEL,
    instanceId: INSTANCE_ID,
    lastError,
    counters: { ...counters },
  };
}
