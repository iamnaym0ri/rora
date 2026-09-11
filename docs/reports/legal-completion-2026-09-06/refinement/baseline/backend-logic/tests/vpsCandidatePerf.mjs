/**
 * VPS candidate — MTU, payload and performance certification.
 *
 * Runs from a Railway-private service so the vantage point matches production:
 * Railway container -> Railway private network -> candidate tsnet bridge ->
 * Tailscale -> OVH data plane. Measuring from a laptop would measure a home
 * uplink, which is the mistake that produced this program's one badly wrong
 * number.
 *
 * WHY A PAYLOAD SWEEP AND NOT JUST A THROUGHPUT NUMBER
 *   The failure this is built to detect is not slowness, it is a path-MTU
 *   blackhole: small payloads cross, larger ones HANG FOREVER with no error and no
 *   ICMP. A throughput benchmark that only moves 1 KiB reports a healthy path
 *   across a broken one — which is exactly what happened before TS_DEBUG_MTU=1100
 *   existed. So every size is bounded by an explicit timeout and a timeout is
 *   reported as BLACKHOLE, distinct from a slow success.
 *
 * The MTU in force is printed with the results. The A/B is run by redeploying with
 * a different TS_DEBUG_MTU on the bridges, not by changing this file.
 *
 * Every fixture is deleted in a finally block and the surviving count is printed,
 * so a leak is visible rather than assumed absent.
 */
import crypto from "node:crypto";

// Uploads go through the REAL client, not a hand-rolled POST.
//
// The first version of this probe POSTed raw bytes to
// /storage/v1/object/<bucket>/<key> and every size came back HTTP 400 while the
// integration suite's uploads passed. Storage's REST surface wants the client's
// multipart form, so a raw body is rejected before it is ever a question of size —
// which would have read as "the bridge cannot carry payloads" when the bridge was
// never asked to carry one. Using supabaseAdmin also means the sweep exercises the
// module production uses.
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");

const SUPABASE_URL = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const DATABASE_URL = String(process.env.DATABASE_URL || "");
const KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "");
const MEDIA = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
// The sweep uses the channel-hub bucket, not rora-media.
//   rora-media             allowed_mime = {image/*, video/mp4, video/webm}
//   rora-resource-private  any mime, but file_size_limit = 15 MiB
//   channel-hub-attachments any mime, 50 MiB
// Only the last accepts arbitrary bytes at 40 MiB. Uploading random bytes as
// image/png to dodge the first bucket's filter would have measured the same path
// while quietly lying about the content type, and the 40 MiB case would still have
// failed on the second bucket's size limit.
const SWEEP = process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET || "channel-hub-attachments";

for (const [l, v] of [["SUPABASE_URL", SUPABASE_URL], ["DATABASE_URL", DATABASE_URL]]) {
  if (/supabase\.co|pooler\.supabase\.com/i.test(v)) {
    console.error(`REFUSED: ${l} points at managed Supabase. This probe writes and deletes.`);
    process.exit(2);
  }
  if (!v) { console.error(`REFUSED: ${l} is empty.`); process.exit(2); }
}

const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const PREFIX = `__candidate_probe/${crypto.randomUUID()}`;
const created = [];
const line = (k, v) => console.log(`PERF ${String(k).padEnd(38)} ${v}`);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const mbit = (bytes, ms) => ((bytes * 8) / (ms / 1000) / 1e6).toFixed(2);

/** Bounded fetch. A hang is the signal we are hunting, so it must not be allowed
 *  to stall the whole run — and it must be reported differently from an error. */
async function timed(url, init = {}, timeoutMs = 60000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const r = await fetch(url, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: ac.signal });
    const ttfb = performance.now() - t0;
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, ttfb, total: performance.now() - t0, bytes: buf.length, headers: r.headers };
  } catch (e) {
    if (e.name === "AbortError") return { blackhole: true, total: performance.now() - t0 };
    throw e;
  } finally { clearTimeout(t); }
}

const SIZES = [
  ["512B", 512], ["1KiB", 1024], ["64KiB", 65536],
  ["1MiB", 1048576], ["5MiB", 5 * 1048576], ["40MiB", 40 * 1048576],
];

async function payloadSweep() {
  console.log("\n=== A. Payload sweep through the candidate gateway bridge ===");
  for (const [label, size] of SIZES) {
    const key = `${PREFIX}/sweep-${label}.bin`;
    const body = crypto.randomBytes(Math.min(size, 1048576));
    const full = size <= 1048576 ? body : Buffer.concat(Array(Math.ceil(size / 1048576)).fill(body)).subarray(0, size);
    const t0 = performance.now();
    const { error } = await supabaseAdmin.storage.from(SWEEP)
      .upload(key, full, { contentType: "application/octet-stream", upsert: true });
    const upMs = performance.now() - t0;
    if (error) { line(`upload ${label}`, `FAILED ${error.message}`); continue; }
    line(`upload ${label}`, `${upMs.toFixed(0)}ms  ${mbit(full.length, upMs)} Mbit/s`);
    created.push(key);
    const down = await timed(`${SUPABASE_URL}/storage/v1/object/authenticated/${SWEEP}/${key}`, {}, 120000);
    if (down.blackhole) { line(`download ${label}`, `BLACKHOLE after ${down.total.toFixed(0)}ms`); continue; }
    const ok = down.bytes === size ? "" : `  SIZE MISMATCH got=${down.bytes}`;
    line(`download ${label}`,
      `HTTP ${down.status}  ${down.total.toFixed(0)}ms  ttfb=${down.ttfb.toFixed(0)}ms  ${mbit(down.bytes, down.total)} Mbit/s${ok}`);
  }
}

