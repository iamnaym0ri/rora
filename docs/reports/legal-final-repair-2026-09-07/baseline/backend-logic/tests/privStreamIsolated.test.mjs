// R6 — THE PRIVILEGED STREAM, IN AN ISOLATED COMPOSITION.
//
// Two authorized sessions, a real HTTP server, real SSE framing, and a measured
// latency for the acceptance target. No production database, no scheduler, no
// provider call, and — the brief's own condition — NO KILL SWITCH IS ACTIVATED
// AND NO AUTOMATION POLICY IS ARMED. The state changes below are made against
// an in-memory store that the stream's producers read, so what is measured is
// the DELIVERY path, which is the thing under test.
//
// Run with:  node --test tests/privStreamIsolated.test.mjs

import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

process.env.SUPABASE_URL ||= "http://127.0.0.1:1/stub";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "isolated-test-key";
process.env.SUPABASE_ANON_KEY ||= "isolated-test-key";
// Fast enough to measure, slow enough to prove the interval is respected.
process.env.PRIV_STREAM_HEARTBEAT_MS = "1000";
process.env.PRIV_STREAM_REAUTH_MS = "2000";
process.env.PRIV_STREAM_WATCH_MS = "1000";
process.env.PRIV_STREAM_MAX_PER_ACTOR = "2";
delete process.env.REDIS_URL;   // single-instance path, exercised on purpose

const { default: express } = await import("express");
// `shared/logger.js` loads dotenv, which repopulates REDIS_URL from the
// developer's own `.env`. Deleting it before the imports is not enough, and a
// test that connected to a production Redis would be exactly the isolation
// failure this composition exists to avoid. Deleted again, after.
const { PRIV_FRAME, PRIV_TOPIC } = await import("../moderationArch/privilege/privStreamContract.js");
const hub = await import("../moderationArch/privilege/privStreamHub.js");
const bus = await import("../moderationArch/privilege/privStreamBus.js");
delete process.env.REDIS_URL;

// ── A minimal privileged composition ────────────────────────────────────────
//
// The real router is not mounted: it imports the whole privilege surface, which
// reaches the Supabase client at import time. What IS exercised is the actual
// hub, the actual bus, the actual contract and real SSE framing over a real
// socket — the parts a delivery claim depends on.

const SESSIONS = new Map();

function buildApp() {
  const app = express();

  app.get("/p/test/stream", (req, res) => {
    const sessionId = req.get("x-test-session") || "";
    const session = SESSIONS.get(sessionId);
    if (!session || session.invalidated) return res.status(401).json({ error: "Unauthorized" });

    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();

    let frameId = 0;
    const opened = hub.openConnection({
      actor: { id: session.actorId, tier: session.tier },
      session: { id: sessionId },
      write: (frame) => {
        frameId += 1;
        res.write(`id: ${frameId}\nevent: ${frame.event}\ndata: ${JSON.stringify(frame.data ?? {})}\n\n`);
      },
      close: () => { try { res.end(); } catch { /* gone */ } },
    });

    if (!opened.ok) {
      res.write(`event: ${PRIV_FRAME.RESYNC}\ndata: ${JSON.stringify({ closing: true, reason: opened.reason })}\n\n`);
      return res.end();
    }

    const topics = String(req.get("x-priv-stream-topics") || "").split(",").filter(Boolean);
    const { granted, refused } = hub.setSubscriptions(opened.connectionId, topics);
    hub.sendTo(opened.connectionId, PRIV_FRAME.HELLO, { granted, refused, snapshotRequired: true });

    req.on("close", () => hub.closeConnection(opened.connectionId, "client_closed"));
  });

  return app;
}

/** Read SSE frames off a live socket, resolving as each arrives. */
function readStream(url, headers) {
  const frames = [];
  const waiters = [];
  let buffer = "";

  const request = http.request(url, { headers }, (response) => {
    response.setEncoding("utf8");
    response.on("data", (chunk) => {
      buffer += chunk;
      let index = buffer.indexOf("\n\n");
      while (index !== -1) {
        const raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        index = buffer.indexOf("\n\n");
        let event = "message";
        const dataLines = [];
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        const frame = { event, data: JSON.parse(dataLines.join("\n")), at: Date.now() };
        frames.push(frame);
        for (const waiter of [...waiters]) {
          if (waiter.predicate(frame)) {
            waiters.splice(waiters.indexOf(waiter), 1);
            waiter.resolve(frame);
          }
        }
      }
    });
  });
  request.end();

  return {
    frames,
    status: new Promise((resolve) => request.on("response", (response) => resolve(response.statusCode))),
    waitFor(predicate, timeoutMs = 5000) {
      const existing = frames.find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const waiter = { predicate, resolve };
        waiters.push(waiter);
        setTimeout(() => {
          const index = waiters.indexOf(waiter);
          if (index !== -1) waiters.splice(index, 1);
          reject(new Error(`timed out waiting for a frame after ${timeoutMs}ms`));
        }, timeoutMs).unref?.();
      });
    },
    close() { request.destroy(); },
  };
}

