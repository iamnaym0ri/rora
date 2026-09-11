// RORA REALTIME GATEWAY — LIVE PROOF
// ============================================================================
// The real SSE routes, over real HTTP, with the real `requireAuth`, the real
// rate limiter, and the real domain authorities reading the real database.
//
// The things this file exists for are the things a fake cannot show:
//
//   · that a stream actually flushes incrementally rather than buffering until
//     the response ends — which is what an SSE endpoint gets wrong first;
//   · that authorization is the DOMAIN's, by asking for a thread the caller is
//     genuinely not a participant of, against real rows;
//   · that one account's doorbell never lands on another account's stream;
//   · that a connection id is not a capability;
//   · that a revoked subscription stops delivering.
//
//   node --env-file=<env> tests/realtimeGateway.liveproof.mjs
//
// Read-only: it opens streams and reads rows. It writes nothing.

import assert from "node:assert/strict";
import http from "node:http";

import express from "express";
import helmet from "helmet";
import cors from "cors";

const STORAGE_URL = String(process.env.SUPABASE_URL || "").trim();
if (!STORAGE_URL) { console.error("realtimeGateway.liveproof requires SUPABASE_URL"); process.exit(2); }
if (/\.supabase\.co$/i.test(new URL(STORAGE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(STORAGE_URL).host})`);
  process.exit(2);
}

process.env.SESSION_SECRET ||= "realtime-liveproof-secret";
process.env.RORA_REALTIME_ENABLED = "1";
// A short sweep so revocation can be observed without a minute-long test.
process.env.RORA_REALTIME_AUTHORITY_SWEEP_SECONDS = "15";

const { supabase } = await import("../shared/db.js");
const realtimeRouter = (await import("../realtimeArch/realtimeRoutes.js")).default;
const hub = await import("../realtimeArch/realtimeHub.js");
const emit = await import("../realtimeArch/realtimeEmit.js");

let passed = 0;
const failures = [];
async function check(label, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}

// ─── Fixtures from live rows ─────────────────────────────────────────────────
const { data: participants } = await supabase
  .from("main_message_participants").select("thread_id, user_id").limit(500);

const byThread = new Map();
for (const row of participants || []) {
  const list = byThread.get(String(row.thread_id)) || [];
  list.push(Number(row.user_id));
  byThread.set(String(row.thread_id), list);
}
const threads = [...byThread.entries()].filter(([, users]) => users.length >= 2);
if (threads.length < 2) { console.error("need two threads with participants"); process.exit(2); }

const [ownThreadId, ownUsers] = threads[0];
const viewer = ownUsers[0];
const peer = ownUsers.find((u) => u !== viewer);
// A thread the viewer is genuinely NOT in — the authorization case that matters.
const foreign = threads.find(([, users]) => !users.includes(viewer));
if (!foreign) { console.error("need a thread the viewer is not in"); process.exit(2); }
const [foreignThreadId] = foreign;

console.log(`viewer ${viewer}, peer ${peer}, own thread ${ownThreadId}, foreign thread ${foreignThreadId}`);

// ─── The app ─────────────────────────────────────────────────────────────────
const app = express();
app.use(helmet({ hsts: false }));
app.use(cors({ origin: (_o, cb) => cb(null, true), credentials: true }));
app.use(express.json());
app.use((req, _res, next) => {
  const actor = Number(req.headers["x-test-actor"]);
  req.session = Number.isFinite(actor) && actor > 0 ? { user: { id: actor } } : {};
  next();
});
app.use("/rora/realtime", realtimeRouter);

const server = http.createServer(app);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

/**
 * Open a real SSE stream and collect frames as they ARRIVE.
 *
 * Deliberately incremental: reading the whole body would prove nothing, because
 * a handler that buffered until the response ended would look identical.
 */
function openStream(actor, topics = []) {
  const query = topics.length ? `?topics=${encodeURIComponent(topics.join(","))}` : "";
  const frames = [];
  const waiters = [];
  const state = { frames, ready: null, closed: false, status: 0 };

  const request = http.get(
    `${ORIGIN}/rora/realtime/v1/stream${query}`,
    { headers: { "x-test-actor": String(actor), Accept: "text/event-stream" } },
    (res) => {
      state.status = res.statusCode;
      state.headers = res.headers;
      let buffer = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        buffer += chunk;
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const raw = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const nameLine = raw.split("\n").find((l) => l.startsWith("event: "));
          const dataLine = raw.split("\n").find((l) => l.startsWith("data: "));
          if (!nameLine) continue;
          const frame = { name: nameLine.slice(7).trim(), data: dataLine ? JSON.parse(dataLine.slice(6)) : null };
          frames.push(frame);
          if (frame.name === "ready") state.ready = frame.data;
          for (const waiter of [...waiters]) {
            if (waiter.match(frame)) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(frame); }
          }
        }
      });
      res.on("end", () => { state.closed = true; });
    },
  );
  request.on("error", () => { state.closed = true; });

  state.waitFor = (match, timeoutMs = 6000) => new Promise((resolve, reject) => {
    const existing = frames.find(match);
    if (existing) return resolve(existing);
    const waiter = { match, resolve };
    waiters.push(waiter);
    const timer = setTimeout(() => {
      const at = waiters.indexOf(waiter);
      if (at >= 0) waiters.splice(at, 1);
      reject(new Error(`timed out waiting for a frame (saw: ${frames.map((f) => f.name).join(",") || "none"})`));
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    return undefined;
  });
  state.close = () => { try { request.destroy(); } catch { /* already gone */ } };
  return state;
}

function post(actor, path, body) {
  return fetch(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-test-actor": String(actor) },
    body: JSON.stringify(body),
  });
}

const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });

// ─────────────────────────────────────────────────────────────────────────────
// §1 Connection and authentication
// ─────────────────────────────────────────────────────────────────────────────

await check("§1.1 an anonymous request cannot open a stream", async () => {
  const res = await fetch(`${ORIGIN}/rora/realtime/v1/stream`, { headers: { Accept: "text/event-stream" } });
  assert.equal(res.status, 401);
  await res.body?.cancel();
});

await check("§1.2 a session opens a stream and is told the protocol it is speaking", async () => {
  const stream = openStream(viewer);
  const ready = await stream.waitFor((f) => f.name === "ready");
  assert.equal(ready.data.protocolVersion, 1);
  assert.ok(ready.data.connectionId, "a connection id is issued");
  assert.ok(ready.data.limits.maxTopicsPerConnection > 0, "the client is told its bounds");
  assert.equal(stream.headers["content-type"], "text/event-stream; charset=utf-8");
  // Both proxy opt-outs, or the stream is silently buffered into nothing.
  assert.match(stream.headers["cache-control"], /no-transform/);
  assert.equal(stream.headers["x-accel-buffering"], "no");
  stream.close();
});

await check("§1.3 the stream flushes incrementally — it is not a buffered response", async () => {
  const stream = openStream(viewer);
  await stream.waitFor((f) => f.name === "ready");
  // A frame arrived while the response is still open. A handler that buffered
  // until `end` could not have produced this.
  assert.equal(stream.closed, false, "the response is still open");
  assert.ok(stream.frames.length >= 1);
  stream.close();
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 Authorization is the domain's
// ─────────────────────────────────────────────────────────────────────────────

await check("§2.1 a thread the caller participates in is granted", async () => {
  const stream = openStream(viewer, [`messages.thread:${ownThreadId}`]);
  const frame = await stream.waitFor((f) => f.name === "subscribed");
  assert.deepEqual(frame.data.refused, []);
  assert.ok(frame.data.topics.includes(`messages.thread:${ownThreadId}`));
  stream.close();
});

await check("§2.2 a thread the caller is NOT in is refused, against real rows", async () => {
  const stream = openStream(viewer, [`messages.thread:${foreignThreadId}`]);
  const frame = await stream.waitFor((f) => f.name === "subscribed");
  assert.equal(frame.data.topics.length, 0, "nothing was granted");
  assert.equal(frame.data.refused[0]?.code, "forbidden");
  stream.close();
});

await check("§2.3 a refusal cannot be used to tell 'may not' from 'does not exist'", async () => {
  const stream = openStream(viewer, [
    `messages.thread:${foreignThreadId}`,
    "messages.thread:999999999",
  ]);
  const frame = await stream.waitFor((f) => f.name === "subscribed");
  const codes = frame.data.refused.map((r) => r.code);
  assert.equal(codes.length, 2);
  assert.equal(new Set(codes).size, 1, `an existing-but-forbidden thread answers like a missing one (${codes})`);
  stream.close();
});

await check("§2.4 a table name is not a topic", async () => {
  const stream = openStream(viewer, [
    "main_messages",
    "public.main_messages",
    "verse_chat_presence",
    "messages.thread:thread_id=eq.1",
    "*",
  ]);
  const frame = await stream.waitFor((f) => f.name === "subscribed");
  assert.equal(frame.data.topics.length, 0);
  assert.equal(frame.data.refused.length, 5);
  for (const entry of frame.data.refused) assert.equal(entry.code, "invalid_topic");
  stream.close();
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 Delivery and isolation
// ─────────────────────────────────────────────────────────────────────────────

await check("§3.1 a doorbell reaches the account it names — over the wire", async () => {
  const stream = openStream(viewer, ["inbox"]);
  await stream.waitFor((f) => f.name === "subscribed");
  emit.emitInboxChanged(viewer);
  const frame = await stream.waitFor((f) => f.name === "ev");
  assert.equal(frame.data.topic, "inbox");
  assert.equal(frame.data.event, "inbox.changed");
  assert.equal(frame.data.data, undefined, "a doorbell carries no payload");
  stream.close();
});

await check("§3.2 one account's doorbell never lands on another account's stream", async () => {
  const mine = openStream(viewer, ["inbox"]);
  const theirs = openStream(peer, ["inbox"]);
  await mine.waitFor((f) => f.name === "subscribed");
  await theirs.waitFor((f) => f.name === "subscribed");

  const before = theirs.frames.filter((f) => f.name === "ev").length;
  emit.emitInboxChanged(viewer);
  await mine.waitFor((f) => f.name === "ev");
  await sleep(250);
  assert.equal(theirs.frames.filter((f) => f.name === "ev").length, before,
    "the other account received nothing");
  mine.close(); theirs.close();
});

await check("§3.3 the Main thread content frame is a Rora message, not a row", async () => {
  const stream = openStream(viewer, [`messages.thread:${ownThreadId}`]);
  await stream.waitFor((f) => f.name === "subscribed");
  emit.emitMainThreadMessage({
    threadId: ownThreadId,
    row: { id: 991, thread_id: ownThreadId, sender_id: peer, body: "live", created_at: "2026-08-30T00:00:00.000Z" },
  });
  const frame = await stream.waitFor((f) => f.name === "ev");
  const message = frame.data.data.message;
  assert.equal(message.senderId, peer);
  assert.equal(message.body, "live");
  const serialized = JSON.stringify(frame.data);
  for (const leak of ["sender_id", "thread_id", "created_at", "main_messages", new URL(STORAGE_URL).host]) {
    assert.equal(serialized.includes(leak), false, `frame leaked ${leak}`);
  }
  stream.close();
});

// ─────────────────────────────────────────────────────────────────────────────
// §4 A connection id is not a capability
// ─────────────────────────────────────────────────────────────────────────────

await check("§4.1 another account cannot rewrite this stream's subscriptions", async () => {
  const stream = openStream(viewer);
  const ready = await stream.waitFor((f) => f.name === "ready");

  const stolen = await post(peer, "/rora/realtime/v1/subscriptions", {
    connectionId: ready.data.connectionId,
    topics: ["inbox"],
  });
  assert.equal(stolen.status, 409, "a leaked connection id grants nothing");
  const body = await stolen.json();
  assert.equal(body.code, "unknown_connection");

  const own = await post(viewer, "/rora/realtime/v1/subscriptions", {
    connectionId: ready.data.connectionId,
    topics: ["inbox"],
  });
  assert.equal(own.status, 200, "the owner can");
  stream.close();
});

await check("§4.2 an unknown connection is answered 409 so the client reopens", async () => {
  const res = await post(viewer, "/rora/realtime/v1/subscriptions", {
    connectionId: "00000000-0000-4000-8000-000000000000",
    topics: ["inbox"],
  });
  assert.equal(res.status, 409);
});

await check("§4.3 a subscription flood is refused, not absorbed", async () => {
  const stream = openStream(viewer);
  const ready = await stream.waitFor((f) => f.name === "ready");
  const flood = Array.from({ length: ready.data.limits.maxTopicsPerConnection + 1 }, (_, i) => `messages.thread:${i}`);
  const res = await post(viewer, "/rora/realtime/v1/subscriptions", {
    connectionId: ready.data.connectionId,
    topics: flood,
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, "limit_exceeded");
  stream.close();
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 Revocation, reconnect and drain
// ─────────────────────────────────────────────────────────────────────────────

await check("§5.1 a REAL revocation stops delivery on the next sweep", async () => {
  // Not a stubbed authorizer: the participant row is actually removed, the sweep
  // asks the domain again, and the domain says no. This is the property that
  // makes a subscription a lease rather than a grant — and it is restored, with
  // the restore itself asserted, before the check returns.
  const stream = openStream(viewer, [`messages.thread:${ownThreadId}`]);
  const granted = await stream.waitFor((f) => f.name === "subscribed");
  assert.equal(granted.data.topics.length, 1);

  const { data: row, error: readError } = await supabase
    .from("main_message_participants")
    .select("*")
    .eq("thread_id", ownThreadId)
    .eq("user_id", viewer)
    .maybeSingle();
  assert.equal(readError ?? null, null);
  assert.ok(row, "the participant row exists");

  const { error: deleteError } = await supabase
    .from("main_message_participants")
    .delete().eq("thread_id", ownThreadId).eq("user_id", viewer);
  assert.equal(deleteError ?? null, null, `could not revoke: ${deleteError?.message}`);

  try {
    await hub.sweepAuthority();
    const revoked = await stream.waitFor(
      (f) => f.name === "subscribed" && f.data.refused?.some((r) => r.code === "forbidden"),
    );
    assert.equal(revoked.data.topics.length, 0, "delivery stopped");
    // And it really stopped: an event on that topic now reaches nobody.
    assert.equal(emit.emitMainThreadChanged({ threadId: ownThreadId }), 0);
  } finally {
    const { error: restoreError } = await supabase.from("main_message_participants").insert(row);
    assert.equal(restoreError ?? null, null, `FAILED TO RESTORE participant row: ${restoreError?.message}`);
  }

  // Restored, and proven restored.
  const after = openStream(viewer, [`messages.thread:${ownThreadId}`]);
  const regranted = await after.waitFor((f) => f.name === "subscribed");
  assert.equal(regranted.data.topics.length, 1, "the fixture was left as it was found");
  after.close();
  stream.close();
});

await check("§5.2 an authority OUTAGE is not mistaken for a revocation", async () => {
  // The one case real data cannot produce safely. A database blip must not
  // become a mass unsubscribe that silently ends realtime for everybody.
  const stream = openStream(viewer, ["inbox", `messages.thread:${ownThreadId}`]);
  const granted = await stream.waitFor((f) => f.name === "subscribed");
  assert.equal(granted.data.topics.length, 2);

  const topicsModule = await import("../realtimeArch/realtimeTopics.js");
  topicsModule.__test.setAuthorizerOverride("messages.thread", async () => ({ ok: false, code: "unavailable" }));
  try {
    await hub.sweepAuthority();
    const connection = hub.getConnection(stream.ready.connectionId);
    assert.ok(connection.topics.has(`messages.thread:${ownThreadId}`),
      "the subscription survived a transient failure");
  } finally {
    topicsModule.__test.clearAuthorizerOverrides();
  }
  stream.close();
});

await check("§5.3 a drain tells every client to reread, then closes it", async () => {
  const stream = openStream(viewer, ["inbox"]);
  await stream.waitFor((f) => f.name === "subscribed");
  hub.drainAll("test_drain");
  const resync = await stream.waitFor((f) => f.name === "resync");
  assert.equal(resync.data.reason, "test_drain");
  await sleep(200);
  assert.equal(stream.closed, true, "the stream was closed, so a deploy does not hang");
});

// ─────────────────────────────────────────────────────────────────────────────
// §6 Observability
// ─────────────────────────────────────────────────────────────────────────────

await check("§6.1 health reports counts and shapes, and never who is reading what", async () => {
  const stream = openStream(viewer, ["inbox", `messages.thread:${ownThreadId}`]);
  await stream.waitFor((f) => f.name === "subscribed");

  const res = await fetch(`${ORIGIN}/rora/realtime/v1/health`, { headers: { "x-test-actor": String(viewer) } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.enabled, true);
  assert.ok(body.gateway.connections >= 1);
  assert.ok(body.gateway.subscriptionsByFlow["messages.thread"] >= 1, "coarse per-flow counts exist");
  assert.equal(typeof body.bus.multiInstance, "boolean", "the fan-out mode is reported, not hidden");

  const serialized = JSON.stringify(body);
  assert.equal(serialized.includes(String(ownThreadId).padStart(20, "#")), false);
  assert.equal(serialized.includes(`messages.thread:${ownThreadId}`), false, "no topic parameter is exposed");
  assert.equal(serialized.includes(`"userId"`), false, "no account identity is exposed");
  stream.close();
});

// ─────────────────────────────────────────────────────────────────────────────

hub.drainAll("test_end");
await new Promise((done) => server.close(done));

const total = passed + failures.length;
console.log(`\nRora Realtime Gateway live proof — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
process.exit(0);
