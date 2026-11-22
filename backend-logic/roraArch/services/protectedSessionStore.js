// PROTECTED SESSION STORE — express-session's store, with the payload sealed.
//
// The table stays `public.session (sid, sess json, expire)` because eight SQL
// readers — the account purge, the retention pruner, the Growth summary, the
// paused audience release — read `sess->'user'->>'id'` and `sess->>'lastActivity'`
// at fixed paths. Those two values are the ONLY things left in the clear:
//
//   sess = { "v": 1, "user": { "id": 42 }, "lastActivity": 1789300000000,
//            "enc": "v1.session.<kid>.<…>" }
//
// Everything else — the cookie descriptor, the profile projection, the device
// descriptor, OAuth state, two-factor state, validation caches — lives inside
// `enc`, encrypted for purpose `session` and bound to the row's key, so a
// payload copied under another session id fails authentication.
//
// The row key is no longer the session id. `sid` holds SHA-256(session id) for
// every row this store writes; the id itself lives only in the signed browser
// cookie and in memory during a request. A reader of the table learns which
// account has a live session and when it was last used — operational personal
// data, not a credential — and cannot reconstruct a cookie from it.
//
// LEGACY ROWS. Rows written before this store carry the raw id and a plain
// JSON payload. They stay readable (their expiry bounds the transition at 30
// days), and the first successful read rewrites them under the hashed key
// with a sealed payload and deletes the raw row. `legacyReads: false` ends
// the fallback once the retirement condition in the report is met.
//
// WHAT NEVER HAPPENS HERE: a payload that fails authentication is not served
// and is not "repaired"; the row is dropped and the request continues as a
// signed-out request. Neither `touch` nor `set` for a session that was READ
// from this store ever inserts, so a stale request cannot resurrect a session
// that was revoked between its read and its write — and `set` is the write
// every signed-in request makes, because sessionTimeout stamps lastActivity
// on each one. No key material and no session id ever reaches a log line.
//
// REDIS (owner-approved, 22 Nov 2026; see ./sessionCache.js). With REDIS_URL set, lookups are served from a Redis
// copy of the SEALED row for at most 60 s, and the stored expiry is refreshed at most once per 10 minutes. Every
// write and every revocation below invalidates that copy after Postgres has committed. Redis down or erroring:
// everything reads and writes Postgres, exactly as without it.

import session from "express-session";
import pg from "pg";
import {
  ProtectedDataError, decryptField, encryptField, lookupHash, protectedDataReady, FAMILIES,
} from "../../shared/protectedData.js";
import { getSessionCache } from "./sessionCache.js";

const PURPOSE = "session";
const LOOKUP_LABEL = "session";
const ENVELOPE_VERSION = 1;
const DEFAULT_PRUNE_SECONDS = 15 * 60;
const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Marks a session express-session built from a stored row. Its write must
// find that row still there; only a session minted in this request inserts.
const READ_FROM_STORE = Symbol("rora.session.readFromStore");

let registered = null;

export function sessionRowKey(sid) {
  return lookupHash(String(sid), LOOKUP_LABEL);
}

/**
 * Expiry as EPOCH SECONDS. `session.expire` is `timestamp` without time zone,
 * and connect-pg-simple always wrote it through `to_timestamp(epoch)` so the
 * server's zone — not the Node process's — decides the wall-clock text. A JS
 * Date handed to pg would be serialised in the process zone and, on a UTC-7
 * workstation, be born seven hours in the past. Every read and write here
 * goes through `to_timestamp()` for the same reason.
 */
function expiryEpoch(sess, ttlMs) {
  const expires = sess?.cookie?.expires;
  if (expires) {
    const date = expires instanceof Date ? expires : new Date(expires);
    if (!Number.isNaN(date.getTime())) return Math.floor(date.getTime() / 1000);
  }
  const maxAge = Number(sess?.cookie?.maxAge);
  return Math.floor((Date.now() + (Number.isFinite(maxAge) && maxAge > 0 ? maxAge : ttlMs)) / 1000);
}
const nowEpoch = () => Math.floor(Date.now() / 1000);

/** The stored shape for a session object under a row key. Pure; used by tests and tooling. */
export function encodeSessionRow(sess, rowKey, env = process.env) {
  const userId = Number(sess?.user?.id);
  const lastActivity = Number(sess?.lastActivity);
  const envelope = {
    v: ENVELOPE_VERSION,
    enc: encryptField({ purpose: PURPOSE, context: `session:${rowKey}`, plaintext: JSON.stringify(sess ?? {}), env }),
  };
  if (Number.isFinite(userId) && userId > 0) envelope.user = { id: userId };
  if (Number.isFinite(lastActivity) && lastActivity > 0) envelope.lastActivity = lastActivity;
  return envelope;
}

