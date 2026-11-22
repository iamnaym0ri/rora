// SESSION CACHE: Redis in front of the protected session table (owner-approved, 22 Nov 2026).
//
// Two speed-ups, both optional: with no REDIS_URL, or with Redis down or erroring, the session store behaves exactly
// as it did before (every lookup reads Postgres, every response touches).
//
// R1. THROTTLED TOUCH. `rolling: true` makes express-session refresh the stored expiry before every response. A
//     marker `t:<row key>` (SET NX PX 10 min) lets one touch per session through every 10 minutes; the others answer
//     at once. A `set` (which writes the expiry too) sets the marker. The stored expiry is therefore at most 10
//     minutes behind the cookie, on a 30-day idle window. Redis unavailable: every touch writes, as before.
//
// R2. CACHED LOOKUPS. `e:<row key>` holds the SEALED row exactly as stored (the same envelope Postgres holds, still
//     encrypted and bound to the row key), never a session id and never plaintext, for min(60 s, the row's remaining
//     life). Keys are the hashed row key (`sessionRowKey`), never the raw session id.
//
// INVALIDATION. Every write to a session row is followed by `invalidate()`: the entry is deleted and the session's
// mark `n:<row key>` is set to a new value of the global sequence `seq`. Account-wide revocations (sign out
// everywhere, password change, deletion, deactivation, moderation, admin revokes) call `revokeAccount()`: the account
// generation `g:<account id>` and the revocation mark `a` take a new sequence value, and every cached read compares the
// entry's stamped generation with the account's current one, so all of the account's entries die at once.
//
// THE RACE THIS CLOSES. A lookup that read Postgres just before a revocation committed must not put the old row back
// in the cache afterwards. So a lookup snapshots `n:<row key>` and `a` BEFORE it reads Postgres, and the populate
// (one Lua script) writes only if both are unchanged. Every revoker writes Postgres first and Redis second, so a
// lookup that saw the old row took its snapshot before the revoker's Redis step: either that step already ran (the
// populate is refused) or it runs later (and deletes or out-dates the entry). Sequence values never repeat, so a mark
// that expires and comes back cannot match an old snapshot.
//
// FAILURE. Any Redis error makes this process read Postgres (and touch every time) for one entry lifetime (60 s), by
// which time every entry it might have missed an invalidation for has expired. Invalidations are still attempted.
// Nothing here ever grants a session or fails a request: a miss, an error, a timeout or an unreadable entry all fall
// through to Postgres. Revocations that cannot reach Redis (an SQL-side purge, a Redis outage at the moment of a
// revocation) are bounded by the entry TTL: a revoked session is refused within 60 s at worst.
//
// No session id, row key, account id or payload ever reaches a log line.

import Redis from "ioredis";
import { logger } from "../../shared/logger.js";

export const SESSION_CACHE_TTL_MS = 60_000;
export const SESSION_TOUCH_INTERVAL_MS = 10 * 60_000;
const MARK_TTL_MS = 60 * 60_000;              // a session's invalidation mark outlives any lookup by far
const ACCOUNT_GENERATION_TTL_MS = 2 * 86_400_000; // far longer than any entry stamped with it
const MAX_LOOKUP_WINDOW_MS = 10_000;           // a populate this long after its snapshot is skipped
const COMMAND_TIMEOUT_MS = 250;
const PREFIX = "rora:session:";

const keys = {
  seq: `${PREFIX}seq`,
  accountMark: `${PREFIX}a`,
  entry: (rowKey) => `${PREFIX}e:${rowKey}`,
  mark: (rowKey) => `${PREFIX}n:${rowKey}`,
  touch: (rowKey) => `${PREFIX}t:${rowKey}`,
  generationPrefix: `${PREFIX}g:`,
};

// KEYS: entry, mark, accountMark. ARGV: generation prefix.
// Answers { entry or nil, mark snapshot, account-mark snapshot }. An entry whose stamped generation is not the
// account's current one is deleted and answered as a miss.
const LOOKUP_LUA = `
local v = redis.call('GET', KEYS[1])
local n = redis.call('GET', KEYS[2]) or ''
local a = redis.call('GET', KEYS[3]) or ''
if v then
  local uid, g = string.match(v, '^(%d+):(%d*):')
  if uid and (redis.call('GET', ARGV[1] .. uid) or '') == g then return {v, n, a} end
  redis.call('DEL', KEYS[1])
end
return {false, n, a}`;

// KEYS: entry, mark, accountMark. ARGV: mark snapshot, account-mark snapshot, generation prefix, account id (0 when
// none), ttl ms, expiry epoch s, sealed row. Writes only if nothing was invalidated since the snapshot.
const POPULATE_LUA = `
if (redis.call('GET', KEYS[2]) or '') ~= ARGV[1] then return 0 end
if (redis.call('GET', KEYS[3]) or '') ~= ARGV[2] then return 0 end
local g = redis.call('GET', ARGV[3] .. ARGV[4]) or ''
redis.call('SET', KEYS[1], ARGV[4] .. ':' .. g .. ':' .. ARGV[6] .. ':' .. ARGV[7], 'PX', ARGV[5])
return 1`;

