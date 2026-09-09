#!/usr/bin/env node
/**
 * Feed latency baseline — managed vs OVH comparison harness.
 *
 * Produced by the pre-cutover latency attribution recon
 * (docs/archive/2026-09-09-consolidation/reports/infrastructure/pre-cutover-latency-attribution-recon.md).
 *
 * The point of this script is that it is run UNCHANGED before and after the
 * managed-Supabase -> OVH cutover, from the same vantage, against the same
 * account and the same Verse, so the two runs are comparable. Do not "improve"
 * the endpoint list, sample count or ordering between the two runs — that is
 * what makes the second number meaningful.
 *
 * It is strictly read-only: every measured request is a GET. The only writes it
 * performs are the login/logout it needs to hold an authenticated session.
 *
 * Two layers are measured, because the recon showed they attribute differently:
 *
 *   API layer  — the user-visible endpoints, through Cloudflare and Railway.
 *   DATA layer — the individual provider operations the Aesthetic Feed makes,
 *                so provider round-trip cost can be separated from handler
 *                composition. Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *                and is skipped when they are absent.
 *
 * Usage:
 *   node tests/performance/feedLatencyBaseline.mjs
 *   N=24 node tests/performance/feedLatencyBaseline.mjs
 *   API=https://api.rorasocial.com N=10 node tests/performance/feedLatencyBaseline.mjs
 *   LABEL=post-ovh node tests/performance/feedLatencyBaseline.mjs > post-ovh.txt
 *
 * Environment:
 *   API        base API origin              (default https://api.rorasocial.com)
 *   N          samples per endpoint         (default 12)
 *   GAP_MS     spacing between samples      (default 1500; keep it, the point
 *              is to measure latency, not to load-test production)
 *   LABEL      free-text tag printed in the header
 *   VERSE_TYPE predefined verse under test  (default aesthetics)
 *   CTRL_VERSE_ID / CTRL_VERSE_TYPE  ordinary-Verse control
 *   POST_ID    Post Focus target            (default: newest post in the verse)
 *
 * Credentials come from backend-logic/.env exactly as the other probes do:
 *   AUTH_ACCOUNT_USERNAME / AUTH_ACCOUNT_PASSWORD
 *
 * Exit codes: 0 = measured, 1 = could not authenticate or reach the API.
 */

import "dotenv/config";

const API = process.env.API || "https://api.rorasocial.com";
const N = Number(process.env.N || 12);
const GAP_MS = Number(process.env.GAP_MS || 1500);
const LABEL = process.env.LABEL || "unlabelled";
const VERSE_TYPE = process.env.VERSE_TYPE || "aesthetics";
const CTRL_VERSE_ID = process.env.CTRL_VERSE_ID || "219";
const CTRL_VERSE_TYPE = process.env.CTRL_VERSE_TYPE || "aesthetic_club";

const jar = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function absorbCookies(res) {
  for (const raw of res.headers.getSetCookie?.() || []) {
    const [kv] = raw.split(";");
    const i = kv.indexOf("=");
    if (i > 0) jar.set(kv.slice(0, i), kv.slice(i + 1));
  }
}
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

