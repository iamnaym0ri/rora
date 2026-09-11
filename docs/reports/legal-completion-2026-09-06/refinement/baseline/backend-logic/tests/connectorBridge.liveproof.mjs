// CONNECTOR ACTIVITY BRIDGE — LIVE PROOF
// ============================================================================
// The one product flow whose writer lives outside the backend. This drives the
// real internal route, the real authenticator, the real target lookup against
// the real database, and the real Realtime gateway — end to end, over HTTP.
//
// What it is really proving is a negative: that giving an out-of-process cron a
// way to ring a doorbell did not give it a way to do anything else. It cannot
// name a topic, name an event, carry a payload, or address an account that does
// not hold the connector it claims to have polled.
//
//   node --env-file=<env> tests/connectorBridge.liveproof.mjs
//
// One fixture row is created in `user_connectors` and removed in a finally
// whose success is itself asserted.

import assert from "node:assert/strict";
import http from "node:http";

import express from "express";
import helmet from "helmet";

const STORAGE_URL = String(process.env.SUPABASE_URL || "").trim();
if (!STORAGE_URL) { console.error("connectorBridge.liveproof requires SUPABASE_URL"); process.exit(2); }
if (/\.supabase\.co$/i.test(new URL(STORAGE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(STORAGE_URL).host})`);
  process.exit(2);
}

const BRIDGE_TOKEN = "connector-bridge-liveproof-token";
process.env.RORA_CONNECTOR_BRIDGE_TOKEN = BRIDGE_TOKEN;
process.env.SESSION_SECRET ||= "connector-bridge-liveproof-secret";
process.env.RORA_REALTIME_ENABLED = "1";

const { supabase } = await import("../shared/db.js");
const connectorBridgeRouter = (await import("../internalArch/connectorBridgeRouter.js")).default;
const realtimeRouter = (await import("../realtimeArch/realtimeRoutes.js")).default;
const hub = await import("../realtimeArch/realtimeHub.js");
const contract = await import("../internalArch/connectorBridgeContract.js");

let passed = 0;
const failures = [];
async function check(label, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}

// ─── Actors ──────────────────────────────────────────────────────────────────
const { data: accounts } = await supabase.from("rora").select("id").order("id").limit(5);
const ids = (accounts || []).map((a) => Number(a.id));
if (ids.length < 2) { console.error("need two accounts"); process.exit(2); }
const [linked, unlinked] = ids;

// ─── The app ─────────────────────────────────────────────────────────────────
const app = express();
app.use(helmet({ hsts: false }));
app.use(express.json());
// The bridge is mounted BEFORE any session middleware in the real server, and
// is mounted the same way here — it authenticates itself.
app.use("/internal/connectors", connectorBridgeRouter);
app.use((req, _res, next) => {
  const actor = Number(req.headers["x-test-actor"]);
  req.session = Number.isFinite(actor) && actor > 0 ? { user: { id: actor } } : {};
  next();
});
app.use("/rora/realtime", realtimeRouter);

const server = http.createServer(app);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

function bridgeCall(body, { token = BRIDGE_TOKEN } = {}) {
  return fetch(`${ORIGIN}/internal/connectors/activity-changed`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

function openStream(actor, topics = []) {
  const query = topics.length ? `?topics=${encodeURIComponent(topics.join(","))}` : "";
  const frames = [];
  const waiters = [];
  const state = { frames, closed: false };
  const request = http.get(
    `${ORIGIN}/rora/realtime/v1/stream${query}`,
    { headers: { "x-test-actor": String(actor), Accept: "text/event-stream" } },
    (res) => {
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
    waiters.push({ match, resolve });
    const timer = setTimeout(() => reject(new Error(`timed out (saw: ${frames.map((f) => f.name).join(",") || "none"})`)), timeoutMs);
    timer.unref?.();
    return undefined;
  });
  state.close = () => { try { request.destroy(); } catch { /* gone */ } };
  return state;
}

const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });

console.log(`linked account ${linked}, unlinked account ${unlinked}`);

// ─── Fixture: one linked Spotify connector ───────────────────────────────────
const { data: fixture, error: fixtureError } = await supabase
  .from("user_connectors")
  .insert({
    user_id: linked,
    connector_type: "spotify",
    connector_key: "spotify",
    display_name: "liveproof fixture",
    // `status` is CHECK-closed to linked | expired | revoked — NOT "active".
    status: "linked",
  })
  .select("id")
  .single();
if (fixtureError) { console.error(`could not create fixture: ${fixtureError.message}`); process.exit(2); }

try {
  // ───────────────────────────────────────────────────────────────────────────
  // §1 Authority
  // ───────────────────────────────────────────────────────────────────────────

  await check("§1.1 the authorized poller rings the correct self-scoped doorbell", async () => {
    const stream = openStream(linked, ["profile.activity"]);
    await stream.waitFor((f) => f.name === "subscribed");

    const res = await bridgeCall({ userId: linked, connectorType: "spotify" });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.action, "connector.activity.changed");

    const frame = await stream.waitFor((f) => f.name === "ev");
    assert.equal(frame.data.topic, "profile.activity");
    assert.equal(frame.data.event, "profile.activity.changed");
    stream.close();
  });

  await check("§1.2 an unauthenticated caller cannot", async () => {
    const res = await bridgeCall({ userId: linked, connectorType: "spotify" }, { token: null });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "connector_bridge_credential_invalid");
  });

  await check("§1.3 a wrong credential is refused, and says no more than a missing one", async () => {
    const wrong = await bridgeCall({ userId: linked, connectorType: "spotify" }, { token: "not-the-token" });
    const missing = await bridgeCall({ userId: linked, connectorType: "spotify" }, { token: null });
    assert.equal(wrong.status, missing.status);
    assert.deepEqual(await wrong.json(), await missing.json());
  });

  await check("§1.4 the observer's credential does not authenticate the bridge", async () => {
    const observerToken = String(process.env.RORA_OBSERVER_TOKEN || "").trim();
    if (!observerToken) {
      // Not configured here; the collision rule is proven directly below instead.
      assert.ok(true);
      return;
    }
    const res = await bridgeCall({ userId: linked, connectorType: "spotify" }, { token: observerToken });
    assert.equal(res.status, 403);
  });

  await check("§1.5 a deployment that reuses another internal secret is refused outright", async () => {
    // Not "the presented token is wrong" — the CONFIGURATION is the error, so
    // setting two env vars to one value cannot silently grant two authorities.
    assert.throws(
      () => contract.authenticateConnectorBridge("shared", {
        env: { RORA_CONNECTOR_BRIDGE_TOKEN: "shared", RORA_OBSERVER_TOKEN: "shared" },
      }),
      (error) => error.code === "connector_bridge_credential_collides",
    );
    assert.throws(
      () => contract.authenticateConnectorBridge("shared", {
        env: { RORA_CONNECTOR_BRIDGE_TOKEN: "shared", RORA_AUTOMATION_TOKEN: "shared" },
      }),
      (error) => error.code === "connector_bridge_credential_collides",
    );
    // And an unconfigured deployment never means "no auth required".
    assert.throws(
      () => contract.authenticateConnectorBridge("anything", { env: {} }),
      (error) => error.code === "connector_bridge_not_configured",
    );
  });

  // ───────────────────────────────────────────────────────────────────────────
  // §2 The poller cannot express anything but the one action
  // ───────────────────────────────────────────────────────────────────────────

  await check("§2.1 a topic or event name cannot be injected — there is no field for one", async () => {
    for (const body of [
      { userId: linked, connectorType: "spotify", topic: "inbox" },
      { userId: linked, connectorType: "spotify", event: "messages.thread.message" },
      { userId: linked, connectorType: "spotify", data: { secret: 1 } },
      { userId: linked, connectorType: "spotify", audienceUserId: unlinked },
    ]) {
      const res = await bridgeCall(body);
      assert.equal(res.status, 400, `accepted ${Object.keys(body).join(",")}`);
      assert.equal((await res.json()).code, "connector_bridge_body_unexpected_keys");
    }
  });

  await check("§2.2 an unknown connector type is refused", async () => {
    for (const connectorType of ["", "unknown", "spotify; drop", "SPOTIFY_", 1, null]) {
      const res = await bridgeCall({ userId: linked, connectorType });
      assert.equal(res.status, 400, `accepted ${String(connectorType)}`);
    }
    // …and the accepted list is closed, in code.
    assert.deepEqual([...contract.CONNECTOR_BRIDGE_TYPES], ["spotify"]);
  });

  await check("§2.3 a malformed or absent userId is refused", async () => {
    for (const userId of [0, -1, "abc", 1.5, null, undefined, Number.MAX_SAFE_INTEGER + 2]) {
      const res = await bridgeCall({ userId, connectorType: "spotify" });
      assert.equal(res.status, 400, `accepted ${String(userId)}`);
    }
  });

  await check("§2.4 a target that does not hold the connector is refused", async () => {
    const res = await bridgeCall({ userId: unlinked, connectorType: "spotify" });
    assert.equal(res.status, 404);
    assert.equal((await res.json()).code, "connector_bridge_target_unknown");
  });

  await check("§2.4b a REVOKED connector cannot ring the doorbell", async () => {
    const { error: revokeError } = await supabase
      .from("user_connectors").update({ status: "revoked" }).eq("id", fixture.id);
    assert.equal(revokeError ?? null, null);
    try {
      const res = await bridgeCall({ userId: linked, connectorType: "spotify" });
      assert.equal(res.status, 404, "a revoked connector still rang");
    } finally {
      const { error: restoreError } = await supabase
        .from("user_connectors").update({ status: "linked" }).eq("id", fixture.id);
      assert.equal(restoreError ?? null, null, `FAILED TO RESTORE status: ${restoreError?.message}`);
    }
    const after = await bridgeCall({ userId: linked, connectorType: "spotify" });
    assert.equal(after.status, 200, "the fixture was left as it was found");
  });

  await check("§2.5 a nonexistent account and an unlinked one answer identically", async () => {
    const missing = await bridgeCall({ userId: 999999999, connectorType: "spotify" });
    const unlinkedRes = await bridgeCall({ userId: unlinked, connectorType: "spotify" });
    assert.equal(missing.status, unlinkedRes.status);
    assert.deepEqual(await missing.json(), await unlinkedRes.json());
  });

  await check("§2.6 a refused call rings nobody's doorbell", async () => {
    const stream = openStream(unlinked, ["profile.activity"]);
    await stream.waitFor((f) => f.name === "subscribed");
    const before = stream.frames.filter((f) => f.name === "ev").length;

    await bridgeCall({ userId: unlinked, connectorType: "spotify" });
    await bridgeCall({ userId: linked, connectorType: "spotify" }, { token: "wrong" });
    await sleep(250);

    assert.equal(stream.frames.filter((f) => f.name === "ev").length, before);
    stream.close();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // §3 The doorbell carries nothing
  // ───────────────────────────────────────────────────────────────────────────

  await check("§3.1 the delivered event contains no provider data of any kind", async () => {
    const stream = openStream(linked, ["profile.activity"]);
    await stream.waitFor((f) => f.name === "subscribed");
    await bridgeCall({ userId: linked, connectorType: "spotify" });
    const frame = await stream.waitFor((f) => f.name === "ev");

    assert.equal(frame.data.data, undefined, "a doorbell has no payload");
    const serialized = JSON.stringify(frame.data);
    for (const leak of ["track", "artist", "album", "spotify", "connector_activity", "detail", "user_id"]) {
      assert.equal(serialized.toLowerCase().includes(leak.toLowerCase()), false, `leaked ${leak}`);
    }
    stream.close();
  });

  await check("§3.2 one account's connector doorbell never reaches another account", async () => {
    const mine = openStream(linked, ["profile.activity"]);
    const theirs = openStream(unlinked, ["profile.activity"]);
    await mine.waitFor((f) => f.name === "subscribed");
    await theirs.waitFor((f) => f.name === "subscribed");
    const before = theirs.frames.filter((f) => f.name === "ev").length;

    await bridgeCall({ userId: linked, connectorType: "spotify" });
    await mine.waitFor((f) => f.name === "ev");
    await sleep(250);

    assert.equal(theirs.frames.filter((f) => f.name === "ev").length, before);
    mine.close(); theirs.close();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // §4 Best-effort semantics
  // ───────────────────────────────────────────────────────────────────────────

  await check("§4.1 nobody listening is a success, not a failure — so a cron never retries", async () => {
    const res = await bridgeCall({ userId: linked, connectorType: "spotify" });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(typeof body.delivered, "number");
  });

  await check("§4.2 a retry rings again and duplicates no user-visible state", async () => {
    const { count: before } = await supabase
      .from("connector_activity")
      .select("id", { count: "exact", head: true })
      .eq("user_id", linked);

    for (let i = 0; i < 5; i += 1) {
      const res = await bridgeCall({ userId: linked, connectorType: "spotify" });
      assert.equal(res.status, 200);
    }

    const { count: after } = await supabase
      .from("connector_activity")
      .select("id", { count: "exact", head: true })
      .eq("user_id", linked);
    // The bridge writes NOTHING. Durable connector state is the poller's, and a
    // repeated doorbell cannot create, duplicate or amend a row.
    assert.equal(after ?? 0, before ?? 0);
  });

  await check("§4.3 the poller holds no Redis, hub or private Realtime credential", async () => {
    const { readFileSync } = await import("node:fs");
    const poller = readFileSync(new URL("../../scripts/pollSpotifyActivity.js", import.meta.url), "utf8");
    for (const forbidden of [
      "ioredis", "REDIS_URL", "realtimeHub", "realtimeBus", "publishLocal",
      "emitProfileActivityChanged", "rora:realtime",
    ]) {
      assert.equal(poller.includes(forbidden), false, `the poller references ${forbidden}`);
    }
    // It asks the backend for one action, over one route, with one token.
    assert.match(poller, /\/internal\/connectors\/activity-changed/);
    assert.match(poller, /connectorType: "spotify"/);
    // And it never awaits a retry loop around the doorbell.
    assert.equal(/while\s*\([^)]*\)\s*\{[^}]*notifyConnectorActivityChanged/.test(poller), false);
  });

  await check("§4.4 a failed doorbell cannot invalidate the durable write", async () => {
    const { readFileSync } = await import("node:fs");
    const poller = readFileSync(new URL("../../scripts/pollSpotifyActivity.js", import.meta.url), "utf8");
    const fn = poller.slice(poller.indexOf("async function notifyConnectorActivityChanged"));
    const body = fn.slice(0, fn.indexOf("\n}\n"));
    // Every failure path inside the notifier is caught and logged; none rethrows,
    // and none touches connector state.
    assert.match(body, /catch \(err\)/);
    assert.equal(/throw /.test(body), false, "the notifier must never throw");
    for (const forbidden of ["supabase", "delete(", "update(", "insert("]) {
      assert.equal(body.includes(forbidden), false, `the notifier touches ${forbidden}`);
    }
    // The call site emits only on the success branch of the durable insert.
    assert.match(poller, /console\.log\(`\[poller\] User \$\{row\.user_id\}[\s\S]{0,600}?await notifyConnectorActivityChanged\(row\.user_id\)/);
  });
} finally {
  const { error: cleanupError } = await supabase.from("user_connectors").delete().eq("id", fixture.id);
  await check("§5.1 the fixture connector is removed", async () => {
    assert.equal(cleanupError ?? null, null, `FAILED TO REMOVE fixture: ${cleanupError?.message}`);
    const { data } = await supabase.from("user_connectors").select("id").eq("id", fixture.id);
    assert.equal(data?.length ?? 0, 0, "the fixture is gone");
  });
}

hub.drainAll("test_end");
await new Promise((done) => server.close(done));

const total = passed + failures.length;
console.log(`\nConnector activity bridge live proof — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
process.exit(0);
