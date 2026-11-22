// REDIS SESSION SPEED-UPS (owner-approved, 22 Nov 2026): proof against a real Redis and a real PostgreSQL 17.
//
//   node --test tests/sessionRedisCache.pgproof.mjs
//
// Real: express-session, ProtectedSessionStore (sealed rows, hashed keys), SessionCache (the Lua scripts), the
// sessionTimeout middleware, a disposable Redis 7.4 and a disposable PostgreSQL 17. Synthetic keys and sessions
// (accounts 28 and 30); both containers are destroyed at the end.
//
// The acceptance list (#2578):
//   logout: the old cookie is refused on the very next request;
//   regenerate (sign-in, account switch): the old session id is refused;
//   an account-wide revoke: every session of that account is refused at once (store path and SQL-RPC path);
//   the SQL purge path (no Redis step): refused within the entry TTL (60 s in production);
//   Redis down, hung or erroring: correct answers from Postgres, and every touch writes;
//   the touch: at most one Postgres write per session per interval (10 min in production);
// plus: entries hold only the sealed row under the hashed key, a populate racing a revocation is refused, and an
// entry copied under another key is never served.

import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import session from "express-session";
import pg from "pg";
import Redis from "ioredis";
import request from "supertest";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { startDisposableRedis } from "./helpers/disposableRedis.mjs";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";
import { ProtectedSessionStore, sessionRowKey } from "../roraArch/services/protectedSessionStore.js";
import { SessionCache, SESSION_CACHE_TTL_MS, SESSION_TOUCH_INTERVAL_MS, revokeAccountSessionCache } from "../roraArch/services/sessionCache.js";
import sessionTimeout, { ACTIVITY_WRITE_INTERVAL_MS } from "../middlewares/sessionTimeout.js";

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial() };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function countingPool(connectionString) {
  const real = new pg.Pool({ connectionString, max: 4 });
  const counts = { get: 0, set: 0, touch: 0, insert: 0, delete: 0 };
  const kind = (sql) => (/^\s*SELECT sess/i.test(sql) ? "get" : /SET sess/i.test(sql) ? "set" : /SET expire/i.test(sql) ? "touch"
    : /^\s*INSERT/i.test(sql) ? "insert" : /^\s*DELETE/i.test(sql) ? "delete" : null);
  return {
    counts,
    reset() { for (const k of Object.keys(counts)) counts[k] = 0; },
    query(sql, params) { const k = kind(sql); if (k) counts[k] += 1; return real.query(sql, params); },
    async connect() {
      const client = await real.connect();
      const q = client.query.bind(client);
      client.query = (sql, params) => { const k = typeof sql === "string" ? kind(sql) : null; if (k) counts[k] += 1; return q(sql, params); };
      return client;
    },
    on: (...a) => real.on(...a),
    end: () => real.end(),
  };
}

function buildApp(store) {
  const app = express();
  app.use(express.json());
  app.use(session({ secret: "proof-secret", resave: false, saveUninitialized: false, rolling: true, store,
    cookie: { httpOnly: true, secure: false, sameSite: "lax", maxAge: 30 * 86_400_000 } }));
  app.use(sessionTimeout);
  const regenerate = (req, id) => new Promise((resolve, reject) => req.session.regenerate((err) => {
    if (err) return reject(err);
    req.session.user = { id, username: `proof${id}`, email: `proof${id}@example.test` };
    req.session.lastActivity = Date.now();
    return req.session.save((e) => (e ? reject(e) : resolve()));
  }));
  app.post("/sign-in", async (req, res) => { await regenerate(req, Number(req.body.id)); res.json({ ok: true }); });
  app.post("/switch", async (req, res) => {
    if (!req.session?.user) return res.status(401).end();
    await regenerate(req, Number(req.body.id));
    return res.json({ ok: true });
  });
  app.get("/me", (req, res) => (req.session?.user ? res.json({ id: req.session.user.id }) : res.status(401).end()));
  // The shape of POST /logout (mainController): the store's signOut, then express-session's copy goes.
  app.post("/logout", async (req, res) => { await store.signOut(req.sessionID); delete req.session; res.status(204).end(); });
  app.post("/sign-out-everywhere-else", async (req, res) => {
    const removed = await store.deleteOthersForUser(req.session.user.id, [req.sessionID]);
    res.json({ removed });
  });
  return app;
}