/** Inverse of `encodeSessionRow`. Legacy plain rows pass through when allowed. */
export function decodeSessionRow(stored, rowKey, { env = process.env, legacyReads = true } = {}) {
  const value = typeof stored === "string" ? JSON.parse(stored) : stored;
  if (value && typeof value === "object" && typeof value.enc === "string") {
    const plain = decryptField({ purpose: PURPOSE, context: `session:${rowKey}`, ciphertext: value.enc, env });
    return { sess: JSON.parse(plain), legacy: false };
  }
  if (!legacyReads) throw new ProtectedDataError("protected_session_legacy_refused", "Plain session rows are no longer read.");
  if (value && typeof value === "object" && value.cookie) return { sess: value, legacy: true };
  throw new ProtectedDataError("protected_data_unknown_format", "Session row is neither sealed nor a legacy session.");
}

// REFINEMENT List 03 part 2 (the session-store stalls behind the feed's "unavailable" tiles).
export const SESSION_POOL_MIN = 2;
const POOL_TIMEOUT = /timeout exceeded when trying to connect|connection terminated due to connection timeout|query read timeout/i;
/** A connect or query timeout from node-postgres (the pooler stalled), as opposed to a refusal or a bad statement. */
export function isPoolTimeout(err) {
  return Boolean(err) && (POOL_TIMEOUT.test(String(err.message || "")) || err.code === "ETIMEDOUT");
}

export class ProtectedSessionStore extends session.Store {
  constructor({
    connectionString,
    pool = null,
    tableName = "session",
    connectionTimeoutMillis = 2_000,
    queryTimeoutMillis = 3_000,
    pruneIntervalSeconds = DEFAULT_PRUNE_SECONDS,
    ttlMs = DEFAULT_TTL_MS,
    legacyReads = true,
    env = process.env,
    log = null,
    // A SessionCache, null for none; by default the process-wide one when REDIS_URL is set.
    cache = undefined,
  } = {}) {
    super();
    if (!protectedDataReady([FAMILIES.DATA], env)) {
      throw new ProtectedDataError("protected_data_key_missing", "RORA_DATA_KEY_ACTIVE is not set; sessions cannot be stored sealed.");
    }
    if (!/^[a-z_][a-z0-9_]*$/.test(tableName)) throw new Error("invalid session table name");
    this.table = tableName;
    this.env = env;
    this.ttlMs = ttlMs;
    this.legacyReads = Boolean(legacyReads);
    this.log = typeof log === "function" ? log : () => {};
    this.cache = cache === undefined ? getSessionCache(env) : cache;
    // REFINEMENT List 03 part 2: keep SESSION_POOL_MIN connections open (idle ones below it are never closed, and
    // they are opened at start), so a burst after a quiet minute does not pay for new connections through the
    // pooler, which is where the 2-3 s stalls were (the session queries themselves never ran over 14 ms).
    this.pool = pool || new pg.Pool({
      connectionString,
      connectionTimeoutMillis,
      query_timeout: queryTimeoutMillis,
      max: 6,
      min: SESSION_POOL_MIN,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      application_name: "rora_protected_session_store",
    });
    this.pool.on("error", (err) => this.log("warn", "session_pool_error", err));
    if (!pool) this.#warm();
    this.pruneTimer = null;
    if (pruneIntervalSeconds > 0) {
      this.pruneTimer = setInterval(() => { this.prune().catch((err) => this.log("warn", "session_prune_failed", err)); }, pruneIntervalSeconds * 1000);
      this.pruneTimer.unref?.();
    }
  }

  // ── express-session contract ────────────────────────────────────────────

  get(sid, callback) {
    this.#read(sid).then((sess) => callback(null, sess), (err) => callback(err));
  }