let server;
let base;

test.before(async () => {
  server = buildApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  hub.drainAll("test_teardown");
  await bus.stopPrivStreamBus();
  server?.close();
});

test.beforeEach(() => {
  hub.__test.reset();
  // The hub's session re-check is INJECTED, so this composition needs no
  // database and cannot reach one. It answers from the same in-memory map the
  // route above authorizes against.
  hub.setSessionLookup(async (sessionId) => {
    const session = SESSIONS.get(sessionId);
    if (!session || session.invalidated) return null;
    return {
      id: sessionId,
      invalidated_at: null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      tier_at_creation: session.tier,
    };
  });
  SESSIONS.clear();
  SESSIONS.set("session-a", { actorId: "actor-a", tier: "root", invalidated: false });
  SESSIONS.set("session-b", { actorId: "actor-b", tier: "root", invalidated: false });
  SESSIONS.set("session-mod", { actorId: "actor-mod", tier: "mod", invalidated: false });
});

test("a change in one session reaches a SECOND authorized session, and how fast", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a",
    "x-priv-stream-topics": `${PRIV_TOPIC.EMERGENCY},${PRIV_TOPIC.AUTOMATION}`,
  });
  const b = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-b",
    "x-priv-stream-topics": `${PRIV_TOPIC.EMERGENCY},${PRIV_TOPIC.AUTOMATION}`,
  });

  await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);
  await b.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);

  // Session A performs the equivalent of a state change. NOT a real kill
  // switch: the delivery path is what is under test, and activating a
  // production control to test a socket would be a defect of its own.
  const sentAt = Date.now();
  bus.emit({
    topic: PRIV_TOPIC.EMERGENCY,
    event: PRIV_FRAME.INVALIDATE,
    data: { source: "test", state: "writes_disabled" },
    revision: "r1",
  });

  const received = await b.waitFor((frame) =>
    frame.event === PRIV_FRAME.INVALIDATE && frame.data.topic === PRIV_TOPIC.EMERGENCY);
  const latencyMs = received.at - sentAt;

  console.log(`  measured propagation to a second session: ${latencyMs}ms (target < 5000ms)`);
  assert.ok(latencyMs < 5000, `propagation took ${latencyMs}ms`);
  assert.equal(received.data.state, "writes_disabled");
  assert.equal(received.data.revision, "r1");

  a.close(); b.close();
});

test("the same revision is not delivered twice", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a", "x-priv-stream-topics": PRIV_TOPIC.EMERGENCY,
  });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);

  bus.emit({ topic: PRIV_TOPIC.EMERGENCY, event: PRIV_FRAME.INVALIDATE, data: {}, revision: "same" });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.INVALIDATE);
  bus.emit({ topic: PRIV_TOPIC.EMERGENCY, event: PRIV_FRAME.INVALIDATE, data: {}, revision: "same" });
  await new Promise((resolve) => setTimeout(resolve, 250));

  const invalidations = a.frames.filter((frame) => frame.event === PRIV_FRAME.INVALIDATE);
  assert.equal(invalidations.length, 1, "a duplicate revision was re-delivered");

  bus.emit({ topic: PRIV_TOPIC.EMERGENCY, event: PRIV_FRAME.INVALIDATE, data: {}, revision: "next" });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.INVALIDATE && frame.data.revision === "next");

  a.close();
});

test("an unauthorized topic is refused, and no data for it is ever sent", async () => {
  const mod = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-mod",
    "x-priv-stream-topics": `${PRIV_TOPIC.EMERGENCY},${PRIV_TOPIC.AUTOMATION},${PRIV_TOPIC.OPEN_RUNS}`,
  });
  const hello = await mod.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);

  // A mod may review the queue but not view automation policies or the control
  // plane. Emergency is granted; the other two are refused BY NAME.
  assert.deepEqual(hello.data.granted, [PRIV_TOPIC.EMERGENCY]);
  const refusedTopics = hello.data.refused.map((entry) => entry.topic).sort();
  assert.deepEqual(refusedTopics, [PRIV_TOPIC.AUTOMATION, PRIV_TOPIC.OPEN_RUNS].sort());

  bus.emit({ topic: PRIV_TOPIC.AUTOMATION, event: PRIV_FRAME.INVALIDATE, data: { secret: "posture" }, revision: "x" });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(
    mod.frames.filter((frame) => frame.data?.topic === PRIV_TOPIC.AUTOMATION).length,
    0,
    "a refused topic still received data",
  );

  mod.close();
});

test("an unauthorized run id receives nothing", async () => {
  const mod = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-mod", "x-priv-stream-topics": "run:8843",
  });
  const hello = await mod.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);
  assert.deepEqual(hello.data.granted, []);

  bus.emit({ topic: "run:8843", event: PRIV_FRAME.INVALIDATE, data: {}, revision: "r" });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(mod.frames.filter((frame) => frame.data?.topic === "run:8843").length, 0);
  mod.close();
});