// KEYS: seq, then (entry, mark, touch) per row key. ARGV: mark ttl ms, touch marker ms (0: leave the marker).
const INVALIDATE_LUA = `
local s = redis.call('INCR', KEYS[1])
for i = 2, #KEYS, 3 do
  redis.call('DEL', KEYS[i])
  redis.call('SET', KEYS[i + 1], s, 'PX', ARGV[1])
  if ARGV[2] ~= '0' then redis.call('SET', KEYS[i + 2], '1', 'PX', ARGV[2]) end
end
return s`;

// KEYS: seq, accountMark, account generation. ARGV: generation ttl ms.
const REVOKE_ACCOUNT_LUA = `
local s = redis.call('INCR', KEYS[1])
redis.call('SET', KEYS[2], s)
redis.call('SET', KEYS[3], s, 'PX', ARGV[1])
return s`;

const ENTRY = /^(\d+):(\d*):(\d+):/;

function accountId(stored) {
  const value = typeof stored === "string" ? safeParse(stored) : stored;
  const id = Number(value?.user?.id);
  return Number.isInteger(id) && id > 0 ? id : 0;
}
function safeParse(text) { try { return JSON.parse(text); } catch { return null; } }

export class SessionCache {
  /**
   * @param {object} opts
   * @param {object} opts.client  an ioredis client (or a compatible one: `status`, `defineCommand`, `set`, `del`).
   * @param {number} [opts.ttlMs]  entry lifetime cap (production: 60 s).
   * @param {number} [opts.touchIntervalMs]  one touch write per this interval (production: 10 min).
   */
  constructor({ client, ttlMs = SESSION_CACHE_TTL_MS, touchIntervalMs = SESSION_TOUCH_INTERVAL_MS, log = null, now = Date.now } = {}) {
    if (!client) throw new Error("session cache needs a Redis client");
    this.client = client;
    this.ttlMs = Math.max(1, Number(ttlMs) || SESSION_CACHE_TTL_MS);
    this.touchIntervalMs = Math.max(1, Number(touchIntervalMs) || SESSION_TOUCH_INTERVAL_MS);
    this.now = now;
    this.log = typeof log === "function" ? log : defaultLog;
    this.unhealthyUntil = 0;
    this.lastLogAt = new Map();
    client.defineCommand("roraSessionLookup", { numberOfKeys: 3, lua: LOOKUP_LUA });
    client.defineCommand("roraSessionPopulate", { numberOfKeys: 3, lua: POPULATE_LUA });
    client.defineCommand("roraSessionInvalidate", { lua: INVALIDATE_LUA });
    client.defineCommand("roraSessionRevokeAccount", { numberOfKeys: 3, lua: REVOKE_ACCOUNT_LUA });
  }

  /** Whether lookups and the touch throttle may use Redis right now. Invalidations are attempted regardless. */
  usable() {
    return this.client.status === "ready" && this.now() >= this.unhealthyUntil;
  }

