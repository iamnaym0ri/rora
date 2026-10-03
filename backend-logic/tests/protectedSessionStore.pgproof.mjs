// PROTECTED SESSION STORE — proof against a real, disposable PostgreSQL 17.6.
//
//   node --test tests/protectedSessionStore.pgproof.mjs
//
// Synthetic keys, synthetic sessions, a container that is destroyed at the
// end. What is proved: the row key is a hash of the session id; the stored
// payload carries only the account id and last-activity metadata in the
// clear; the express-session contract (get/set/touch/destroy) behaves; a
// legacy plain row is read once and rewritten sealed; tampering is dropped
// rather than served; neither touch nor the late write of a request that read
// the session before it was revoked resurrects it (end to end through
// express-session and sessionTimeout, too); the owner
// operations (list, revoke one, revoke others) work across legacy and sealed
// rows; and the SQL readers that depend on the two plaintext paths still
// find what they need.

import assert from "node:assert/strict";
import test from "node:test";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";
import {
  ProtectedSessionStore, decodeSessionRow, encodeSessionRow, sessionRowKey,
} from "../roraArch/services/protectedSessionStore.js";

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial() };
const p = (fn) => new Promise((resolve, reject) => fn((err, value) => (err ? reject(err) : resolve(value))));

function sessionObject(userId, extra = {}) {
  return {
    cookie: { originalMaxAge: 30 * 86_400_000, expires: new Date(Date.now() + 30 * 86_400_000).toISOString(), httpOnly: true, path: "/" },
    user: { id: userId, username: `user${userId}`, email: `user${userId}@example.test`, role: "user", bio: "private" },
    lastActivity: Date.now(),
    device: { label: "Firefox on Linux", network: "10.0.0.0/24", signedInAt: new Date().toISOString() },
    ...extra,
  };
}

