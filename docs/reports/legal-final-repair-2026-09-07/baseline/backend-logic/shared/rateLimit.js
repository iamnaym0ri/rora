/**
 * Distributed Rate Limiting
 *
 * Uses Redis (INCR + EXPIRE) when REDIS_URL is set.
 * Falls back to in-memory Map when Redis is not configured.
 * When Redis is configured but unreachable, falls back to in-memory
 * store (not fail-open) to prevent total bypass while Redis is down.
 *
 * @param {{ key: string, windowSec: number, limit: number }} opts
 * @returns {Promise<{ allowed: boolean, remaining: number, resetAt: number }>}
 */

import { logger } from "./logger.js";

let redisClient = null;
let redisReady = false;
let redisInitPromise = null;

// ─── Startup readiness check ────────────────────────────────────────
if (!process.env.REDIS_URL) {
  logger.warn(
    { context: 'rateLimit' },
    'REDIS_URL not set — rate limiting using in-memory store. ' +
    'This is not suitable for multi-instance deployments. ' +
    'Set REDIS_URL before scaling horizontally.'
  );
}

async function getRedis() {
  if (redisInitPromise) return redisInitPromise;
  redisInitPromise = (async () => {
    try {
      const { default: Redis } = await import("ioredis");
      const client = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        connectTimeout: 3000,
        lazyConnect: true,
      });
      // An error listener BEFORE connect(). ioredis emits `error` on every
      // reconnect attempt, and an EventEmitter with no `error` listener throws
      // — which is why a failed init used to print "Unhandled error event" on a
      // loop rather than falling back quietly.
      client.on("error", (err) => {
        logger.error({ context: 'rateLimit', err: err.message }, 'Redis connection error');
        redisReady = false;
      });
      try {
        await client.connect();
      } catch (err) {
        // Without this the client is ORPHANED: connect() rejects, the reference
        // is dropped, and ioredis keeps retrying forever on a connection nobody
        // holds. It keeps the event loop alive, so the process never exits, and
        // it is unreachable so nothing can stop it. That is what made two live
        // proofs "hang" with all assertions already passing.
        client.disconnect();
        throw err;
      }
      redisClient = client;
      redisReady = true;
      logger.info({ context: 'rateLimit' }, 'Rate limiting using Redis store');
      client.on("ready", () => { redisReady = true; });
      return client;
    } catch (err) {
      logger.error({ context: 'rateLimit', err: err.message }, 'Redis init failed — falling back to in-memory store');
      redisReady = false;
      return null;
    }
  })();
  return redisInitPromise;
}

/**
 * Release the Redis connection this module opened.
 *
 * The client is created lazily and lives for the life of the process, which is
 * right for a server and wrong for anything that is supposed to finish. ioredis
 * keeps the event loop alive — a connected client to hold the socket, and a
 * disconnected one to run its reconnect timer — so a test or a script that
 * imports anything reaching this module never exits on its own. Two live proofs
 * were being killed by their runner with every assertion already green, which
 * looked like a hang and was really a missing teardown.
 *
 * Safe to call more than once, and safe to call when Redis was never used.
 * `quit()` waits for a graceful QUIT; if the connection is already broken that
 * would hang too, so a failure falls through to `disconnect()`, which is
 * immediate and unconditional.
 */
export async function closeRateLimitRedis() {
  const client = redisClient;
  redisClient = null;
  redisReady = false;
  redisInitPromise = null;
  if (!client) return false;
  try {
    await client.quit();
  } catch {
    try { client.disconnect(); } catch { /* already gone */ }
  }
  return true;
}

// ─── In-Memory Fallback ─────────────────────────────────────────────

const memStore = new Map();

// Periodic cleanup every 2 min
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memStore) {
    if (now > entry.resetAt) memStore.delete(key);
  }
}, 120_000).unref();

function memoryRateLimit(key, windowSec, limit) {
  const now = Date.now();
  const resetAt = now + windowSec * 1000;
  let entry = memStore.get(key);

  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt };
    memStore.set(key, entry);
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  entry.count++;
  if (entry.count > limit) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }
  return { allowed: true, remaining: limit - entry.count, resetAt: entry.resetAt };
}

// ─── Throttled Redis-fallback warning (once per minute) ─────────────

let lastFallbackWarnAt = 0;

function logRedisFallbackThrottled(key, reason, errMsg) {
  const now = Date.now();
  if (now - lastFallbackWarnAt > 60_000) {
    lastFallbackWarnAt = now;
    logger.warn(
      { context: 'rateLimit', key, reason, err: errMsg },
      'Redis unavailable — falling back to in-memory rate limiting'
    );
  }
}

// ─── Main Export ─────────────────────────────────────────────────────

export async function getRateLimitHealth() {
  const configured = Boolean(process.env.REDIS_URL);
  if (!configured) {
    return { backend: "memory", configured: false, ready: false, latencyMs: null };
  }
  if (!redisReady && !redisInitPromise) {
    await getRedis();
  } else if (redisInitPromise) {
    await redisInitPromise;
  }
  if (!redisReady || !redisClient) {
    return { backend: "memory_fallback", configured: true, ready: false, latencyMs: null };
  }
  const started = Date.now();
  try {
    await redisClient.ping();
    return { backend: "redis", configured: true, ready: true, latencyMs: Date.now() - started };
  } catch (err) {
    return { backend: "memory_fallback", configured: true, ready: false, latencyMs: null, error: err?.message || "ping failed" };
  }
}

export async function rateLimitKeyed({ key, windowSec, limit }) {
  const redisUrl = process.env.REDIS_URL;

  // Redis path
  if (redisUrl) {
    if (!redisReady && !redisInitPromise) await getRedis();
    if (redisReady && redisClient) {
      try {
        const redisKey = `rl:${key}`;
        const count = await redisClient.incr(redisKey);
        if (count === 1) {
          await redisClient.expire(redisKey, windowSec);
        }
        const ttl = await redisClient.ttl(redisKey);
        const resetAt = Date.now() + Math.max(ttl, 0) * 1000;
        const allowed = count <= limit;
        return { allowed, remaining: Math.max(0, limit - count), resetAt };
      } catch (err) {
        // Redis configured but command failed — fall back to in-memory store
        logRedisFallbackThrottled(key, 'command_failed', err.message);
        return memoryRateLimit(key, windowSec, limit);
      }
    }

    // Redis configured but not connected yet — fall back to in-memory store
    logRedisFallbackThrottled(key, 'not_ready');
    return memoryRateLimit(key, windowSec, limit);
  }

  // No Redis configured — use in-memory store (startup warning already logged)
  return memoryRateLimit(key, windowSec, limit);
}

/**
 * Reset a rate-limit counter. Used on successful auth so legitimate logins
 * don't consume the failure budget. Safe no-op if the key doesn't exist.
 *
 * @param {{ key: string }} opts
 * @returns {Promise<void>}
 */
export async function resetRateLimitKey({ key }) {
  const redisUrl = process.env.REDIS_URL;

  if (redisUrl) {
    if (!redisReady && !redisInitPromise) await getRedis();
    if (redisReady && redisClient) {
      try {
        await redisClient.del(`rl:${key}`);
        return;
      } catch (err) {
        // Fall through to memory cleanup so we don't leave divergent state.
        logRedisFallbackThrottled(key, 'reset_failed', err.message);
      }
    }
  }

  memStore.delete(key);
}
