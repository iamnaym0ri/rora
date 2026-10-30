// RORA REALTIME GATEWAY — A SIGNED-OUT SESSION STOPS RECEIVING
// ============================================================================
// Signing out deleted the session row, but the session's realtime stream — one
// request that never returns to the store — kept delivering (8B production:
// still registered 18.9 s after sign-out). Worse, closing such a stream let
// express-session write the stream's stale session back, re-creating the
// session the sign-out had just deleted.
//
// Proved over real HTTP with the real express-session stack (MemoryStore has
// the same whole-blob write as the protected store), the real `sessionTimeout`
// (which makes every request a session write), the real SSE route, the real
// logout and account-session routes, and the real session model:
//
//   (a) signing out closes that session's streams — and only those;
//   (b) account-wide revocation closes every stream of the account, keeping
//       the caller's own when the flow keeps the caller's session;
//   (c) the heartbeat closes a stream whose session vanished with no signal;
//   (d) a stream registering, or a subscription change landing, while the
//       session signs out does not survive it, and the signed-out cookie
//       cannot open a new stream;
//   (e) another instance's sign-out arrives over the bus, which carries
//       opaque tags and never a session id.
//
// Doubled: `requireAuth` and the deletion-lifecycle read (both need a
// database; neither is under test — the double keeps the one rule this file
// relies on, no session user, no stream), the owner-facing store operations
// (their SQL is proved in protectedSessionStore.pgproof.mjs), and ioredis.
//
//   node --experimental-test-module-mocks --test tests/realtimeSessionRevocation.test.mjs

import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, mock, test } from "node:test";

import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";

// Forced, never defaulted: these routes write through whatever database the
// environment names (sign-out-everywhere detaches push devices), so an
// exported real SUPABASE_URL must never reach them.
process.env.SUPABASE_URL = "http://realtime-session-tests.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "realtime-session-tests-not-a-real-key";
process.env.SESSION_SECRET = "realtime-session-tests-secret";
process.env.RORA_REALTIME_ENABLED = "1";
// The floor. The backstop case waits out one interval.
process.env.RORA_REALTIME_HEARTBEAT_SECONDS = "5";
delete process.env.REDIS_URL;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(resolve(ROOT, relative), "utf8");

// ─── Doubles ─────────────────────────────────────────────────────────────────

// A hold parks the NEXT authorization at the point where its request has
// already loaded its session — which is how the races in (d) are staged.
const holds = [];
function holdNextAuth() {
  const hold = {};
  hold.entered = new Promise((done) => { hold.signalEntered = done; });
  hold.released = new Promise((done) => { hold.release = done; });
  holds.push(hold);
  return hold;
}
mock.module("../middlewares/requireAuth.js", {
  defaultExport: async function requireAuthDouble(req, res, next) {
    const hold = holds.shift();
    if (hold) { hold.signalEntered(); await hold.released; }
    const user = req.session?.user;
    if (!user?.id) return res.status(401).json({ code: "unauthorized" });
    req.user = user;
    return next();
  },
});
mock.module("../roraArch/models/lifecycleVisibility.js", {
  namedExports: {
    getAccountLifecycle: async () => null,
    hiddenSubjectIds: async () => new Set(),
    filterLifecycleContent: async (items) => items || [],
  },
});

const redisClients = [];
class FakeRedis {
  constructor() { this.handlers = {}; this.channels = new Set(); this.published = []; redisClients.push(this); }
  on(event, handler) { (this.handlers[event] ||= []).push(handler); return this; }
  async connect() { for (const handler of this.handlers.ready || []) handler(); }
  async subscribe(channel) { this.channels.add(channel); }
  async publish(channel, message) { this.published.push({ channel, message }); return 1; }
  async quit() {}
  deliver(channel, message) { for (const handler of this.handlers.message || []) handler(channel, message); }
}
mock.module("ioredis", { defaultExport: FakeRedis });