const cookieOf = (res) => String(res.headers["set-cookie"]?.[0] || "").split(";")[0];
const sidOf = (cookie) => decodeURIComponent(cookie.split("=")[1]).slice(2).split(".")[0];

test("Redis session cache and throttled touch against Redis 7.4 and PostgreSQL 17", async (t) => {
  const [db, redis] = await Promise.all([startDisposablePostgres("sesscache", { image: "postgres:17" }), startDisposableRedis("sesscache")]);
  t.after(() => { db.stop(); redis.stop(); });
  resetKeyringCache();
  await db.query(`CREATE TABLE public.session (sid varchar NOT NULL COLLATE "default", sess json NOT NULL, expire timestamp(6) NOT NULL, CONSTRAINT session_pkey PRIMARY KEY (sid))`);
  await db.query("CREATE INDEX session_user_id_idx ON public.session ((sess->'user'->>'id'))");

  const client = new Redis(redis.url, { enableOfflineQueue: false, commandTimeout: 250, maxRetriesPerRequest: 1, lazyConnect: true });
  client.on("error", () => {});
  await client.connect();
  const inspect = new Redis(redis.url, { lazyConnect: true }); inspect.on("error", () => {}); await inspect.connect();
  t.after(() => { client.disconnect(); inspect.disconnect(); });

  const pool = countingPool(db.connectionString);
  const logs = [];
  const cache = new SessionCache({ client, log: (level, code) => logs.push(code) });
  const store = new ProtectedSessionStore({ pool, env, pruneIntervalSeconds: 0, legacyReads: false, cache, log: (l, code) => logs.push(code) });
  t.after(() => pool.end());
  const app = buildApp(store);
  const signIn = async (id) => { const agent = request.agent(app); const res = await agent.post("/sign-in").send({ id }); return { agent, cookie: cookieOf(res) }; };
  const me = (cookie) => request(app).get("/me").set("Cookie", cookie);

  await t.test("production constants: 60 s entries, 10 min touch, 10 min activity stamp", () => {
    assert.equal(SESSION_CACHE_TTL_MS, 60_000);
    assert.equal(SESSION_TOUCH_INTERVAL_MS, 600_000);
    assert.equal(ACTIVITY_WRITE_INTERVAL_MS, 600_000);
  });

  await t.test("a lookup is cached: the second request does not read Postgres; the entry is the sealed row under the hashed key", async () => {
    const { cookie } = await signIn(28);
    const sid = sidOf(cookie);
    pool.reset();
    assert.equal((await me(cookie)).status, 200);
    assert.equal(pool.counts.get, 1, "first lookup reads Postgres");
    assert.equal((await me(cookie)).status, 200);
    assert.equal((await me(cookie)).status, 200);
    assert.equal(pool.counts.get, 1, "later lookups are served from Redis");
    const keysNow = await inspect.keys("rora:session:*");
    assert.ok(keysNow.every((k) => !k.includes(sid)), "no Redis key carries the raw session id");
    const entry = await inspect.get(`rora:session:e:${sessionRowKey(sid)}`);
    assert.ok(entry, "entry under the hashed row key");
    assert.doesNotMatch(entry, /example\.test|proof28|lastActivity":\s*0/);
    assert.ok(!entry.includes(sid));
    const sealed = JSON.parse(entry.slice(entry.indexOf("{")));
    assert.deepEqual(Object.keys(sealed).sort(), ["enc", "lastActivity", "user", "v"]);
    const { rows } = await db.query("SELECT sess::text AS s FROM public.session WHERE sid = $1", [sessionRowKey(sid)]);
    assert.deepEqual(sealed, JSON.parse(rows[0].s), "the cached value is the row exactly as stored");
    const pttl = await inspect.pttl(`rora:session:e:${sessionRowKey(sid)}`);
    assert.ok(pttl > 0 && pttl <= 60_000, `entry TTL ${pttl} ms is capped at 60 s`);
  });

  await t.test("logout: the old cookie is refused on the very next request", async () => {
    const { agent, cookie } = await signIn(28);
    assert.equal((await me(cookie)).status, 200);
    assert.equal((await me(cookie)).status, 200); // warm entry
    assert.equal((await agent.post("/logout")).status, 204);
    assert.equal((await me(cookie)).status, 401);
  });

  await t.test("regenerate (sign-in again, account switch): the old session id is refused", async () => {
    const { agent, cookie } = await signIn(28);
    assert.equal((await me(cookie)).status, 200); // warm entry
    const switched = await agent.post("/switch").send({ id: 30 });
    const next = cookieOf(switched);
    assert.notEqual(sidOf(next), sidOf(cookie));
    assert.equal((await me(cookie)).status, 401, "the old id is refused at once");
    assert.equal((await me(next)).body.id, 30);
    const again = await agent.post("/sign-in").send({ id: 28 });
    assert.equal((await me(next)).status, 401, "a sign-in's regenerate refuses the previous id too");
    assert.equal((await me(cookieOf(again))).body.id, 28);
  });

  await t.test("account-wide revoke (sign out everywhere else, password change): every other session of the account is refused at once", async () => {
    const a = await signIn(28); const b = await signIn(28); const keeper = await signIn(28); const other = await signIn(30);
    for (const s of [a, b, keeper, other]) { await me(s.cookie); await me(s.cookie); } // all warm
    const res = await keeper.agent.post("/sign-out-everywhere-else");
    assert.ok(res.body.removed >= 2);
    assert.equal((await me(a.cookie)).status, 401);
    assert.equal((await me(b.cookie)).status, 401);
    assert.equal((await me(keeper.cookie)).status, 200, "the session that asked is kept (it re-reads Postgres)");
    assert.equal((await me(other.cookie)).status, 200, "another account is untouched");
  });

  await t.test("account-wide revoke through SQL (revoke_user_sessions, the deletion purge) plus the account generation: refused at once", async () => {
    const a = await signIn(30); const b = await signIn(30);
    await me(a.cookie); await me(b.cookie);
    await db.query("DELETE FROM public.session WHERE (sess->'user'->>'id') = '30'"); // the RPC's own statement shape
    await store.revokeAccountCache(30); // what the RPC callers now do after the RPC
    assert.equal((await me(a.cookie)).status, 401);
    assert.equal((await me(b.cookie)).status, 401);
  });

  await t.test("the RPC callers' helper outside the API process (one-off connection) revokes the same way", async () => {
    const a = await signIn(28);
    await me(a.cookie); await me(a.cookie);
    await db.query("DELETE FROM public.session WHERE sid = $1", [sessionRowKey(sidOf(a.cookie))]);
    assert.equal(await revokeAccountSessionCache(28, { REDIS_URL: redis.url }), true);
    assert.equal((await me(a.cookie)).status, 401);
    assert.equal(await revokeAccountSessionCache(28, {}), false, "no REDIS_URL: nothing to do");
    assert.equal(await revokeAccountSessionCache(28, { REDIS_URL: "redis://127.0.0.1:9" }), false, "Redis unreachable: never throws");
  });

  await t.test("a populate racing a revocation is refused (the snapshot is taken before Postgres is read)", async () => {
    const { cookie } = await signIn(28);
    const key = sessionRowKey(sidOf(cookie));
    const look = await cache.lookup(key);
    assert.equal(look.hit, false);
    const { rows } = await db.query("SELECT sess, floor(extract(epoch FROM expire::timestamptz))::bigint AS e FROM public.session WHERE sid = $1", [key]);
    await cache.invalidate([key]); // a write landed between the lookup's read and its populate
    assert.equal(await cache.populate(key, look.snapshot, { stored: rows[0].sess, expireEpoch: Number(rows[0].e) }), false);
    const look2 = await cache.lookup(key);
    await cache.revokeAccount(28); // an account-wide revocation, same race
    assert.equal(await cache.populate(key, look2.snapshot, { stored: rows[0].sess, expireEpoch: Number(rows[0].e) }), false);
    const look3 = await cache.lookup(key);
    assert.equal(await cache.populate(key, look3.snapshot, { stored: rows[0].sess, expireEpoch: Number(rows[0].e) }), true, "an undisturbed populate writes");
  });

  await t.test("an entry copied under another key is never served (sealed rows are bound to their key)", async () => {
    const { cookie } = await signIn(28);
    await me(cookie); await me(cookie);
    const entry = await inspect.get(`rora:session:e:${sessionRowKey(sidOf(cookie))}`);
    const forged = "forged-session-id-0000000000";
    await inspect.set(`rora:session:e:${sessionRowKey(forged)}`, entry, "PX", 30_000);
    const sess = await new Promise((resolve, reject) => store.get(forged, (err, s) => (err ? reject(err) : resolve(s))));
    assert.equal(sess, null);
    assert.ok(logs.includes("session_cache_entry_rejected"));
    assert.equal(await inspect.exists(`rora:session:e:${sessionRowKey(forged)}`), 0, "the bad entry is dropped");
  });

  await t.test("the touch writes Postgres at most once per interval per session; ordinary requests write nothing", async () => {
    const { cookie } = await signIn(28); // the sign-in INSERT set the touch marker
    pool.reset();
    for (let i = 0; i < 40; i += 1) assert.equal((await me(cookie)).status, 200);
    assert.equal(pool.counts.touch + pool.counts.set + pool.counts.insert, 0, `40 requests, writes: ${JSON.stringify(pool.counts)}`);
    // A session whose marker has lapsed (or was never set) writes once, then not again within the interval.
    await inspect.del(`rora:session:t:${sessionRowKey(sidOf(cookie))}`);
    pool.reset();
    for (let i = 0; i < 20; i += 1) await me(cookie);
    assert.equal(pool.counts.touch, 1);
    const pttl = await inspect.pttl(`rora:session:t:${sessionRowKey(sidOf(cookie))}`);
    assert.ok(pttl > 590_000 && pttl <= 600_000, `touch marker ${pttl} ms`);
  });

  await t.test("the touch still refreshes the stored expiry when it writes, and the interval is what throttles it", async () => {
    const quickCache = new SessionCache({ client, touchIntervalMs: 400 });
    const quick = new ProtectedSessionStore({ pool, env, pruneIntervalSeconds: 0, legacyReads: false, cache: quickCache });
    const quickApp = buildApp(quick);
    const res = await request(quickApp).post("/sign-in").send({ id: 28 });
    const cookie = cookieOf(res);
    const key = sessionRowKey(sidOf(cookie));
    await db.query("UPDATE public.session SET expire = expire - interval '1 day' WHERE sid = $1", [key]);
    await quickCache.invalidate([key]);
    await wait(450);
    pool.reset();
    for (let i = 0; i < 10; i += 1) await request(quickApp).get("/me").set("Cookie", cookie);
    assert.equal(pool.counts.touch, 1);
    const { rows } = await db.query("SELECT expire > now() + interval '29 days 23 hours' AS fresh FROM public.session WHERE sid = $1", [key]);
    assert.equal(rows[0].fresh, true);
    await wait(450);
    await request(quickApp).get("/me").set("Cookie", cookie);
    assert.equal(pool.counts.touch, 2, "one more write after the interval");
  });

  await t.test("the SQL purge path (no Redis step): served from the cache at most until the entry TTL, then refused", async () => {
    const shortCache = new SessionCache({ client, ttlMs: 1_500 });
    const short = new ProtectedSessionStore({ pool, env, pruneIntervalSeconds: 0, legacyReads: false, cache: shortCache });
    const shortApp = buildApp(short);
    const cookie = cookieOf(await request(shortApp).post("/sign-in").send({ id: 30 }));
    const get = () => request(shortApp).get("/me").set("Cookie", cookie);
    await get(); await get(); // warm
    const purgedAt = Date.now();
    await db.query("DELETE FROM public.session WHERE (sess->'user'->>'id') = '30'"); // purge_account_database_v2 run outside the API
    let refusedAfter = null;
    while (Date.now() - purgedAt < 5_000) {
      if ((await get()).status === 401) { refusedAfter = Date.now() - purgedAt; break; }
      await wait(100);
    }
    assert.ok(refusedAfter !== null && refusedAfter <= 1_500 + 250, `refused after ${refusedAfter} ms (TTL 1.5 s here, 60 s in production)`);
  });

  await t.test("Redis hung: correct answers from Postgres, every touch writes, and nothing is granted", async () => {
    const signedIn = await signIn(28);
    const { agent: leaving, cookie: leavingCookie } = await signIn(28);
    await me(signedIn.cookie); await me(leavingCookie);
    redis.pause();
    try {
      assert.equal((await me(signedIn.cookie)).status, 200);
      assert.equal(cache.usable(), false, "a timeout marks the cache unusable for one entry lifetime");
      pool.reset();
      const started = Date.now();
      for (let i = 0; i < 5; i += 1) assert.equal((await me(signedIn.cookie)).status, 200);
      assert.ok(Date.now() - started < 250, `5 requests in ${Date.now() - started} ms: no Redis wait once the cache is marked unusable`);
      assert.equal(pool.counts.get, 5, "every lookup reads Postgres");
      assert.equal(pool.counts.touch, 5, "every touch writes, as without Redis");
      assert.equal((await leaving.post("/logout")).status, 204);
      assert.equal((await me(leavingCookie)).status, 401, "a logout during the outage is refused at once (this process reads Postgres)");
      assert.equal((await me("connect.sid=s%3Anot-a-session.bad")).status, 401);
    } finally {
      redis.unpause();
    }
  });

  await t.test("Redis refusing connections: correct answers from Postgres", async () => {
    const dead = new Redis("redis://127.0.0.1:9", { enableOfflineQueue: false, commandTimeout: 250, maxRetriesPerRequest: 1, lazyConnect: true, retryStrategy: () => null });
    dead.on("error", () => {});
    await dead.connect().catch(() => {});
    const deadStore = new ProtectedSessionStore({ pool, env, pruneIntervalSeconds: 0, legacyReads: false, cache: new SessionCache({ client: dead }), log: () => {} });
    const deadApp = buildApp(deadStore);
    const agent = request.agent(deadApp);
    const cookie = cookieOf(await agent.post("/sign-in").send({ id: 28 }));
    pool.reset();
    assert.equal((await request(deadApp).get("/me").set("Cookie", cookie)).body.id, 28);
    assert.equal((await request(deadApp).get("/me").set("Cookie", cookie)).body.id, 28);
    assert.equal(pool.counts.get, 2);
    assert.equal(pool.counts.touch, 2);
    await agent.post("/logout");
    assert.equal((await request(deadApp).get("/me").set("Cookie", cookie)).status, 401);
    dead.disconnect();
  });

  await t.test("after the outage window the cache is used again", async () => {
    const { cookie } = await signIn(30);
    cache.unhealthyUntil = 0; // the 60 s window, elapsed
    await me(cookie);
    pool.reset();
    await me(cookie); await me(cookie);
    assert.equal(pool.counts.get, 0);
  });
});