  #failed(op, err) {
    this.unhealthyUntil = this.now() + this.ttlMs;
    const at = this.now();
    if ((this.lastLogAt.get(op) || 0) + 60_000 <= at) {
      this.lastLogAt.set(op, at);
      this.log("warn", `session_cache_${op}_failed`, err);
    }
  }

  /**
   * A cached row for this row key, or a snapshot to populate with after reading Postgres.
   * Answers `{ hit: true, stored, expireEpoch }`, `{ hit: false, snapshot }`, or null (cache not usable: read
   * Postgres and do not populate).
   */
  async lookup(rowKey) {
    if (!this.usable()) return null;
    try {
      const [value, mark, accountMark] = await this.client.roraSessionLookup(keys.entry(rowKey), keys.mark(rowKey), keys.accountMark, keys.generationPrefix);
      const snapshot = { mark: mark ?? "", accountMark: accountMark ?? "", at: this.now() };
      if (typeof value !== "string") return { hit: false, snapshot };
      const head = ENTRY.exec(value);
      const expireEpoch = head ? Number(head[3]) : 0;
      if (!head || expireEpoch <= Math.floor(this.now() / 1000)) return { hit: false, snapshot };
      return { hit: true, stored: value.slice(head[0].length), expireEpoch };
    } catch (err) {
      this.#failed("lookup", err);
      return null;
    }
  }

  /** Cache the row just read from Postgres, unless anything invalidated this session or an account since `snapshot`. */
  async populate(rowKey, snapshot, { stored, expireEpoch }) {
    if (!snapshot || !this.usable()) return false;
    if (this.now() - snapshot.at > MAX_LOOKUP_WINDOW_MS) return false;
    const remainingMs = Number(expireEpoch) * 1000 - this.now();
    const ttl = Math.floor(Math.min(this.ttlMs, remainingMs));
    if (!(ttl > 0)) return false;
    const text = typeof stored === "string" ? stored : JSON.stringify(stored);
    try {
      const written = await this.client.roraSessionPopulate(
        keys.entry(rowKey), keys.mark(rowKey), keys.accountMark,
        snapshot.mark, snapshot.accountMark, keys.generationPrefix, String(accountId(stored)), String(ttl), String(Math.floor(Number(expireEpoch))), text,
      );
      return Number(written) === 1;
    } catch (err) {
      this.#failed("populate", err);
      return false;
    }
  }

  /**
   * After a write to these rows (set, touch, destroy, sign-out, a revoke of one session): drop their entries and move
   * their marks. `touched` also sets the touch marker (the write refreshed the stored expiry). `optional` (a touch's
   * write, which changes only the stored expiry) is skipped while the cache is not usable, so a hung Redis does not
   * cost every response a timeout; every other invalidation is attempted even then. Never throws.
   */
  async invalidate(rowKeys, { touched = false, optional = false } = {}) {
    const list = [...new Set((Array.isArray(rowKeys) ? rowKeys : [rowKeys]).filter(Boolean).map(String))];
    if (optional && !this.usable()) return false;
    if (!list.length || this.client.status !== "ready") {
      if (list.length) this.#failed("invalidate", new Error("redis_not_ready"));
      return false;
    }
    const args = [keys.seq];
    for (const rowKey of list) args.push(keys.entry(rowKey), keys.mark(rowKey), keys.touch(rowKey));
    try {
      await this.client.roraSessionInvalidate(args.length, ...args, String(MARK_TTL_MS), touched ? String(this.touchIntervalMs) : "0");
      return true;
    } catch (err) {
      this.#failed("invalidate", err);
      return false;
    }
  }

  /** Account-wide revocation: every cached entry of this account stops being served. Never throws. */
  async revokeAccount(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return false;
    if (this.client.status !== "ready") {
      this.#failed("revoke", new Error("redis_not_ready"));
      return false;
    }
    try {
      await this.client.roraSessionRevokeAccount(keys.seq, keys.accountMark, `${keys.generationPrefix}${id}`, String(ACCOUNT_GENERATION_TTL_MS));
      return true;
    } catch (err) {
      this.#failed("revoke", err);
      return false;
    }
  }

  /** R1: whether this touch should write Postgres. True at most once per interval per session; true whenever Redis is not usable. */
  async touchDue(rowKey) {
    if (!this.usable()) return true;
    try {
      return (await this.client.set(keys.touch(rowKey), "1", "PX", this.touchIntervalMs, "NX")) === "OK";
    } catch (err) {
      this.#failed("touch", err);
      return true;
    }
  }

  /** A touch write failed: let the next request try again. Never throws. */
  async releaseTouch(rowKey) {
    if (!this.usable()) return; // touchDue set no marker (or it expires on its own)
    try { await this.client.del(keys.touch(rowKey)); } catch { /* the marker expires on its own */ }
  }
}

function defaultLog(level, code, err) {
  logger[level === "warn" ? "warn" : "error"]({ context: "sessionCache", code, err: { name: err?.name, code: err?.code } }, "Session cache event");
}

// ── the process-wide cache (REDIS_URL) ───────────────────────────────────────

let shared = null;
let sharedClient = null;

/** The process-wide cache, or null when REDIS_URL is not set. Connects lazily, in the background. */
export function getSessionCache(env = process.env) {
  if (shared) return shared;
  const url = String(env.REDIS_URL || "").trim();
  if (!url) return null;
  const client = new Redis(url, {
    lazyConnect: true,
    // A command while disconnected fails at once (Postgres answers instead) rather than waiting in a queue.
    enableOfflineQueue: false,
    commandTimeout: COMMAND_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    connectTimeout: 3_000,
    retryStrategy: (times) => Math.min(250 * times, 5_000),
    connectionName: "rora_session_cache",
  });
  client.on("error", () => { /* each failed command is handled where it is made */ });
  client.connect().catch(() => { /* retried by ioredis; until then every lookup reads Postgres */ });
  sharedClient = client;
  shared = new SessionCache({ client });
  return shared;
}

/**
 * Account-wide revocation for callers outside the store (SQL revocations run through the API: revoke_user_sessions,
 * the deletion purge). Inside the API process it uses the store's client; anywhere else (a script, a worker) it opens
 * a one-off connection and closes it, so that process can still exit. Never throws.
 */
export async function revokeAccountSessionCache(userId, env = process.env) {
  try {
    if (shared) return await shared.revokeAccount(userId);
    const url = String(env.REDIS_URL || "").trim();
    if (!url) return false;
    const client = new Redis(url, {
      lazyConnect: true, enableOfflineQueue: false, commandTimeout: 1_000, maxRetriesPerRequest: 1, connectTimeout: 3_000,
      retryStrategy: () => null, connectionName: "rora_session_cache_revoke",
    });
    client.on("error", () => {});
    try {
      await client.connect();
      return await new SessionCache({ client }).revokeAccount(userId);
    } finally {
      client.disconnect();
    }
  } catch {
    return false;
  }
}

/** Close the process-wide client (tests and scripts that must exit). Safe to call more than once. */
export async function closeSessionCache() {
  const client = sharedClient;
  shared = null;
  sharedClient = null;
  if (!client) return;
  try { await client.quit(); } catch { try { client.disconnect(); } catch { /* gone */ } }
}
