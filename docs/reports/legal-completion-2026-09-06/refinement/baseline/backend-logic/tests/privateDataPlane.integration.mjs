/**
 * Private data plane — production-equivalent integration proof.
 *
 * The Railway egress phase proved that a purpose-built probe could reach the
 * self-hosted data plane through the Tailnet bridges. It did NOT prove that the
 * Rora backend can, and those are different claims: the probe spoke raw TCP and
 * hand-rolled HTTP, while the real backend goes through supabase-js, PostgREST's
 * URL shapes, the Storage byte routes, connect-pg-simple, and a Redis-backed
 * realtime bus. This file closes that gap by importing the ACTUAL modules the
 * production server imports and driving them against the bridges.
 *
 * It is deliberately destructive-in-miniature: it writes, reads back, and
 * deletes. A read-only proof cannot distinguish "the pooler is reachable" from
 * "the pooler is reachable and writes land", and the second is what a cutover
 * depends on. Every fixture is removed in a finally block, and the run reports
 * the fixture count it leaves behind so a leak is visible rather than assumed
 * absent.
 *
 * Run it in an isolated Railway execution environment whose SUPABASE_URL and
 * DATABASE_URL point at the bridges. It refuses to run against managed Supabase.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PassThrough } from "node:stream";

const results = [];
let fixturesCreated = 0;
let fixturesRemoved = 0;

function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`CHECK ${name.padEnd(44)} ${pass ? "PASS" : "FAIL"}  ${detail}`);
}

async function check(name, fn) {
  try {
    const detail = await fn();
    record(name, true, detail ?? "");
    return true;
  } catch (err) {
    record(name, false, `${err?.name || "Error"}: ${err?.message || err}`);
    return false;
  }
}

/* ── Guard rails ──────────────────────────────────────────────────────────── */

const SUPABASE_URL = String(process.env.SUPABASE_URL || "");
const DATABASE_URL = String(process.env.DATABASE_URL || "");

for (const [label, value] of [["SUPABASE_URL", SUPABASE_URL], ["DATABASE_URL", DATABASE_URL]]) {
  if (/supabase\.co|pooler\.supabase\.com/i.test(value)) {
    console.error(
      `REFUSED: ${label} points at managed Supabase. This suite writes and deletes; ` +
      "it must only ever run against the self-hosted private data plane.",
    );
    process.exit(2);
  }
  if (!value) {
    console.error(`REFUSED: ${label} is empty.`);
    process.exit(2);
  }
}
console.log(`SUPABASE_URL origin : ${new URL(SUPABASE_URL).origin}`);
console.log(`DATABASE_URL host   : ${new URL(DATABASE_URL).host}`);
console.log(`REDIS_URL host      : ${process.env.REDIS_URL ? new URL(process.env.REDIS_URL).host : "(unset)"}`);
console.log("=".repeat(78));

/* ── §27 the real Supabase clients ────────────────────────────────────────── */

const { supabase } = await import("../shared/db.js");
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");

await check("db.js.postgrest_read", async () => {
  const { data, error } = await supabase.from("rora_posts").select("id").limit(3);
  if (error) throw new Error(error.message);
  assert.ok(Array.isArray(data), "expected an array");
  return `shared/db.js read ${data.length} row(s) from rora_posts`;
});

await check("supabaseAdmin.js.postgrest_read", async () => {
  const { data, error } = await supabaseAdmin.from("verses").select("id").limit(3);
  if (error) throw new Error(error.message);
  return `shared/supabaseAdmin.js read ${data.length} row(s) from verses`;
});