async function request(method, path, body, extraHeaders = {}) {
  const started = performance.now();
  const res = await fetch(API + path, {
    method,
    headers: { Cookie: cookieHeader(), "Content-Type": "application/json", ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  absorbCookies(res);
  const text = await res.text();
  return { ms: Math.round(performance.now() - started), status: res.status, bytes: text.length, text };
}

function summarise(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { n: sorted.length, min: sorted[0], p50: at(0.5), p90: at(0.9), p95: at(0.95), max: sorted[sorted.length - 1] };
}

function row(label, s, extra = "") {
  console.log(
    label.padEnd(38) +
      String(s.n).padStart(4) +
      String(s.min).padStart(8) +
      String(s.p50).padStart(8) +
      String(s.p90).padStart(8) +
      String(s.p95).padStart(8) +
      String(s.max).padStart(8) +
      (extra ? "   " + extra : ""),
  );
}
const header = () =>
  console.log("\n" + "measurement".padEnd(38) + "   n" + "     min" + "     p50" + "     p90" + "     p95" + "     max");

async function sampleEndpoint(label, path) {
  const ms = [];
  let status = null;
  let bytes = 0;
  for (let i = 0; i < N; i++) {
    const r = await request("GET", path);
    ms.push(r.ms);
    status = status === null || status === r.status ? r.status : `${status}/${r.status}`;
    bytes = r.bytes;
    if (i < N - 1) await sleep(GAP_MS);
  }
  row(label, summarise(ms), `status=${status} bytes=${bytes}`);
  return ms;
}

// ── authenticate ───────────────────────────────────────────────────────────
console.log(`# Rora feed latency baseline`);
console.log(`# label      : ${LABEL}`);
console.log(`# api        : ${API}`);
console.log(`# samples    : ${N} per endpoint, ${GAP_MS}ms apart`);
console.log(`# started    : ${new Date().toISOString()}`);

let res = await request("GET", "/rora/main/csrf");
if (res.status !== 200) {
  console.error(`FATAL: csrf bootstrap returned ${res.status}`);
  process.exit(1);
}
res = await request(
  "POST",
  "/rora/main/login",
  { identifier: process.env.AUTH_ACCOUNT_USERNAME, password: process.env.AUTH_ACCOUNT_PASSWORD },
  { "x-csrf-token": JSON.parse(res.text).token },
);
if (res.status !== 200) {
  console.error(`FATAL: login returned ${res.status} — ${res.text.slice(0, 200)}`);
  process.exit(1);
}
const health = await request("GET", "/health");
try {
  console.log(`# deployedSha: ${JSON.parse(health.text).deployedSha}`);
} catch { /* health shape is informational only */ }

// Post Focus needs a real post id in the verse under test.
let postId = process.env.POST_ID || null;
if (!postId) {
  const feed = await request("GET", `/verses/feed?verseType=${VERSE_TYPE}&limit=1`);
  try { postId = String(JSON.parse(feed.text).items?.[0]?.id || ""); } catch { /* fall through */ }
}

// ── API layer ──────────────────────────────────────────────────────────────
console.log(`\n## API layer (browser -> Cloudflare -> Railway -> data plane)`);
header();
await sampleEndpoint("CONTROL /rora/main/me", "/rora/main/me");
await sampleEndpoint(`CONTROL settings (${VERSE_TYPE})`, `/verses/settings?verseType=${VERSE_TYPE}`);
await sampleEndpoint(
  `CONTROL ordinary verse feed (${CTRL_VERSE_ID})`,
  `/verses/feed?verseType=${CTRL_VERSE_TYPE}&verseId=${CTRL_VERSE_ID}&limit=60`,
);
await sampleEndpoint("T1 aesthetic feed limit=60", `/verses/feed?verseType=${VERSE_TYPE}&limit=60`);
await sampleEndpoint("T1 aesthetic feed limit=30", `/verses/feed?verseType=${VERSE_TYPE}&limit=30`);
if (postId) {
  await sampleEndpoint("T1 post focus", `/verses/feed/item?verseType=${VERSE_TYPE}&postId=${postId}`);
} else {
  console.log("T1 post focus".padEnd(38) + "   skipped (no post id resolved)");
}
await sampleEndpoint("T1 aesthetic explore", `/verses/aesthetics/explore?verseType=${VERSE_TYPE}`);
await sampleEndpoint("T3 aesthetic tracker", `/verses/aesthetic/tracker?verseType=${VERSE_TYPE}`);

// ── concurrent verse open ──────────────────────────────────────────────────
// The recon showed the feed lane only reaches the client's 12s timeout when it
// competes with the other verse-open lanes, so the concurrent shape is part of
// the baseline rather than an afterthought.
console.log(`\n## Verse open (all lanes concurrent, as the browser issues them)`);
const LANES = [
  ["feed", `/verses/feed?verseType=${VERSE_TYPE}&limit=60`],
  ["explore", `/verses/aesthetics/explore?verseType=${VERSE_TYPE}`],
  ["tracker", `/verses/aesthetic/tracker?verseType=${VERSE_TYPE}`],
  ["settings", `/verses/settings?verseType=${VERSE_TYPE}`],
  ["activity-unread", `/verses/activity/unread-count?verseType=${VERSE_TYPE}`],
];
const walls = [];
for (let round = 0; round < Math.max(3, Math.min(N, 6)); round++) {
  const started = performance.now();
  const lanes = await Promise.all(LANES.map(async ([name, path]) => ({ name, ...(await request("GET", path)) })));
  const wall = Math.round(performance.now() - started);
  walls.push(wall);
  const slowest = lanes.reduce((a, b) => (b.ms > a.ms ? b : a));
  console.log(
    `  round ${round + 1}: wall=${String(wall).padStart(6)}ms  slowest=${slowest.name} (${slowest.ms}ms)` +
      (wall > 12000 ? "   <<< EXCEEDS THE 12s CLIENT TIMEOUT" : wall > 8000 ? "   <<< near the 12s client timeout" : ""),
  );
  await sleep(GAP_MS);
}
header();
row("VERSE OPEN wall time", summarise(walls));

// ── DATA layer ─────────────────────────────────────────────────────────────
const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) {
  console.log("\n## Data layer — SKIPPED (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set)");
} else {
  console.log(`\n## Data layer (direct provider operations behind the Aesthetic Feed)`);
  const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
  const timed = async (fn) => { const t = performance.now(); const out = await fn(); return { ms: Math.round(performance.now() - t), out }; };

  const poolSamples = [];
  let ids = [];
  let poolBytes = 0;
  for (let i = 0; i < Math.min(N, 6); i++) {
    const { ms, out } = await timed(async () => {
      const r = await fetch(`${SB}/rest/v1/rpc/all_verse_posts_with_users_and_likes`, {
        method: "POST",
        // `count=exact` makes the PostgREST row cap visible in content-range,
        // which is the point of printing it at all.
        headers: { ...H, Prefer: "count=exact" },
        body: JSON.stringify({ p_user_id: 28, p_verse_subaccount_id: 1 }),
      });
      const body = await r.text();
      return { body, range: r.headers.get("content-range") };
    });
    poolSamples.push(ms);
    poolBytes = out.body.length;
    if (!ids.length) { try { ids = JSON.parse(out.body).map((p) => p.id); } catch { /* ignore */ } }
    if (i === 0) console.log(`  feed pool content-range: ${out.range}  (PostgREST row cap applies)`);
    await sleep(GAP_MS);
  }
  header();
  row("DATA feed pool RPC", summarise(poolSamples), `${(poolBytes / 1048576).toFixed(2)}MB`);

  if (ids.length) {
    const chunks = [];
    for (let i = 0; i < ids.length; i += 400) chunks.push(ids.slice(i, i + 400));
    const readChunk = (c) =>
      fetch(`${SB}/rest/v1/verse_feed_post_features?select=*&verse_type=eq.${VERSE_TYPE}&post_id=in.(${c.join(",")})`, { headers: H })
        .then((r) => r.text());

    const serial = [];
    const parallel = [];
    let featBytes = 0;
    for (let i = 0; i < Math.min(N, 4); i++) {
      const s = await timed(async () => { let b = 0; for (const c of chunks) b += (await readChunk(c)).length; return b; });
      serial.push(s.ms); featBytes = s.out;
      const p = await timed(() => Promise.all(chunks.map(readChunk)));
      parallel.push(p.ms);
      await sleep(GAP_MS);
    }
    row(`DATA features ${chunks.length} chunks SERIAL`, summarise(serial), `${(featBytes / 1048576).toFixed(2)}MB`);
    row(`DATA features ${chunks.length} chunks PARALLEL`, summarise(parallel), "the shipped shape after this recon");
    console.log(`\n  Total provider bytes per Aesthetic Feed request: ~${((poolBytes + featBytes) / 1048576).toFixed(2)} MB`);
  }
}

console.log(`\n# finished   : ${new Date().toISOString()}`);
console.log(`# Re-run this file unchanged after the OVH cutover and diff the two outputs.`);