  set(sid, sess, callback) {
    const key = sessionRowKey(sid);
    // The write also refreshed the stored expiry, so the touch marker is set with the invalidation. A failed write
    // still invalidates (a timed-out UPDATE may have committed).
    this.#write(sid, sess, { mustExist: Boolean(sess?.[READ_FROM_STORE]) })
      .then(() => this.#invalidate([key], { touched: true }).then(() => callback?.(null)),
        (err) => this.#invalidate([key]).then(() => callback?.(err)));
  }

  // express-session builds every session it READ through here (a request's
  // session, a reload); a new or regenerated session never passes through it.
  // The mark is a symbol, so it is never serialized into the row.
  createSession(req, sess) {
    const created = super.createSession(req, sess);
    Object.defineProperty(created, READ_FROM_STORE, { value: true });
    return created;
  }

  // Logout's fallback, a regenerate (sign-in, sign-out, account switch) and an idle expiry all end here.
  destroy(sid, callback) {
    const key = sessionRowKey(sid);
    this.pool.query(`DELETE FROM ${this.table} WHERE sid = $1 OR sid = $2`, [key, String(sid)])
      .then(() => this.#invalidate([key]).then(() => callback?.(null)),
        (err) => this.#invalidate([key]).then(() => callback?.(err)));
  }

  touch(sid, sess, callback) {
    // UPDATE only. Inserting here would let a request that read a session
    // just before it was revoked write it back into existence.
    const key = sessionRowKey(sid);
    // R1: one write per session per 10 minutes (the Redis marker); the rest answer at once. Without a usable Redis,
    // touchDue is always true: every touch writes, as before.
    const due = this.cache ? this.cache.touchDue(key) : Promise.resolve(true);
    due.then((write) => {
      if (!write) return callback?.(null);
      // The entry is dropped after the write (only the expiry changed, so this one is skipped while Redis is unusable).
      return this.#queryRetryingTimeout(`UPDATE ${this.table} SET expire = to_timestamp($2) WHERE sid = $1`, [key, expiryEpoch(sess, this.ttlMs)])
        .then(() => this.#invalidate([key], { optional: true }).then(() => callback?.(null)),
          (err) => (this.cache ? this.cache.releaseTouch(key) : Promise.resolve())
            .then(() => this.#invalidate([key], { optional: true })).then(() => callback?.(err)));
    });
  }

  // ── owner-facing operations (settings, security, deletion) ──────────────

  /** Live sessions for an account, decoded. Rows are `{ sid, sess, expire, legacy }`; `sid` is the stored row key. */
  async listForUser(userId) {
    const id = String(Number(userId));
    const { rows } = await this.pool.query(
      `SELECT sid, sess, expire FROM ${this.table} WHERE (sess->'user'->>'id') = $1 AND expire > to_timestamp($2) ORDER BY sid`,
      [id, nowEpoch()],
    );
    const out = [];
    for (const row of rows) {
      try {
        const decoded = decodeSessionRow(row.sess, row.sid, { env: this.env, legacyReads: this.legacyReads });
        if (String(decoded.sess?.user?.id) !== id) continue;
        out.push({ sid: row.sid, sess: decoded.sess, expire: row.expire, legacy: decoded.legacy });
      } catch (err) {
        this.log("warn", "session_row_unreadable", err);
      }
    }
    return out.sort((l, r) => Number(r.sess?.lastActivity || 0) - Number(l.sess?.lastActivity || 0));
  }

  /**
   * Whether a live session is stored under this row key. Push installations
   * name the session that last registered them by exactly this key
   * (`session_ref`), so a registration can ask whether that session still
   * holds the device without ever seeing its id.
   */
  async hasLiveKey(rowKey) {
    const key = String(rowKey || "");
    if (!key) return false;
    const { rows } = await this.pool.query(
      `SELECT 1 FROM ${this.table} WHERE sid = $1 AND expire > to_timestamp($2) LIMIT 1`,
      [key, nowEpoch()],
    );
    return rows.length > 0;
  }

  /** Delete one of the account's sessions by its stored key or raw id. */
  async deleteForUser(userId, sidOrKey, { revoke = null } = {}) {
    const target = String(sidOrKey || "").trim();
    if (!target) return false;
    try {
      const rowCount = await this.#deleteAndRevoke(
        `DELETE FROM ${this.table} WHERE (sid = $1 OR sid = $2) AND (sess->'user'->>'id') = $3`,
        [target, sessionRowKey(target), String(Number(userId))],
        revoke,
        // Ending a session that is already gone revokes nothing (it answers 404).
        { requireDeleted: true },
      );
      return rowCount > 0;
    } finally {
      // The target is the stored key (from the list) or a raw id: both forms are invalidated.
      await this.#invalidate([target, sessionRowKey(target)]);
    }
  }

  /** Delete every session of the account except the raw ids (or keys) named. */
  async deleteOthersForUser(userId, keep = [], { revoke = null } = {}) {
    const keepValues = new Set();
    for (const value of (Array.isArray(keep) ? keep : [keep]).filter(Boolean).map(String)) {
      keepValues.add(value);
      keepValues.add(sessionRowKey(value));
    }
    try {
      return await this.#deleteAndRevoke(
        `DELETE FROM ${this.table} WHERE (sess->'user'->>'id') = $1 AND NOT (sid = ANY($2::text[]))`,
        [String(Number(userId)), [...keepValues]],
        revoke,
      );
    } finally {
      // Account-wide: every cached entry of the account stops being served; the kept session simply re-reads Postgres.
      await this.revokeAccountCache(userId);
    }
  }

  /** Account-wide revocation of the cached lookups only (the rows were deleted elsewhere, e.g. in SQL). Never throws. */
  async revokeAccountCache(userId) {
    if (this.cache) await this.cache.revokeAccount(userId);
  }

  /**
   * An explicit sign-out of one session (`/logout`): its row is deleted and
   * `revoke` runs in the same transaction. Unlike `destroy` -- which
   * express-session also calls for a sign-in's regenerate and an idle expiry,
   * neither of which may revoke anything (contract r5) -- this is only ever
   * called for a sign-out. Answers how many rows were deleted.
   */
  async signOut(sid, { revoke = null } = {}) {
    const key = sessionRowKey(sid);
    try {
      return await this.#deleteAndRevoke(`DELETE FROM ${this.table} WHERE sid = $1 OR sid = $2`, [key, String(sid)], revoke);
    } finally {
      await this.#invalidate([key]);
    }
  }

  /**
   * Delete session rows and, when given, run `revoke(client)` -- the
   * revocation an explicit sign-out owes the devices those sessions
   * registered (push bindings) -- in the SAME transaction, so the sign-out
   * and the revocation commit together and a failure between them cannot
   * leave a signed-out phone still notified. The revocation never blocks the
   * sign-out: if it fails, it is rolled back on its own (savepoint), the
   * delete still commits, and the caller's own follow-up revocation runs as
   * before.
   */
  async #deleteAndRevoke(sql, params, revoke, { requireDeleted = false } = {}) {
    if (typeof revoke !== "function") {
      const { rowCount } = await this.pool.query(sql, params);
      return rowCount;
    }
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rowCount } = await client.query(sql, params);
      if (requireDeleted && !rowCount) {
        await client.query("COMMIT");
        return rowCount;
      }
      await client.query("SAVEPOINT revoke_with_sign_out");
      try {
        await revoke(client);
        await client.query("RELEASE SAVEPOINT revoke_with_sign_out");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT revoke_with_sign_out");
        this.log("warn", "sign_out_revocation_failed", error);
      }
      await client.query("COMMIT");
      return rowCount;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async prune() {
    const { rowCount } = await this.pool.query(`DELETE FROM ${this.table} WHERE expire < to_timestamp($1)`, [nowEpoch()]);
    return rowCount;
  }

  async close() {
    if (this.pruneTimer) clearInterval(this.pruneTimer);
    await this.pool.end();
  }

  /** How many rows still carry a raw id and plain payload — the retirement counter. */
  async legacyRowCount() {
    const { rows } = await this.pool.query(`SELECT count(*)::int AS n FROM ${this.table} WHERE (sess->>'enc') IS NULL`);
    return rows[0].n;
  }

  // ── internals ───────────────────────────────────────────────────────────

  // After any write to these rows. Never throws (the cache logs and falls back to Postgres on its own).
  #invalidate(rowKeys, options) {
    return this.cache ? this.cache.invalidate(rowKeys, options) : Promise.resolve(false);
  }