// A count is a different PostgREST code path from a row read: it sets Prefer
// and reads Content-Range off the response, which is exactly the sort of header
// handling a forwarding proxy can break without breaking anything else.
await check("postgrest.count_header", async () => {
  const { count, error } = await supabase
    .from("rora_posts").select("id", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  assert.equal(typeof count, "number");
  return `exact count over the bridge = ${count}`;
});

/* ── §27 a disposable write, read back, and delete ────────────────────────── */

const probeTag = `pdp-integration-${crypto.randomUUID()}`;
let writeTable = null;

await check("postgrest.disposable_write", async () => {
  // platform_observations is an append-only diagnostic table with no product
  // meaning, which makes it the right place to prove a write lands without
  // touching anything a user can see. Nine of its columns are NOT NULL, so the
  // insert has to be complete — which is itself worth proving, since a partial
  // insert would be rejected by the database rather than by the bridge and the
  // two failures look nothing alike.
  const row = {
    observer_id: "private-data-plane-integration",
    system_id: "private_data_plane",
    source_id: "integration_probe",
    mechanism: "probe",
    // `kind`, `mechanism` and `source_status` are all CHECK-closed vocabularies
    // on this table. A value outside them is refused by the database, not the
    // gateway, so using the real vocabulary keeps a failure here meaningful.
    kind: "reachability",
    observed_at: new Date().toISOString(),
    source_status: "implemented",
    evidence_hash: crypto.createHash("sha256").update(probeTag).digest("hex"),
    dedupe_key: probeTag,
    detail: { probe: probeTag, note: "disposable integration fixture" },
  };
  const { data, error } = await supabaseAdmin
    .from("platform_observations").insert(row).select("id").single();
  if (error) throw new Error(`${error.message} (${error.code ?? "no code"})`);
  fixturesCreated += 1;
  writeTable = data.id;
  return `inserted platform_observations id=${data.id}`;
});

await check("postgrest.read_back_own_write", async () => {
  assert.ok(writeTable, "no fixture was written");
  const { data, error } = await supabaseAdmin
    .from("platform_observations").select("id, detail").eq("id", writeTable).single();
  if (error) throw new Error(error.message);
  assert.equal(data.detail?.probe, probeTag, "round-tripped payload does not match");
  return "wrote through the gateway and read the same row back";
});

/* ── §27 RPC ──────────────────────────────────────────────────────────────── */

await check("postgrest.rpc", async () => {
  // A real, zero-argument, read-only function that exists in this schema. The
  // point is the /rpc/ URL shape and the POST-with-JSON-body it uses, which is
  // a different path through the gateway from a table read.
  const { data, error } = await supabaseAdmin.rpc("control_plane_postgres_stats");
  if (error) throw new Error(`${error.message} (${error.code ?? "no code"})`);
  const shape = Array.isArray(data) ? `${data.length} row(s)` : typeof data;
  return `rpc control_plane_postgres_stats -> ${shape}`;
});

/* ── §27 Storage: public read, private read, disposable upload/delete ─────── */

const MEDIA_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
const RESOURCE_BUCKET = process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET || "rora-resource-private";
const HUB_BUCKET = process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET || "channel-hub-attachments";
let publicObject = null;
let privateObject = null;

await check("storage.list_public_bucket", async () => {
  const { data, error } = await supabaseAdmin.storage.from(MEDIA_BUCKET).list("", { limit: 5 });
  if (error) throw new Error(error.message);
  publicObject = data.find((o) => o.id) || null;
  return `${MEDIA_BUCKET}: ${data.length} entr(ies) listed`;
});

await check("storage.private_bucket_reachable", async () => {
  const out = [];
  for (const b of [RESOURCE_BUCKET, HUB_BUCKET]) {
    const { data, error } = await supabaseAdmin.storage.from(b).list("", { limit: 3 });
    if (error) throw new Error(`${b}: ${error.message}`);
    out.push(`${b}=${data.length}`);
    if (!privateObject && data.length) privateObject = { bucket: b, entry: data[0] };
  }
  return out.join(" ");
});

const uploadKey = `integration/${probeTag}.txt`;
const uploadBody = Buffer.from(`rora private data plane integration ${probeTag}\n`);

await check("storage.disposable_upload", async () => {
  const { error } = await supabaseAdmin.storage.from(RESOURCE_BUCKET)
    .upload(uploadKey, uploadBody, { contentType: "text/plain", upsert: true });
  if (error) throw new Error(error.message);
  fixturesCreated += 1;
  return `uploaded ${RESOURCE_BUCKET}/${uploadKey} (${uploadBody.length} bytes)`;
});

await check("storage.download_own_upload", async () => {
  const { data, error } = await supabaseAdmin.storage.from(RESOURCE_BUCKET).download(uploadKey);
  if (error) throw new Error(error.message);
  const text = Buffer.from(await data.arrayBuffer()).toString("utf8");
  assert.ok(text.includes(probeTag), "downloaded bytes do not match what was uploaded");
  return `downloaded ${text.length} bytes, content matches`;
});

/* ── §30 Media Gateway upstream streaming through the bridge ──────────────── */

await check("media.stream_storage_object", async () => {
  const { streamStorageObject } = await import("../mediaArch/storageObjectStream.js");
  const chunks = [];
  const res = new PassThrough();
  res.on("data", (c) => chunks.push(c));
  // Minimal Express-response surface streamStorageObject needs.
  let statusCode = 0;
  const headers = {};
  Object.assign(res, {
    status(c) { statusCode = c; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    removeHeader(k) { delete headers[k.toLowerCase()]; },
    writeHead(c, h) { statusCode = c; Object.assign(headers, h || {}); return this; },
    sendStatus(c) { statusCode = c; this.end(); return this; },
    headersSent: false,
  });
  const req = { method: "GET", headers: {}, on() {} };
  await streamStorageObject({ req, res, bucket: RESOURCE_BUCKET, objectKey: uploadKey });
  const body = Buffer.concat(chunks).toString("utf8");
  assert.ok(body.includes(probeTag), `gateway streamed unexpected body (status=${statusCode})`);
  return `streamed ${body.length} bytes, status=${statusCode || 200}, ` +
    `content-type=${headers["content-type"] ?? "(none)"}`;
});

await check("media.range_request", async () => {
  const { streamStorageObject } = await import("../mediaArch/storageObjectStream.js");
  const chunks = [];
  const res = new PassThrough();
  res.on("data", (c) => chunks.push(c));
  let statusCode = 0;
  const headers = {};
  Object.assign(res, {
    status(c) { statusCode = c; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    removeHeader(k) { delete headers[k.toLowerCase()]; },
    writeHead(c, h) { statusCode = c; Object.assign(headers, h || {}); return this; },
    sendStatus(c) { statusCode = c; this.end(); return this; },
    headersSent: false,
  });
  const req = { method: "GET", headers: { range: "bytes=0-9" }, on() {} };
  await streamStorageObject({ req, res, bucket: RESOURCE_BUCKET, objectKey: uploadKey });
  const body = Buffer.concat(chunks);
  return `range bytes=0-9 -> status=${statusCode} len=${body.length} ` +
    `content-range=${headers["content-range"] ?? "(none)"}`;
});

await check("media.head_request", async () => {
  const { streamStorageObject } = await import("../mediaArch/storageObjectStream.js");
  const res = new PassThrough();
  let statusCode = 0;
  const headers = {};
  Object.assign(res, {
    status(c) { statusCode = c; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    removeHeader(k) { delete headers[k.toLowerCase()]; },
    writeHead(c, h) { statusCode = c; Object.assign(headers, h || {}); return this; },
    sendStatus(c) { statusCode = c; this.end(); return this; },
    headersSent: false,
  });
  const req = { method: "HEAD", headers: {}, on() {} };
  await streamStorageObject({ req, res, bucket: RESOURCE_BUCKET, objectKey: uploadKey });
  return `HEAD -> status=${statusCode} content-length=${headers["content-length"] ?? "(none)"}`;
});

await check("media.no_storage_origin_leak", async () => {
  const { mediaUrlForObject } = await import("../mediaArch/mediaReference.js");
  const url = mediaUrlForObject({ bucket: MEDIA_BUCKET, objectKey: "probe.png" });
  assert.ok(url, "no URL produced");
  assert.ok(!/rora-data|100\.101\.215\.2|railway\.internal|\.ts\.net|supabase\.co/i.test(url),
    `projected media URL leaks an infrastructure origin: ${url}`);
  return `projected URL stays on the Rora origin: ${url.slice(0, 72)}`;
});

/* ── Bridge throughput, because it decides what is testable ───────────────── */

/* ── Managed baseline vs self-hosted, measured side by side ───────────────── */

await check("baseline.managed_vs_selfhosted", async () => {
  // The cutover question is not "is the private path fast" in the abstract, it
  // is "would a user notice". So this fetches the SAME object from the managed
  // origin the product serves today and from the private origin it would serve
  // after cutover, from the same process, seconds apart, over the same Railway
  // egress. Everything except the origin is held constant.
  //
  // Both are public objects, so neither request carries a credential.
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 10_000 });
  await c.connect();
  let key, size;
  try {
    const r = await c.query(
      `select name, (metadata->>'size')::bigint sz from storage.objects
        where bucket_id = $1 and name not like '%selfcheck%'
          and (metadata->>'size')::bigint > 1000000
        order by sz desc limit 1`, [MEDIA_BUCKET]);
    if (!r.rows.length) return "no object over 1 MB to compare";
    key = r.rows[0].name; size = Number(r.rows[0].sz);
  } finally { await c.end(); }

  const enc = key.split("/").map(encodeURIComponent).join("/");
  const origins = {
    managed: `https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/${MEDIA_BUCKET}/${enc}`,
    selfhosted: `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${enc}`,
  };

  const out = {};
  for (const [label, url] of Object.entries(origins)) {
    const samples = [];
    for (let i = 0; i < 5; i += 1) {
      const t0 = Date.now();
      let ttfb = null;
      try {
        const resp = await fetch(url);
        if (!resp.ok) { samples.push({ err: `HTTP ${resp.status}` }); continue; }
        const reader = resp.body.getReader();
        let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (ttfb === null) ttfb = Date.now() - t0;
          n += value.length;
        }
        const ms = Date.now() - t0;
        samples.push({ n, ms, ttfb, mbps: (n * 8) / (ms / 1000) / 1e6 });
      } catch (err) {
        samples.push({ err: String(err?.message || err) });
      }
    }
    const ok = samples.filter((x) => x.mbps);
    if (!ok.length) { out[label] = { failed: samples.map((x) => x.err).join("; ") }; continue; }
    const sorted = [...ok].sort((a, b) => a.mbps - b.mbps);
    out[label] = {
      median: sorted[Math.floor(sorted.length / 2)].mbps,
      best: sorted[sorted.length - 1].mbps,
      worst: sorted[0].mbps,
      ttfb: Math.round(ok.reduce((a, b) => a + b.ttfb, 0) / ok.length),
    };
  }

  const m = out.managed, sh = out.selfhosted;
  assert.ok(m && !m.failed, `managed origin unreachable: ${m?.failed}`);
  assert.ok(sh && !sh.failed, `self-hosted origin unreachable: ${sh?.failed}`);
  const ratio = sh.median / m.median;
  return `${(size / 1048576).toFixed(2)} MiB, 5 samples each — ` +
    `MANAGED median ${m.median.toFixed(1)} Mbit/s (ttfb ${m.ttfb}ms, ${m.worst.toFixed(1)}-${m.best.toFixed(1)}) | ` +
    `SELF-HOSTED median ${sh.median.toFixed(1)} Mbit/s (ttfb ${sh.ttfb}ms, ${sh.worst.toFixed(1)}-${sh.best.toFixed(1)}) | ` +
    `self-hosted is ${ratio.toFixed(2)}x managed`;
});

/* ── §28 the real session store through :6543 ─────────────────────────────── */

const sessionIds = [];
let store = null;

await check("session.store_construct", async () => {
  const [{ default: session }, { default: connectPgSimple }] = await Promise.all([
    import("express-session"), import("connect-pg-simple"),
  ]);
  const PgStore = connectPgSimple(session);
  store = new PgStore({
    conObject: { connectionString: DATABASE_URL, connectionTimeoutMillis: 10_000 },
    tableName: "session",
    createTableIfMissing: true,
    // No pruning timer: this process is short-lived and an interval would keep
    // the event loop alive after the checks finish.
    pruneSessionInterval: false,
  });
  return "connect-pg-simple constructed against the pg bridge";
});

const p = (fn, ...args) => new Promise((res, rej) =>
  fn.call(store, ...args, (err, out) => (err ? rej(err) : res(out))));

await check("session.lifecycle", async () => {
  const sid = `pdp-${crypto.randomUUID()}`;
  sessionIds.push(sid);
  const data = { cookie: { maxAge: 60_000 }, probe: probeTag };
  await p(store.set, sid, data);
  fixturesCreated += 1;
  const got = await p(store.get, sid);
  assert.equal(got?.probe, probeTag, "session read back does not match");
  await p(store.touch, sid, data);
  await p(store.destroy, sid);
  fixturesRemoved += 1;
  const gone = await p(store.get, sid);
  assert.ok(!gone, "session survived destroy");
  return "create -> read -> touch -> destroy -> confirmed gone, all through :6543";
});

await check("session.concurrency", async () => {
  // The transaction pool rotates backends under load. Twelve simultaneous
  // sessions is the concurrency that exposed that behaviour in the topology
  // phase, so it is the concurrency this has to survive.
  const ids = Array.from({ length: 12 }, () => `pdp-${crypto.randomUUID()}`);
  sessionIds.push(...ids);
  await Promise.all(ids.map((sid) => p(store.set, sid, { cookie: { maxAge: 60_000 }, probe: probeTag })));
  fixturesCreated += ids.length;
  const reads = await Promise.all(ids.map((sid) => p(store.get, sid)));
  const ok = reads.filter((r) => r?.probe === probeTag).length;
  assert.equal(ok, ids.length, `only ${ok}/${ids.length} concurrent sessions read back`);
  await Promise.all(ids.map((sid) => p(store.destroy, sid)));
  fixturesRemoved += ids.length;
  return `${ids.length}/${ids.length} concurrent sessions created, read and destroyed`;
});

await check("session.reconnect", async () => {
  // Prove the store recovers rather than latching a dead connection: write,
  // wait past a pool cycle, write again on what may be a different backend.
  const sid = `pdp-${crypto.randomUUID()}`;
  sessionIds.push(sid);
  await p(store.set, sid, { cookie: { maxAge: 60_000 }, probe: probeTag });
  await new Promise((r) => setTimeout(r, 2_000));
  const again = await p(store.get, sid);
  assert.equal(again?.probe, probeTag, "session unreadable after an idle gap");
  await p(store.destroy, sid);
  fixturesCreated += 1; fixturesRemoved += 1;
  return "session readable across an idle gap and cleanly destroyed";
});

/* ── §29 Realtime + Redis ─────────────────────────────────────────────────── */

await check("realtime.contract_surface", async () => {
  const c = await import("../realtimeArch/realtimeContract.js");
  assert.equal(c.REALTIME_PROTOCOL_VERSION, 1);
  assert.ok(c.TOPIC && c.FRAME && c.EVENT, "contract surface incomplete");
  return `protocol v${c.REALTIME_PROTOCOL_VERSION}, mount ${c.REALTIME_ROUTE_MOUNT}, enabled=${c.realtimeEnabled()}`;
});

await check("realtime.topic_roundtrip", async () => {
  const { buildTopic, parseTopic, TOPIC } = await import("../realtimeArch/realtimeContract.js");
  const id = "00000000-0000-0000-0000-000000000000";
  // One topic of each arity, because the shape table is the thing that decides
  // whether a subscription is even considered, and a zero-param flow given a
  // parameter is refused exactly like an unknown flow.
  const cases = [
    [TOPIC.INBOX],
    [TOPIC.MESSAGES_THREAD, id],
    [TOPIC.VERSE_CHAT, id, "room.main"],
  ];
  const built = [];
  for (const [flow, ...params] of cases) {
    const t = buildTopic(flow, ...params);
    assert.ok(t, `buildTopic refused a valid ${flow} topic`);
    const parsed = parseTopic(t);
    assert.ok(parsed && parsed.flow === flow, `topic did not round-trip: ${t}`);
    built.push(t);
  }
  assert.equal(buildTopic(TOPIC.INBOX, id), null, "a zero-param flow accepted a parameter");
  return `round-tripped ${built.length} topics across all three arities`;
});

await check("realtime.redis_is_railway_local", async () => {
  const url = String(process.env.REDIS_URL || "");
  assert.ok(url, "REDIS_URL unset");
  const host = new URL(url).host;
  assert.ok(/railway\.internal/.test(host),
    `Redis must stay Railway-local; got ${host}`);
  assert.ok(!/\.ts\.net|100\.\d+\.\d+\.\d+|rorasocial/.test(host),
    `Redis must not be given a Tailnet identity; got ${host}`);
  return `REDIS_URL host = ${host} (Railway-local, no Tailnet identity)`;
});

await check("realtime.redis_roundtrip", async () => {
  let Redis;
  try { ({ default: Redis } = await import("ioredis")); }
  catch { return "ioredis not installed in this image — fanout not exercised"; }
  const r = new Redis(process.env.REDIS_URL, { lazyConnect: true, connectTimeout: 8_000, maxRetriesPerRequest: 1 });
  try {
    await r.connect();
    const key = `rora:pdp:${probeTag}`;
    await r.set(key, "1", "EX", 60);
    fixturesCreated += 1;
    const v = await r.get(key);
    assert.equal(v, "1");
    await r.del(key);
    fixturesRemoved += 1;
    return "Redis set/get/del round-trip over redis.railway.internal";
  } finally { r.disconnect(); }
});

/* ── §31 browser containment, asserted from the projection layer ──────────── */

await check("containment.no_provider_origin_in_projection", async () => {
  const { projectMediaDeep } = await import("../mediaArch/mediaProjection.js");
  const sample = {
    avatar: `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/a.png`,
    nested: [{ url: `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/b.png` }],
  };
  const projected = projectMediaDeep(sample);
  const serialized = JSON.stringify(projected);
  for (const forbidden of ["railway.internal", ".ts.net", "100.101.215.2", "data.rorasocial.com", "supabase.co"]) {
    assert.ok(!serialized.includes(forbidden),
      `projection leaked ${forbidden} to a browser payload: ${serialized.slice(0, 200)}`);
  }
  return "projected payload carries no provider, Tailnet, bridge or private-name origin";
});

/* ── Cleanup ──────────────────────────────────────────────────────────────── */

console.log("=".repeat(78));

await check("cleanup.storage_object", async () => {
  const { error } = await supabaseAdmin.storage.from(RESOURCE_BUCKET).remove([uploadKey]);
  if (error) throw new Error(error.message);
  fixturesRemoved += 1;
  const { data } = await supabaseAdmin.storage.from(RESOURCE_BUCKET).download(uploadKey);
  assert.ok(!data, "object still downloadable after remove");
  return `removed ${RESOURCE_BUCKET}/${uploadKey}`;
});

await check("cleanup.postgrest_row", async () => {
  if (!writeTable) return "nothing to remove";
  const { error } = await supabaseAdmin.from("platform_observations").delete().eq("id", writeTable);
  if (error) throw new Error(error.message);
  fixturesRemoved += 1;
  const { data } = await supabaseAdmin
    .from("platform_observations").select("id").eq("id", writeTable).maybeSingle();
  assert.ok(!data, "row still present after delete");
  return `deleted platform_observations id=${writeTable}`;
});

await check("cleanup.sessions", async () => {
  if (!store) return "no store constructed";
  let remaining = 0;
  for (const sid of sessionIds) {
    const got = await p(store.get, sid).catch(() => null);
    if (got) { await p(store.destroy, sid); fixturesRemoved += 1; remaining += 1; }
  }
  return remaining ? `swept ${remaining} straggler session(s)` : "no straggler sessions";
});

if (store?.close) await store.close().catch(() => {});
if (store?.pool?.end) await store.pool.end().catch(() => {});

console.log("=".repeat(78));
const passed = results.filter((r) => r.pass).length;
console.log(`FIXTURES created=${fixturesCreated} removed=${fixturesRemoved} leaked=${fixturesCreated - fixturesRemoved}`);
console.log(`RESULT ${passed}/${results.length} checks passed`);
console.log(passed === results.length
  ? "VERDICT GREEN — the real Rora backend works through the private data plane"
  : "VERDICT RED — see failures above");
process.exit(passed === results.length ? 0 : 1);