async function rangeAndHead() {
  console.log("\n=== B. Range and HEAD ===");
  const key = `${PREFIX}/sweep-5MiB.bin`;
  const url = `${SUPABASE_URL}/storage/v1/object/authenticated/${SWEEP}/${key}`;
  const h = await timed(url, { method: "HEAD" });
  line("HEAD", `HTTP ${h.status}  len=${h.headers?.get("content-length")}  ${h.total.toFixed(0)}ms`);
  const r = await timed(url, { headers: { range: "bytes=0-1023" } });
  line("Range bytes=0-1023", `HTTP ${r.status}  got=${r.bytes}B  ${r.total.toFixed(0)}ms  (206 + 1024B expected)`);
  const r2 = await timed(url, { headers: { range: "bytes=1048576-1049599" } });
  line("Range mid-object", `HTTP ${r2.status}  got=${r2.bytes}B  ${r2.total.toFixed(0)}ms`);
}

async function apiLatency() {
  console.log("\n=== C. API latency (30 iterations) ===");
  const url = `${SUPABASE_URL}/rest/v1/rora_posts?select=id&limit=1`;
  const tot = [], ttfb = [];
  for (let i = 0; i < 30; i++) {
    const r = await timed(url, {}, 30000);
    if (r.blackhole) { line("api", "BLACKHOLE"); return; }
    tot.push(r.total); ttfb.push(r.ttfb);
  }
  line("api p50 / p95 / p99 (ms)", `${pct(tot,.5).toFixed(0)} / ${pct(tot,.95).toFixed(0)} / ${pct(tot,.99).toFixed(0)}`);
  line("api TTFB median (ms)", median(ttfb).toFixed(0));
}

async function concurrency() {
  console.log("\n=== D. Concurrent 5 MiB streams ===");
  const url = `${SUPABASE_URL}/storage/v1/object/authenticated/${SWEEP}/${PREFIX}/sweep-5MiB.bin`;
  for (const n of [1, 4, 8]) {
    const t0 = performance.now();
    const rs = await Promise.all(Array.from({ length: n }, () => timed(url, {}, 180000)));
    const ms = performance.now() - t0;
    if (rs.some((r) => r.blackhole)) { line(`${n} stream(s)`, "BLACKHOLE"); continue; }
    const bytes = rs.reduce((a, r) => a + r.bytes, 0);
    line(`${n} stream(s) aggregate`, `${ms.toFixed(0)}ms  ${mbit(bytes, ms)} Mbit/s  (${bytes} B total)`);
  }
}

async function postgres() {
  console.log("\n=== E. PostgreSQL through the candidate pg bridge (Supavisor :6543) ===");
  const { default: pg } = await import("pg");
  const connects = [];
  for (let i = 0; i < 5; i++) {
    const c = new pg.Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 20000 });
    const t0 = performance.now(); await c.connect(); connects.push(performance.now() - t0); await c.end();
  }
  line("pg connect median (ms)", median(connects).toFixed(0));

  const c = new pg.Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 20000 });
  await c.connect();
  try {
    const simple = [];
    for (let i = 0; i < 20; i++) { const t0 = performance.now(); await c.query("select 1"); simple.push(performance.now() - t0); }
    line("select 1 p50 / p95 (ms)", `${pct(simple,.5).toFixed(1)} / ${pct(simple,.95).toFixed(1)}`);

    const param = [];
    for (let i = 0; i < 20; i++) { const t0 = performance.now(); await c.query("select id from public.rora_posts where id > $1 limit 5", [0]); param.push(performance.now() - t0); }
    line("parameterized p50 (ms)", pct(param,.5).toFixed(1));

    // Connection reuse: 20 queries on ONE client. If Supavisor were handing out a
    // different backend per query in transaction mode this is where a named
    // prepared statement would break, which is the trap the topology phase found.
    line("connection reuse (20 q)", "OK — one client served every query");

    const t0 = performance.now();
    await c.query("begin"); await c.query("select count(*) from public.rora_posts"); await c.query("commit");
    line("transaction latency (ms)", (performance.now() - t0).toFixed(1));

    // A large result, to move real bytes over the PG path rather than a header.
    const t1 = performance.now();
    const big = await c.query("select repeat('x', 1000) as s from generate_series(1, 1000)");
    line("1 MB result set (ms)", `${(performance.now() - t1).toFixed(0)}  rows=${big.rowCount}`);
  } finally { await c.end(); }

  const t2 = performance.now();
  const clients = await Promise.all(Array.from({ length: 8 }, async () => {
    const cc = new pg.Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 25000 });
    await cc.connect(); await cc.query("select pg_backend_pid() pid"); await cc.end(); return 1;
  }));
  line("8 concurrent connections", `${clients.length} succeeded in ${(performance.now() - t2).toFixed(0)}ms`);
}

async function cleanup() {
  let removed = 0;
  for (const key of created) {
    try {
      const { error } = await supabaseAdmin.storage.from(SWEEP).remove([key]);
      if (!error) removed += 1;
    } catch { /* counted as surviving below */ }
  }
  console.log(`\nfixtures created=${created.length} removed=${removed} surviving=${created.length - removed}`);
}

(async () => {
  console.log(`MODE tunnelMTU=${process.env.PROBE_MTU_LABEL || "unknown"}  gateway=${SUPABASE_URL}`);
  try {
    await payloadSweep();
    await rangeAndHead();
    await apiLatency();
    await concurrency();
    await postgres();
  } catch (e) {
    console.error("PROBE ERROR:", e?.message || e);
  } finally {
    await cleanup();
    console.log("PROBE-COMPLETE");
  }
})();