  // REFINEMENT List 03 part 2: open the warm minimum at start, best effort (a failure only means the first request
  // opens it, as before).
  #warm() {
    Promise.all(Array.from({ length: SESSION_POOL_MIN }, () => this.pool.connect().then((client) => client.release(), () => {})))
      .catch(() => {});
  }

  // REFINEMENT List 03 part 2: one retry when the pooler stalls (a connect or query timeout), for statements that are
  // safe to run twice: the lookups, and the UPDATE-only writes (an UPDATE never brings back a row a sign-out or a
  // revocation deleted). The INSERT of a new session is never retried. A second failure is returned as before, so a
  // lookup that cannot be made still fails closed (the request is refused; nothing is granted).
  async #queryRetryingTimeout(sql, params) {
    try {
      return await this.pool.query(sql, params);
    } catch (err) {
      if (!isPoolTimeout(err)) throw err;
      this.log("warn", "session_query_retry", err);
      return this.pool.query(sql, params);
    }
  }

  async #read(sid) {
    const raw = String(sid || "");
    if (!raw) return null;
    const key = sessionRowKey(raw);
    // R2: a cached copy of the sealed row, decoded exactly as a Postgres row is. A miss, an unusable cache or an
    // unreadable entry reads Postgres; nothing from the cache is ever trusted without the row key's authentication.
    const cached = this.cache ? await this.cache.lookup(key) : null;
    if (cached?.hit) {
      const sess = this.#decodeCached(cached.stored, key);
      if (sess) return sess;
    }
    const sealed = await this.#queryRetryingTimeout(
      `SELECT sess, floor(extract(epoch FROM expire::timestamptz))::bigint AS expire_epoch FROM ${this.table} WHERE sid = $1 AND expire > to_timestamp($2)`,
      [key, nowEpoch()],
    );
    if (sealed.rows.length) {
      const sess = this.#decodeOrDrop(sealed.rows[0].sess, key);
      if (sess && cached && !cached.hit && sealed.rows[0].expire_epoch != null) {
        await this.cache.populate(key, cached.snapshot, { stored: sealed.rows[0].sess, expireEpoch: Number(sealed.rows[0].expire_epoch) });
      }
      return sess;
    }
    if (!this.legacyReads) return null;
    const legacy = await this.#queryRetryingTimeout(`SELECT sess, expire FROM ${this.table} WHERE sid = $1 AND expire > to_timestamp($2)`, [raw, nowEpoch()]);
    if (!legacy.rows.length) return null;
    const decoded = this.#decodeOrDrop(legacy.rows[0].sess, raw);
    if (!decoded) return null;
    await this.#upgradeLegacy(raw, key, decoded, legacy.rows[0].expire);
    return decoded;
  }

  // A cache entry that does not authenticate (or is not a sealed row) is dropped from the cache only; Postgres answers.
  #decodeCached(stored, rowKey) {
    try {
      return decodeSessionRow(JSON.parse(stored), rowKey, { env: this.env, legacyReads: false }).sess;
    } catch (err) {
      this.log("warn", "session_cache_entry_rejected", err);
      this.#invalidate([rowKey]);
      return null;
    }
  }

  #decodeOrDrop(stored, rowKey) {
    try {
      return decodeSessionRow(stored, rowKey, { env: this.env, legacyReads: this.legacyReads }).sess;
    } catch (err) {
      // Never a signed-in fallback. The row is removed so the next request does
      // not pay for the same failure, and the failure is logged by class only.
      this.log("warn", "session_payload_rejected", err);
      this.pool.query(`DELETE FROM ${this.table} WHERE sid = $1`, [rowKey]).catch(() => {}).then(() => this.#invalidate([rowKey]));
      return null;
    }
  }

  async #upgradeLegacy(raw, key, sess, expire) {
    const envelope = encodeSessionRow(sess, key, this.env);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO ${this.table} (sid, sess, expire) VALUES ($1, $2::json, $3) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
        [key, JSON.stringify(envelope), expire],   // the legacy row's own timestamp, unchanged
      );
      await client.query(`DELETE FROM ${this.table} WHERE sid = $1`, [raw]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
      await this.#invalidate([key]);
    }
  }

  async #write(sid, sess, { mustExist = false } = {}) {
    const key = sessionRowKey(sid);
    const envelope = encodeSessionRow(sess, key, this.env);
    if (mustExist) {
      // UPDATE only. A request that read this session before a sign-out or a
      // revocation deleted it ends here having written nothing.
      await this.#queryRetryingTimeout(
        `UPDATE ${this.table} SET sess = $2::json, expire = to_timestamp($3) WHERE sid = $1`,
        [key, JSON.stringify(envelope), expiryEpoch(sess, this.ttlMs)],
      );
      return;
    }
    await this.pool.query(
      `INSERT INTO ${this.table} (sid, sess, expire) VALUES ($1, $2::json, to_timestamp($3)) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
      [key, JSON.stringify(envelope), expiryEpoch(sess, this.ttlMs)],
    );
  }
}

/** The process-wide store, set by server.js so models can reach the same pool and keys. */
export function registerProtectedSessionStore(store) { registered = store; return store; }
export function getProtectedSessionStore() {
  if (!registered) throw new Error("protected_session_store_not_registered");
  return registered;
}
export function hasProtectedSessionStore() { return Boolean(registered); }