test("protected session store against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("sessions");
  t.after(() => db.stop());
  resetKeyringCache();

  await db.query(`CREATE TABLE public.session (sid varchar NOT NULL COLLATE "default", sess json NOT NULL, expire timestamp(6) NOT NULL, CONSTRAINT session_pkey PRIMARY KEY (sid))`);
  await db.query("CREATE INDEX IF NOT EXISTS session_user_id_idx ON public.session ((sess->'user'->>'id'))");

  const logs = [];
  const store = new ProtectedSessionStore({
    connectionString: db.connectionString, env, pruneIntervalSeconds: 0,
    log: (level, code) => logs.push(`${level}:${code}`),
  });
  t.after(() => store.close());

  await t.test("set stores a hashed key and a sealed payload with only two clear keys", async () => {
    const sid = "sid-alpha-0123456789abcdef";
    const sess = sessionObject(42);
    await p((cb) => store.set(sid, sess, cb));

    const { rows } = await db.query("SELECT sid, sess, expire FROM public.session");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].sid, sessionRowKey(sid));
    assert.notEqual(rows[0].sid, sid);
    assert.deepEqual(Object.keys(rows[0].sess).sort(), ["enc", "lastActivity", "user", "v"]);
    assert.deepEqual(rows[0].sess.user, { id: 42 });
    assert.equal(rows[0].sess.lastActivity, sess.lastActivity);
    assert.doesNotMatch(JSON.stringify(rows[0].sess), /example\.test|Firefox|private/);
    assert.ok(new Date(rows[0].expire).getTime() > Date.now() + 29 * 86_400_000);

    const loaded = await p((cb) => store.get(sid, cb));
    assert.deepEqual(loaded, sess);
  });

  await t.test("the SQL readers still see the account id and last activity", async () => {
    const { rows } = await db.query("SELECT (sess->'user'->>'id')::int AS uid, (sess->>'lastActivity')::numeric AS at FROM public.session WHERE expire > now()");
    assert.equal(rows[0].uid, 42);
    assert.ok(Number(rows[0].at) > 0);
    // The purge path's predicate, verbatim.
    const purge = await db.query("SELECT count(*)::int AS n FROM public.session WHERE sess::jsonb->'user'->>'id' = $1", ["42"]);
    assert.equal(purge.rows[0].n, 1);
  });

  await t.test("unknown ids and the health probe answer null without error", async () => {
    assert.equal(await p((cb) => store.get("__vl_health_probe__", cb)), null);
    assert.equal(await p((cb) => store.get("", cb)), null);
  });

  await t.test("a legacy plain row is read once, rewritten sealed, and the raw row removed", async () => {
    const rawSid = "legacy-raw-session-id-xyz";
    const legacy = sessionObject(7, { lastActivity: Date.now() - 1000 });
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() + interval '10 days')", [rawSid, JSON.stringify(legacy)]);

    const loaded = await p((cb) => store.get(rawSid, cb));
    assert.deepEqual(loaded, legacy);

    const raw = await db.query("SELECT 1 FROM public.session WHERE sid = $1", [rawSid]);
    assert.equal(raw.rows.length, 0, "raw row is gone");
    const sealed = await db.query("SELECT sess FROM public.session WHERE sid = $1", [sessionRowKey(rawSid)]);
    assert.equal(sealed.rows.length, 1);
    assert.equal(typeof sealed.rows[0].sess.enc, "string");
    assert.deepEqual(sealed.rows[0].sess.user, { id: 7 });
    assert.equal(await store.legacyRowCount(), 0);

    // Read again: sealed path, same content.
    assert.deepEqual(await p((cb) => store.get(rawSid, cb)), legacy);
  });

  await t.test("legacy reads can be switched off: the raw row is then invisible, not served", async () => {
    const strict = new ProtectedSessionStore({ connectionString: db.connectionString, env, pruneIntervalSeconds: 0, legacyReads: false });
    t.after(() => strict.close());
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() + interval '1 day')", ["legacy-2", JSON.stringify(sessionObject(8))]);
    assert.equal(await p((cb) => strict.get("legacy-2", cb)), null);
    await db.query("DELETE FROM public.session WHERE sid = $1", ["legacy-2"]);
  });

  await t.test("a tampered payload is dropped, never decoded, never a signed-in fallback", async () => {
    const sid = "sid-tamper-victim";
    await p((cb) => store.set(sid, sessionObject(99), cb));
    const key = sessionRowKey(sid);
    const { rows } = await db.query("SELECT sess FROM public.session WHERE sid = $1", [key]);
    const damaged = { ...rows[0].sess };
    const parts = damaged.enc.split(".");
    const payload = Buffer.from(parts[3], "base64url");
    payload[payload.length - 1] ^= 0x01;
    damaged.enc = [...parts.slice(0, 3), payload.toString("base64url")].join(".");
    await db.query("UPDATE public.session SET sess = $2::json WHERE sid = $1", [key, JSON.stringify(damaged)]);

    assert.equal(await p((cb) => store.get(sid, cb)), null);
    assert.ok(logs.some((line) => line === "warn:session_payload_rejected"));
    const after = await db.query("SELECT 1 FROM public.session WHERE sid = $1", [key]);
    assert.equal(after.rows.length, 0, "the damaged row was removed");
  });

  await t.test("a payload moved under another session id fails authentication", async () => {
    const sid = "sid-origin";
    await p((cb) => store.set(sid, sessionObject(5), cb));
    const { rows } = await db.query("SELECT sess FROM public.session WHERE sid = $1", [sessionRowKey(sid)]);
    assert.throws(() => decodeSessionRow(rows[0].sess, sessionRowKey("sid-other"), { env }), { code: "protected_data_auth_failed" });
  });

  await t.test("touch updates expiry but never inserts, so a revoked session stays revoked", async () => {
    const sid = "sid-touch";
    const sess = sessionObject(11);
    await p((cb) => store.set(sid, sess, cb));
    await p((cb) => store.destroy(sid, cb));
    await p((cb) => store.touch(sid, sess, cb));
    const { rows } = await db.query("SELECT 1 FROM public.session WHERE sid = $1", [sessionRowKey(sid)]);
    assert.equal(rows.length, 0);
    assert.equal(await p((cb) => store.get(sid, cb)), null);
  });

  await t.test("a write from a request that read the session before it was deleted does not re-create it", async () => {
    // express-session builds `req.session` from the stored row through
    // createSession; that copy is what such a request writes when it ends.
    const sid = "sid-late-write";
    await p((cb) => store.set(sid, sessionObject(13), cb));
    const req = { sessionID: sid, sessionStore: store };
    const loaded = store.createSession(req, await p((cb) => store.get(sid, cb)));

    await p((cb) => store.destroy(sid, cb));      // a sign-out or revocation lands meanwhile
    loaded.lastActivity = Date.now();             // sessionTimeout makes every request a write
    await p((cb) => store.set(sid, loaded, cb));

    const { rows } = await db.query("SELECT 1 FROM public.session WHERE sid = $1", [sessionRowKey(sid)]);
    assert.equal(rows.length, 0, "the deleted session stays deleted");
    assert.equal(await p((cb) => store.get(sid, cb)), null);
  });

  await t.test("a session read from the store is updated in place; a new one is inserted", async () => {
    const sid = "sid-in-place";
    await p((cb) => store.set(sid, sessionObject(14), cb)); // never read: a new session
    const req = { sessionID: sid, sessionStore: store };
    const loaded = store.createSession(req, await p((cb) => store.get(sid, cb)));
    loaded.marker = "written-back";
    await p((cb) => store.set(sid, loaded, cb));
    assert.equal((await p((cb) => store.get(sid, cb))).marker, "written-back");
    await p((cb) => store.destroy(sid, cb));
  });

  await t.test("end to end: a request in flight across sign-out does not sign the session back in", async () => {
    const { default: express } = await import("express");
    const { default: session } = await import("express-session");
    const { default: sessionTimeout } = await import("../middlewares/sessionTimeout.js");
    let release;
    const gate = new Promise((done) => { release = done; });
    let entered;
    const started = new Promise((done) => { entered = done; });

    const app = express();
    app.use(session({ secret: "session-store-proof", resave: false, saveUninitialized: false, rolling: true, store,
      cookie: { httpOnly: true, secure: false, sameSite: "lax", maxAge: 60_000 } }));
    app.use(sessionTimeout);
    app.post("/sign-in", (req, res) => { req.session.user = { id: 77 }; res.json({ ok: true }); });
    app.get("/poll", async (req, res) => { entered(); await gate; res.json({ ok: true }); });
    app.get("/me", (req, res) => res.status(req.session.user ? 200 : 401).json({}));
    app.post("/sign-out", (req, res) => req.session.destroy(() => { res.clearCookie("connect.sid"); res.json({ ok: true }); }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
    t.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}`;

    const signIn = await fetch(`${base}/sign-in`, { method: "POST" });
    const cookie = signIn.headers.getSetCookie().map((line) => line.split(";")[0]).find((pair) => pair.startsWith("connect.sid="));
    const signed = decodeURIComponent(cookie.slice("connect.sid=".length));
    const key = sessionRowKey(signed.slice(2, signed.lastIndexOf(".")));
    const rowCount = async () => (await db.query("SELECT 1 FROM public.session WHERE sid = $1", [key])).rows.length;
    assert.equal(await rowCount(), 1);
    // An ordinary request's write still lands: sessionTimeout's stamp reaches the row.
    assert.equal((await fetch(`${base}/me`, { headers: { cookie } })).status, 200);
    const stamped = await db.query("SELECT sess->>'lastActivity' AS at FROM public.session WHERE sid = $1", [key]);
    assert.ok(Number(stamped.rows[0].at) > 0, "a live session read from the store is written back in place");

    const poll = fetch(`${base}/poll`, { headers: { cookie } });   // loads the session, then waits
    await started;
    assert.equal((await fetch(`${base}/sign-out`, { method: "POST", headers: { cookie } })).status, 200);
    assert.equal(await rowCount(), 0);
    release();
    assert.equal((await poll).status, 200);                       // and now writes its copy back

    assert.equal(await rowCount(), 0, "the poll's write did not re-create the signed-out session");
    assert.equal((await fetch(`${base}/me`, { headers: { cookie } })).status, 401, "the signed-out cookie stays signed out");
  });

  await t.test("destroy removes a sealed row and a legacy row by the same id", async () => {
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() + interval '1 day')", ["legacy-3", JSON.stringify(sessionObject(12))]);
    await p((cb) => store.destroy("legacy-3", cb));
    const { rows } = await db.query("SELECT 1 FROM public.session WHERE sid IN ($1, $2)", ["legacy-3", sessionRowKey("legacy-3")]);
    assert.equal(rows.length, 0);
  });

  await t.test("owner operations: list, revoke one, revoke others — across legacy and sealed rows", async () => {
    await db.query("DELETE FROM public.session");
    await p((cb) => store.set("u20-a", sessionObject(20, { lastActivity: 3 }), cb));
    await p((cb) => store.set("u20-b", sessionObject(20, { lastActivity: 2 }), cb));
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() + interval '1 day')", ["u20-legacy", JSON.stringify(sessionObject(20, { lastActivity: 1 }))]);
    await p((cb) => store.set("u21-a", sessionObject(21), cb));

    const listed = await store.listForUser(20);
    assert.equal(listed.length, 3);
    assert.deepEqual(listed.map((r) => r.sess.lastActivity), [3, 2, 1], "newest activity first");
    assert.ok(listed.every((r) => r.sess.device?.label === "Firefox on Linux"), "device descriptors decode from inside the envelope");
    assert.deepEqual(listed.map((r) => r.legacy), [false, false, true]);

    // Revoke by raw id and by stored key; a wrong owner cannot.
    assert.equal(await store.deleteForUser(21, "u20-b"), false);
    assert.equal(await store.deleteForUser(20, "u20-b"), true);
    assert.equal(await store.deleteForUser(20, sessionRowKey("u20-a")), true);
    assert.equal((await store.listForUser(20)).length, 1);

    // Revoke others, keeping the raw id the request holds.
    await p((cb) => store.set("u20-c", sessionObject(20), cb));
    await p((cb) => store.set("u20-d", sessionObject(20), cb));
    const removed = await store.deleteOthersForUser(20, ["u20-c"]);
    assert.equal(removed, 2, "legacy row and u20-d");
    const remaining = await store.listForUser(20);
    assert.deepEqual(remaining.map((r) => r.sid), [sessionRowKey("u20-c")]);
    assert.equal((await store.listForUser(21)).length, 1, "another account is untouched");

    // Reset: every session, including the caller's.
    assert.equal(await store.deleteOthersForUser(20, []), 1);
  });

  await t.test("prune removes expired rows only", async () => {
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() - interval '1 minute')", ["expired", JSON.stringify(encodeSessionRow(sessionObject(30), "expired", env))]);
    const pruned = await store.prune();
    assert.equal(pruned, 1);
    assert.equal((await store.listForUser(21)).length, 1);
  });

  await t.test("encode/decode are pure and bounded to their row key", async () => {
    const sess = sessionObject(1);
    const key = sessionRowKey("pure");
    const envelope = encodeSessionRow(sess, key, env);
    assert.deepEqual(decodeSessionRow(envelope, key, { env }), { sess, legacy: false });
    assert.deepEqual(decodeSessionRow(JSON.stringify(envelope), key, { env }), { sess, legacy: false });
    assert.throws(() => decodeSessionRow({ nothing: true }, key, { env }), { code: "protected_data_unknown_format" });
    const anonymous = encodeSessionRow({ cookie: sess.cookie }, key, env);
    assert.equal("user" in anonymous, false, "an anonymous session carries no account id");
  });
});
