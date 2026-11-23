// PRESENCE IN REDIS (REFINEMENT list 04): Main's presence heartbeat (`POST /rora/main/presence/heartbeat`, once a
// minute from every signed-in app) wrote `user_presence` in Postgres on every beat. Now the latest beat of each account
// is held in Redis (`b:<account id>` = epoch ms, kept for a day; past that lastActiveAt falls back to the last Postgres
// write, at most 10 minutes earlier, long after the status became "offline"), and Postgres is written at most once per
// 10 minutes per account (marker `w:<account id>`, SET NX PX).
//
// CORRECTNESS. Reads (presenceContract getPresence / getPresenceBatch) take the newer of the Postgres row's heartbeat
// and the Redis beat, so the derived status (active < 5 min, idle < 30 min, inactive < 1 h, offline) and lastActiveAt
// are what they would be had every beat written Postgres. Only existing rows are overlaid: an account without a row
// (never beat, or purged) stays "offline". The first beat of an account, and the first after the marker expires,
// writes Postgres as before. An explicit status (presenceContract setStatus / goOffline) drops the marker, so the
// next beat writes Postgres exactly as it did before (it sets the status back to "active").
//
// FAILURE. No REDIS_URL, Redis not ready, or any Redis error: every beat writes Postgres and reads use Postgres only,
// as before. After an error this process stays on Postgres for one write interval. The most a Redis failure can do
// is show an active account as idle until its next beat (at most a minute), which then writes Postgres.
//
// No account data beyond the numeric id and a timestamp is held, and nothing here reaches a log line but a code.

import Redis from "ioredis";
import { logger } from "../../shared/logger.js";

export const PRESENCE_WRITE_INTERVAL_MS = 10 * 60_000;
export const PRESENCE_BEAT_TTL_MS = 24 * 60 * 60_000;
const COMMAND_TIMEOUT_MS = 250;
const PREFIX = "rora:presence:";
const keys = {
  beat: (id) => `${PREFIX}b:${id}`,
  write: (id) => `${PREFIX}w:${id}`,
};

const accountId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export class PresenceCache {
  /**
   * @param {object} opts
   * @param {object} opts.client  an ioredis client (or a compatible one: `status`, `set`, `mget`, `del`).
   * @param {number} [opts.writeIntervalMs]  one Postgres write per account per this interval (production: 10 min).
   * @param {number} [opts.beatTtlMs]  how long a beat is held (production: 24 h).
   */
  constructor({ client, writeIntervalMs = PRESENCE_WRITE_INTERVAL_MS, beatTtlMs = PRESENCE_BEAT_TTL_MS, now = Date.now, log = null } = {}) {
    if (!client) throw new Error("presence cache needs a Redis client");
    this.client = client;
    this.writeIntervalMs = Math.max(1, Number(writeIntervalMs) || PRESENCE_WRITE_INTERVAL_MS);
    this.beatTtlMs = Math.max(1, Number(beatTtlMs) || PRESENCE_BEAT_TTL_MS);
    this.now = now;
    this.log = typeof log === "function" ? log : defaultLog;
    this.unhealthyUntil = 0;
    this.lastLogAt = 0;
  }

  usable() {
    return this.client.status === "ready" && this.now() >= this.unhealthyUntil;
  }

  #failed(op, err) {
    this.unhealthyUntil = this.now() + this.writeIntervalMs;
    const at = this.now();
    if (this.lastLogAt + 60_000 <= at) {
      this.lastLogAt = at;
      this.log(`presence_cache_${op}_failed`, err);
    }
  }

  /**
   * Hold this beat. Answers whether Postgres must be written now: true for the first beat in an interval, and
   * whenever Redis is not usable. Never throws.
   */
  async beat(userId, atMs = this.now()) {
    const id = accountId(userId);
    if (!id || !this.usable()) return true;
    try {
      await this.client.set(keys.beat(id), String(Math.trunc(atMs)), "PX", this.beatTtlMs);
      return (await this.client.set(keys.write(id), "1", "PX", this.writeIntervalMs, "NX")) === "OK";
    } catch (err) {
      this.#failed("beat", err);
      return true;
    }
  }

  /** The next beat of this account writes Postgres (a failed write, or an explicit status). Never throws. */
  async releaseWrite(userId) {
    const id = accountId(userId);
    if (!id || this.client.status !== "ready") return;
    try { await this.client.del(keys.write(id)); } catch { /* the marker expires on its own */ }
  }

  /** The held beats (epoch ms) of these accounts, or null when Redis is not usable. Never throws. */
  async lastBeats(userIds) {
    const ids = [...new Set((userIds || []).map(accountId).filter(Boolean))];
    if (!ids.length || !this.usable()) return null;
    try {
      const values = await this.client.mget(...ids.map(keys.beat));
      const out = new Map();
      ids.forEach((id, i) => { const ms = Number(values?.[i]); if (Number.isFinite(ms) && ms > 0) out.set(id, ms); });
      return out;
    } catch (err) {
      this.#failed("read", err);
      return null;
    }
  }
}

/**
 * Presence rows with each account's held beat applied where it is newer than the row's heartbeat (the row's
 * last_heartbeat_at and last_active_at, as a Postgres write of that beat would have set them). Rows are not mutated.
 */
export function withHeldBeats(rows, beats) {
  if (!beats?.size) return rows;
  return rows.map((row) => {
    const ms = beats.get(Number(row?.user_id));
    if (!ms) return row;
    const stored = row.last_heartbeat_at ? Date.parse(row.last_heartbeat_at) : 0;
    if (Number.isFinite(stored) && stored >= ms) return row;
    const at = new Date(ms).toISOString();
    return { ...row, last_heartbeat_at: at, last_active_at: at };
  });
}

function defaultLog(code, err) {
  logger.warn({ context: "presenceCache", code, err: { name: err?.name, code: err?.code } }, "Presence cache event");
}

// ── the process-wide cache (REDIS_URL) ───────────────────────────────────────

let shared = null;
let sharedClient = null;

/** The process-wide presence cache, or null when REDIS_URL is not set. Connects lazily, in the background. */
export function getPresenceCache(env = process.env) {
  if (shared) return shared;
  const url = String(env.REDIS_URL || "").trim();
  if (!url) return null;
  const client = new Redis(url, {
    lazyConnect: true,
    // A command while disconnected fails at once (Postgres is written instead) rather than waiting in a queue.
    enableOfflineQueue: false,
    commandTimeout: COMMAND_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    connectTimeout: 3_000,
    retryStrategy: (times) => Math.min(250 * times, 5_000),
    connectionName: "rora_presence_cache",
  });
  client.on("error", () => { /* each failed command is handled where it is made */ });
  client.connect().catch(() => { /* retried by ioredis; until then every beat writes Postgres */ });
  sharedClient = client;
  shared = new PresenceCache({ client });
  return shared;
}

/** Close the process-wide client (tests and scripts that must exit). Safe to call more than once. */
export async function closePresenceCache() {
  const client = sharedClient;
  shared = null;
  sharedClient = null;
  if (!client) return;
  try { await client.quit(); } catch { try { client.disconnect(); } catch { /* gone */ } }
}
