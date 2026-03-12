/**
 * Distributed Rate Limiting
 *
 * Uses Redis (INCR + EXPIRE) when REDIS_URL is set.
 * Falls back to in-memory Map in non-production environments.
 * In production without Redis, denies all requests with a warning.
 *
 * @param {{ key: string, windowSec: number, limit: number }} opts
 * @returns {Promise<{ allowed: boolean, remaining: number, resetAt: number }>}
 */

let redisClient = null;
let redisReady = false;
let redisInitPromise = null;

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
      await client.connect();
      redisClient = client;
      redisReady = true;
      console.info("[rateLimit] Redis connected");
      client.on("error", (err) => {
        console.error("[rateLimit] Redis error:", err.message);
        redisReady = false;
      });
      client.on("ready", () => { redisReady = true; });
      return client;
    } catch (err) {
      console.error("[rateLimit] Redis init failed:", err.message);
      redisReady = false;
      return null;
    }
  })();
  return redisInitPromise;
}

// ─── In-Memory Fallback (dev/test only) ──────────────────────────────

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

// ─── Main Export ─────────────────────────────────────────────────────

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
        console.error("[rateLimit] Redis command failed:", err.message);
        // Fall through to deny in prod, memory in dev
      }
    }
  }

  // In-memory fallback (non-production only)
  if (process.env.NODE_ENV !== "production") {
    return memoryRateLimit(key, windowSec, limit);
  }

  // Production without Redis: deny with warning
  console.warn("[rateLimit] DENIED — no Redis in production. Key:", key);
  return { allowed: false, remaining: 0, resetAt: Date.now() + windowSec * 1000 };
}