const { default: sessionTimeout } = await import("../middlewares/sessionTimeout.js");
const { default: mainRouter } = await import("../roraArch/mainController.js");
const { default: realtimeRouter } = await import("../realtimeArch/realtimeRoutes.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const bus = await import("../realtimeArch/realtimeBus.js");
const { endAccountStreams, streamSessionTag } = await import("../realtimeArch/realtimeSessions.js");
const sessionModel = await import("../roraArch/models/sessionModel.js");
const { registerProtectedSessionStore, sessionRowKey } = await import("../roraArch/services/protectedSessionStore.js");

// ─── The app ─────────────────────────────────────────────────────────────────

const store = new session.MemoryStore();
const stored = (sid) => Object.hasOwn(store.sessions, sid);
const storedUserId = (sid) => Number(JSON.parse(store.sessions[sid]).user?.id);

// The owner-facing operations the session model calls, with the protected
// store's semantics (a session named by raw id OR stored key, scoped to its
// account) over the MemoryStore the app really uses.
const matches = (sid, refs) => refs.some((ref) => ref === sid || ref === sessionRowKey(sid));
registerProtectedSessionStore({
  async deleteForUser(userId, sidOrKey) {
    for (const sid of Object.keys(store.sessions)) {
      if (storedUserId(sid) === Number(userId) && matches(sid, [String(sidOrKey)])) { delete store.sessions[sid]; return true; }
    }
    return false;
  },
  async deleteOthersForUser(userId, keep = []) {
    let removed = 0;
    for (const sid of Object.keys(store.sessions)) {
      if (storedUserId(sid) !== Number(userId) || matches(sid, keep.map(String))) continue;
      delete store.sessions[sid];
      removed += 1;
    }
    return removed;
  },
});

const app = express();
app.use(cookieParser());
app.use(session({
  secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false, rolling: true, store,
  cookie: { httpOnly: true, secure: false, sameSite: "lax", maxAge: 60_000 },
}));
app.use(express.json());
app.use(sessionTimeout);
// Sign-in itself is not under test; this is the session it leaves behind.
app.post("/test/sign-in", (req, res) => { req.session.user = { id: Number(req.body.userId) }; res.json({ ok: true }); });
app.use("/rora/main", mainRouter);
app.use("/rora/realtime", realtimeRouter);

let server;
let base;
const openStreams = new Set();
before(async () => {
  server = http.createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  for (const stream of openStreams) stream.abort();
  hub.__test.reset();
  await bus.stopRealtimeBus();
  await new Promise((done) => server.close(done));
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function within(promise, ms, label = "condition") {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms waiting for ${label}`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** A browser (or phone) signed in as `userId`: its own cookie, its own session. */
async function signIn(userId) {
  const res = await fetch(`${base}/test/sign-in`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId }),
  });
  assert.equal(res.status, 200);
  const cookie = res.headers.getSetCookie().map((line) => line.split(";")[0]).find((pair) => pair.startsWith("connect.sid="));
  assert.ok(cookie, "sign-in set a session cookie");
  const signed = decodeURIComponent(cookie.slice("connect.sid=".length));
  return { userId, cookie, sid: signed.slice(2, signed.lastIndexOf(".")) };
}

async function call(device, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { cookie: device.cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body: json };
}

/** A real SSE stream, read frame by frame as it arrives. */
function openStream(device, topics = []) {
  const query = topics.length ? `?topics=${encodeURIComponent(topics.join(","))}` : "";
  const frames = [];
  const waiters = [];
  const stream = { frames, status: 0, done: false };
  stream.ended = new Promise((done) => { stream.markEnded = done; });
  const finish = () => {
    if (stream.done) return;
    stream.done = true;
    openStreams.delete(stream);
    stream.markEnded();
    for (const waiter of waiters.splice(0)) waiter(null);
  };
  stream.waitFor = (match) => new Promise((done) => {
    const seen = frames.find(match);
    if (seen || stream.done) return done(seen || null);
    waiters.push((frame) => done(frame));
    waiters.at(-1).match = match;
  });
  const request = http.get(`${base}/rora/realtime/v1/stream${query}`, {
    headers: { cookie: device.cookie, accept: "text/event-stream" },
  }, (res) => {
    stream.status = res.statusCode;
    let buffer = "";
    res.setEncoding("utf8");
    res.on("data", (chunk) => {
      buffer += chunk;
      let boundary;
      while ((boundary = buffer.indexOf("\n\n")) >= 0) {
        const raw = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const name = raw.split("\n").find((line) => line.startsWith("event: "))?.slice(7).trim();
        const data = raw.split("\n").find((line) => line.startsWith("data: "))?.slice(6);
        if (!name) continue;
        const frame = { name, data: data ? JSON.parse(data) : null };
        frames.push(frame);
        for (const waiter of [...waiters]) {
          if (waiter.match(frame)) { waiters.splice(waiters.indexOf(waiter), 1); waiter(frame); }
        }
      }
    });
    res.on("end", finish);
    res.on("close", finish);
  });
  request.on("error", finish);
  stream.abort = () => { request.destroy(); finish(); };
  stream.ready = stream.waitFor((frame) => frame.name === "ready").then((frame) => frame?.data ?? null);
  openStreams.add(stream);
  return stream;
}

async function allReady(...streams) {
  const readies = await within(Promise.all(streams.map((s) => s.ready)), 3000, "every stream to be ready");
  readies.forEach((ready, at) => assert.ok(ready, `stream ${at} was refused (status ${streams[at].status})`));
  return readies;
}

function liveConnections(userId) {
  let count = 0;
  for (const connection of hub.__test.connections.values()) if (Number(connection.userId) === Number(userId)) count += 1;
  return count;
}

async function assertRefused(device, label) {
  const again = openStream(device);
  await within(again.ended, 3000, `${label} to be refused`);
  assert.equal(again.status, 401, `${label}: a new stream on the ended session is refused`);
}

// ─── (a) Sign-out ────────────────────────────────────────────────────────────

test("(a) signing out closes that session's streams at once, and no other session's", async () => {
  const browser = await signIn(11);
  const phone = await signIn(11);   // the same account, another device
  const someoneElse = await signIn(22);
  const tabA = openStream(browser, ["inbox"]);
  const tabB = openStream(browser, ["inbox"]);
  const phoneStream = openStream(phone, ["inbox"]);
  const otherStream = openStream(someoneElse, ["inbox"]);
  await allReady(tabA, tabB, phoneStream, otherStream);
  await within(Promise.all([tabA, tabB, phoneStream, otherStream].map((s) => s.waitFor((f) => f.name === "subscribed"))), 3000, "subscriptions");

  // Timed from when the streams END, not from the answer: the handler ends the
  // session's streams first, then awaits the bounded push detach (which, in this
  // harness, reaches an unreachable database), so the answer's own latency varied
  // and made this flaky (#217). The property is the closure's promptness.
  const startedAt = Date.now();
  const closedAt = Promise.all([tabA.ended, tabB.ended]).then(() => Date.now());
  const out = await call(browser, "POST", "/rora/main/logout");
  assert.equal(out.status, 200);
  await within(Promise.all([tabA.ended, tabB.ended]), 1000, "both tabs of the signed-out session to close");
  assert.ok((await closedAt) - startedAt < 1000, "promptly, not at the next heartbeat");

  await pause(100);
  assert.equal(phoneStream.done, false, "the same account's phone stays connected");
  assert.equal(otherStream.done, false, "another account stays connected");
  assert.equal(liveConnections(11), 1);
  assert.equal(liveConnections(22), 1);

  // The phone still receives — and what it receives is still content-free.
  hub.publishLocal({ topic: "inbox", event: "inbox.changed", audienceUserId: 11 });
  const doorbell = await within(phoneStream.waitFor((f) => f.name === "ev"), 1000, "the phone's doorbell");
  assert.deepEqual(Object.keys(doorbell.data).sort(), ["at", "event", "topic"]);
  assert.equal(otherStream.frames.some((f) => f.name === "ev"), false);

  assert.equal(stored(browser.sid), false, "closing the streams did not write the signed-out session back");
  assert.equal(stored(phone.sid), true);
  await assertRefused(browser, "a reconnect after sign-out");

  phoneStream.abort();
  otherStream.abort();
});

test("(a) a stream's session tag never reaches a frame, the snapshot or the health view", async () => {
  const device = await signIn(16);
  const stream = openStream(device);
  const [ready] = await allReady(stream);
  const tag = streamSessionTag(device.sid);
  assert.equal(hub.getConnection(ready.connectionId).sessionTag, tag, "the hub knows the stream's session");
  assert.notEqual(tag, device.sid);
  assert.notEqual(tag, sessionRowKey(device.sid), "and by a tag, not by the stored key or the id");

  const health = await call(device, "GET", "/rora/realtime/v1/health");
  const surfaces = JSON.stringify([stream.frames, hub.realtimeSnapshot(), health.body]);
  for (const secret of [tag, device.sid, sessionRowKey(device.sid)]) {
    assert.equal(surfaces.includes(secret), false);
  }
  stream.abort();
});

// ─── (b) Account-wide revocation ─────────────────────────────────────────────

test("(b) signing out every other device keeps this session's streams and closes the rest of the account's", async () => {
  const here = await signIn(12);
  const phone = await signIn(12);
  const tablet = await signIn(12);
  const someoneElse = await signIn(23);
  const hereStream = openStream(here);
  const phoneStream = openStream(phone);
  const tabletStream = openStream(tablet);
  const otherStream = openStream(someoneElse);
  await allReady(hereStream, phoneStream, tabletStream, otherStream);

  const request = call(here, "POST", "/rora/main/account/sessions/revoke-others");
  await within(Promise.all([phoneStream.ended, tabletStream.ended]), 1000, "the revoked devices' streams to close");
  const out = await request;
  assert.equal(out.status, 200);
  assert.equal(out.body?.revoked, 2);

  await pause(100);
  assert.equal(hereStream.done, false, "the session doing the revoking keeps its stream");
  assert.equal(otherStream.done, false);
  assert.deepEqual([stored(here.sid), stored(phone.sid), stored(tablet.sid)], [true, false, false]);
  await assertRefused(phone, "a revoked device's reconnect");

  hereStream.abort();
  otherStream.abort();
});

test("(b) ending one other device closes only that device's streams, named by stored key or by id", async () => {
  const here = await signIn(13);
  const phone = await signIn(13);
  const tablet = await signIn(13);
  const hereStream = openStream(here);
  const phoneStream = openStream(phone);
  const tabletStream = openStream(tablet);
  await allReady(hereStream, phoneStream, tabletStream);

  // The settings list names a session by its stored key.
  const byKey = await call(here, "DELETE", `/rora/main/account/sessions/${encodeURIComponent(sessionRowKey(phone.sid))}`);
  assert.equal(byKey.status, 200);
  await within(phoneStream.ended, 1000, "the revoked phone's stream to close");
  await pause(100);
  assert.equal(tabletStream.done, false);
  assert.equal(hereStream.done, false);

  // The store also accepts the raw id; so does the realtime close.
  const byId = await call(here, "DELETE", `/rora/main/account/sessions/${encodeURIComponent(tablet.sid)}`);
  assert.equal(byId.status, 200);
  await within(tabletStream.ended, 1000, "the revoked tablet's stream to close");
  await pause(100);
  assert.equal(hereStream.done, false);

  // Another account's session cannot be ended from here, and nothing closes.
  const intruder = await signIn(26);
  const intruderStream = openStream(intruder);
  await allReady(intruderStream);
  const refused = await call(here, "DELETE", `/rora/main/account/sessions/${encodeURIComponent(sessionRowKey(intruder.sid))}`);
  assert.equal(refused.status, 404);
  await pause(100);
  assert.equal(intruderStream.done, false);

  hereStream.abort();
  intruderStream.abort();
});

test("(b) a revocation that keeps no session (password reset, deactivation, purge) closes every stream of the account", async () => {
  const one = await signIn(14);
  const two = await signIn(14);
  const someoneElse = await signIn(24);
  const oneStream = openStream(one);
  const twoStream = openStream(two);
  const otherStream = openStream(someoneElse);
  await allReady(oneStream, twoStream, otherStream);

  // What confirmPasswordReset, requestDeactivation and purgeAccount call.
  assert.equal(await sessionModel.deleteOtherSessionsForUser(14, []), 2);
  await within(Promise.all([oneStream.ended, twoStream.ended]), 1000, "every stream of the account to close");
  await pause(100);
  assert.equal(otherStream.done, false);
  otherStream.abort();
});

test("(b) a moderation revocation closes every stream of the account, right after the rows are deleted", async () => {
  const one = await signIn(15);
  const two = await signIn(15);
  const someoneElse = await signIn(25);
  const oneStream = openStream(one);
  const twoStream = openStream(two);
  const otherStream = openStream(someoneElse);
  await allReady(oneStream, twoStream, otherStream);

  endAccountStreams({ userId: "15" }); // route params arrive as strings
  await within(Promise.all([oneStream.ended, twoStream.ended]), 1000, "every stream of the moderated account to close");
  await pause(100);
  assert.equal(otherStream.done, false);
  otherStream.abort();

  // Both paths that run `revoke_user_sessions` (ban and suspend; the control
  // plane's restriction) close the streams only once the RPC has succeeded.
  for (const [file, start] of [
    ["moderationArch/privilege/privilegeRouter.js", "async function revokeMainUserSessions"],
    ["controlPlaneArch/adapters/usersAdapter.js", "async function revokeSessions"],
  ]) {
    const source = read(file);
    const section = source.slice(source.indexOf(start), source.indexOf("\n}\n", source.indexOf(start)));
    const rpc = section.indexOf('rpc("revoke_user_sessions"');
    const thrown = section.indexOf("if (error) throw error;");
    const closes = section.indexOf("endAccountStreams({ userId })");
    assert.ok(rpc > 0 && thrown > rpc && closes > thrown, `${file}: streams close after a successful revocation`);
  }
});

// ─── (c) The heartbeat backstop ──────────────────────────────────────────────

test("(c) the heartbeat closes a stream whose session vanished with no signal, and fails closed", { timeout: 20_000 }, async () => {
  const gone = await signIn(17);
  const fine = await signIn(17);
  const unreadable = await signIn(17);
  const goneStream = openStream(gone);
  const fineStream = openStream(fine);
  const unreadableStream = openStream(unreadable);
  await allReady(goneStream, fineStream, unreadableStream);

  // No sign-out route, no session model, no realtime call: the row simply
  // disappears, as it does for a revocation made by a process that holds no
  // streams, or when the signal's bus hop is lost.
  await new Promise((done, fail) => store.destroy(gone.sid, (error) => (error ? fail(error) : done())));
  // And one stream's store read starts failing.
  const realGet = store.get.bind(store);
  store.get = (sid, callback) => (sid === unreadable.sid ? callback(new Error("store unavailable")) : realGet(sid, callback));
  try {
    await pause(500);
    assert.equal(goneStream.done, false, "nothing told it");

    await within(goneStream.ended, 8000, "the heartbeat to close the orphaned stream");
    await within(unreadableStream.ended, 3000, "a store failure to close the stream, not keep it");
    await within(fineStream.waitFor((f) => f.name === "hb"), 3000, "a heartbeat on the stream whose session holds");
    assert.equal(fineStream.done, false);
    assert.equal(stored(gone.sid), false, "and the orphaned stream's close wrote nothing back");
  } finally {
    store.get = realGet;
    fineStream.abort();
  }
});

// ─── (d) Races with sign-out ─────────────────────────────────────────────────

test("(d) a stream that registers while its session signs out does not outlive it", async () => {
  const device = await signIn(31);
  const hold = holdNextAuth();
  const stream = openStream(device);
  await within(hold.entered, 2000, "the stream to load its session");

  // The sign-out finds no stream to close: this one is not registered yet.
  assert.equal((await call(device, "POST", "/rora/main/logout")).status, 200);
  hold.release(); // authorization finishes on the session copy it loaded

  await within(stream.ended, 2000, "the late stream to close on its own check");
  assert.equal(stream.status, 200);
  assert.equal(stream.frames.some((f) => f.name === "ready"), false, "it was never told it was connected");
  assert.equal(liveConnections(31), 0);
  assert.equal(stored(device.sid), false, "and closing it wrote nothing back");
  await assertRefused(device, "a reconnect after sign-out");
});

test("(d) a subscription change racing sign-out cannot reach the closed stream; a reconnect is refused", async () => {
  const device = await signIn(32);
  const stream = openStream(device);
  const [ready] = await allReady(stream);

  const hold = holdNextAuth();
  const change = call(device, "POST", "/rora/realtime/v1/subscriptions", { connectionId: ready.connectionId, topics: ["inbox"] });
  await within(hold.entered, 2000, "the subscription change to load its session");
  assert.equal((await call(device, "POST", "/rora/main/logout")).status, 200);
  await within(stream.ended, 1000, "the stream to close");

  // While that request is still in flight, the signed-out cookie gets no stream.
  await assertRefused(device, "a reconnect during the racing request");

  hold.release();
  const result = await change;
  assert.equal(result.status, 409, "the stream it names is gone");
  assert.equal(result.body?.code, "unknown_connection");
  assert.equal(liveConnections(32), 0);
  // What the racing request's own end-of-request write may do to the session
  // row is the session store's rule, not the gateway's: the protected store
  // refuses to re-create a deleted session (protectedSessionStore.pgproof.mjs).
});

// ─── (e) Across instances ────────────────────────────────────────────────────

test("(e) another instance's sign-out closes that session's streams here; the bus carries tags, never an id", async () => {
  process.env.REDIS_URL = "redis://realtime-session-tests.invalid:6379";
  try { await bus.startRealtimeBus(); } finally { delete process.env.REDIS_URL; }
  const [publisher, subscriber] = redisClients.slice(-2);
  assert.ok(subscriber.channels.has("rora:realtime:v1"));
  assert.equal(bus.realtimeBusSnapshot().multiInstance, true);

  const first = await signIn(18);
  const second = await signIn(18);
  const firstStream = openStream(first);
  const secondStream = openStream(second);
  await allReady(firstStream, secondStream);

  // Malformed control messages close nothing.
  for (const malformed of [
    { from: "another-instance", kind: "sessions.ended", userId: 18, sessionTags: null },
    { from: "another-instance", kind: "sessions.ended", userId: 18, keepTags: [] },
    { from: "another-instance", kind: "sessions.ended", userId: "not-an-id", sessionTags: null, keepTags: [] },
  ]) subscriber.deliver("rora:realtime:v1", JSON.stringify(malformed));
  await pause(100);
  assert.equal(liveConnections(18), 2);

  // The first session signed out on another instance.
  subscriber.deliver("rora:realtime:v1", JSON.stringify({
    from: "another-instance", kind: "sessions.ended", userId: 18, sessionTags: [streamSessionTag(first.sid)], keepTags: [],
  }));
  await within(firstStream.ended, 1000, "the other instance's sign-out to close this instance's stream");
  await pause(100);
  assert.equal(secondStream.done, false);

  // This instance's sign-out is published for the others — as tags only.
  publisher.published.length = 0;
  assert.equal((await call(second, "POST", "/rora/main/logout")).status, 200);
  await within(secondStream.ended, 1000, "this instance's own stream to close");
  assert.equal(publisher.published.length, 1);
  const { channel, message } = publisher.published[0];
  assert.equal(channel, "rora:realtime:v1");
  const sent = JSON.parse(message);
  assert.equal(sent.kind, "sessions.ended");
  assert.equal(sent.userId, 18);
  assert.ok(sent.sessionTags.includes(streamSessionTag(second.sid)));
  for (const secret of [second.sid, sessionRowKey(second.sid), second.cookie.split("=")[1]]) {
    assert.equal(message.includes(secret), false, "no session id, stored key or cookie on the bus");
  }

  await bus.stopRealtimeBus();
});

// ─── The hub's own rules ─────────────────────────────────────────────────────

test("the hub closes by session only within the named account, and never on a malformed request", () => {
  hub.__test.reset();
  const open = (userId, sessionTag) => hub.openConnection({ userId, sessionTag, write: () => true, close: () => {} }).connection.id;
  const mine = open(41, "tag-a");
  const untagged = open(41, null);
  const theirs = open(42, "tag-a");

  assert.equal(hub.closeSessionConnections({ userId: 41, sessionTags: undefined }), 0);
  assert.equal(hub.closeSessionConnections({ userId: 41, sessionTags: null, keepTags: null }), 0);
  assert.equal(hub.closeSessionConnections({ userId: "x", sessionTags: null, keepTags: [] }), 0);
  assert.equal(hub.__test.connections.size, 3);

  assert.equal(hub.closeSessionConnections({ userId: 41, sessionTags: ["tag-a"] }), 1);
  assert.equal(hub.getConnection(mine), null);
  assert.ok(hub.getConnection(theirs), "the same tag on another account's stream is untouched");
  assert.ok(hub.getConnection(untagged), "an untagged stream is not attributed to any session");

  assert.equal(hub.closeSessionConnections({ userId: 41, sessionTags: null, keepTags: ["tag-b"] }), 1);
  assert.equal(hub.getConnection(untagged), null, "but it ends with the account");
  assert.ok(hub.getConnection(theirs));
  hub.__test.reset();
});

test("the stream's session is unset, not destroyed, when the stream lets go of it", () => {
  // `delete req.session` keeps the stored session only under express-session's
  // default `unset: "keep"`. Under "destroy" every stream would sign its
  // session out when it closed.
  const server = read("server.js");
  const config = server.slice(server.indexOf("const sessionConfig = {"), server.indexOf("};", server.indexOf("const sessionConfig = {")));
  assert.equal(/\bunset\s*:/.test(config), false);
  assert.match(read("realtimeArch/realtimeRoutes.js"), /delete req\.session;/);
});