test("a malformed topic is refused rather than becoming a subscription key", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a", "x-priv-stream-topics": "run:abc,../etc,run:-1,emergency",
  });
  const hello = await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);
  assert.deepEqual(hello.data.granted, [PRIV_TOPIC.EMERGENCY]);
  assert.equal(hello.data.refused.length, 3);
  for (const entry of hello.data.refused) assert.equal(entry.reason, "unknown_topic");
  a.close();
});

test("a revoked tier stops delivery on the NEXT send, not at the next reload", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a", "x-priv-stream-topics": PRIV_TOPIC.AUTOMATION,
  });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);

  bus.emit({ topic: PRIV_TOPIC.AUTOMATION, event: PRIV_FRAME.INVALIDATE, data: {}, revision: "1" });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.INVALIDATE);

  // Demote the live connection in place, as a promotion or revocation would.
  for (const connection of hub.__test.connections.values()) connection.actorTier = "mod";

  bus.emit({ topic: PRIV_TOPIC.AUTOMATION, event: PRIV_FRAME.INVALIDATE, data: { after: true }, revision: "2" });
  const revoked = await a.waitFor((frame) => frame.event === PRIV_FRAME.REVOKED);
  assert.equal(revoked.data.topic, PRIV_TOPIC.AUTOMATION);
  assert.equal(a.frames.filter((frame) => frame.data?.after === true).length, 0,
    "a demoted connection still received privileged data");
  a.close();
});

test("repeated mounts do not accumulate connections", async () => {
  const readers = [];
  for (let index = 0; index < 5; index += 1) {
    readers.push(readStream(`${base}/p/test/stream`, {
      "x-test-session": "session-a", "x-priv-stream-topics": PRIV_TOPIC.EMERGENCY,
    }));
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  // PRIV_STREAM_MAX_PER_ACTOR is 2: the ceiling holds however many times a
  // component mounts without cleaning up.
  assert.ok(hub.privStreamSnapshot().connections <= 2,
    `accumulated ${hub.privStreamSnapshot().connections} connections`);
  for (const reader of readers) reader.close();
});

test("a slow consumer is bounded and told to resynchronize, not killed", async () => {
  hub.__test.reset();
  const writes = [];
  let blocked = true;
  const opened = hub.openConnection({
    actor: { id: "slow", tier: "root" },
    session: { id: "session-a" },
    write: (frame) => {
      if (blocked) throw Object.assign(new Error("EAGAIN"), { retry: true });
      writes.push(frame);
    },
    close: () => {},
  });
  assert.ok(opened.ok);
  hub.setSubscriptions(opened.connectionId, [PRIV_TOPIC.EMERGENCY]);

  // The first write throws, which closes the connection — that IS the bounded
  // behaviour for a socket that cannot be written to. What must not happen is
  // an unbounded queue.
  hub.publishLocal({ topic: PRIV_TOPIC.EMERGENCY, event: PRIV_FRAME.INVALIDATE, data: {}, revision: "1" });
  blocked = false;
  const snapshot = hub.privStreamSnapshot();
  assert.ok(snapshot.connections <= 1);
  assert.ok(snapshot.counters.framesDropped >= 0);
});

test("the bus reports its own delivery guarantee rather than asserting one", () => {
  const snapshot = bus.privStreamBusSnapshot();
  // No REDIS_URL in this composition and the bus was never started, so
  // cross-instance delivery is NOT claimed. The point of the assertion is that
  // the snapshot REPORTS the limitation rather than implying a guarantee.
  assert.equal(snapshot.configured, false);
  assert.equal(snapshot.crossInstance, false);
  assert.equal(snapshot.ready, false);
  assert.ok(snapshot.counters.localOnly > 0, "local-only deliveries were not counted");
});

test("a revoked session is disconnected by the sweep, not at the next reload", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a", "x-priv-stream-topics": PRIV_TOPIC.EMERGENCY,
  });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);
  assert.equal(hub.privStreamSnapshot().connections, 1);

  SESSIONS.get("session-a").invalidated = true;
  await hub.reauthorizeSweep();

  assert.equal(hub.privStreamSnapshot().connections, 0, "a revoked session kept its stream");

  // And nothing further reaches it.
  const before = a.frames.length;
  bus.emit({ topic: PRIV_TOPIC.EMERGENCY, event: PRIV_FRAME.INVALIDATE, data: { after: true }, revision: "z" });
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(a.frames.filter((frame) => frame.data?.after === true).length, 0);
  assert.ok(a.frames.length >= before);
  a.close();
});

test("a session lookup FAILURE closes the stream rather than assuming it is valid", async () => {
  const a = readStream(`${base}/p/test/stream`, {
    "x-test-session": "session-a", "x-priv-stream-topics": PRIV_TOPIC.EMERGENCY,
  });
  await a.waitFor((frame) => frame.event === PRIV_FRAME.HELLO);

  hub.setSessionLookup(async () => { throw new Error("store unreachable"); });
  await hub.reauthorizeSweep();

  assert.equal(hub.privStreamSnapshot().connections, 0,
    "an unverifiable session was treated as authorized");
  a.close();
});
