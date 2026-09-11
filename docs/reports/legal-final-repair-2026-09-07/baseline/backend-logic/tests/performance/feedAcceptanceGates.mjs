#!/usr/bin/env node
/**
 * Managed-Supabase acceptance gates — Phase 8.
 *
 * These are the criteria the reconstruction must meet ON MANAGED SUPABASE
 * before the OVH cutover. The point of meeting them here rather than after is
 * that OVH should then improve a healthy system, not mask an unhealthy one — if
 * the cutover is what finally makes these pass, nobody learns which change was
 * responsible.
 *
 * WHAT THIS MEASURES, AND WHAT IT CANNOT
 *
 * This drives the real API path (browser -> Cloudflare -> Railway -> data
 * plane), so it measures what a user experiences. That also means it measures
 * the DEPLOYED build. Running it against a deployment that predates the
 * reconstruction produces the BEFORE column, not a verdict on the new code.
 *
 * The vantage is whatever host runs it. Absolute numbers include that host's
 * WAN, so the before/after comparison must be made from the SAME machine.
 *
 * ⚠ THIS BENCHMARK WRITES IMPRESSIONS.
 * The feed records one impression row per returned item per request, so a
 * sampling run inflates `verse_feed_impressions` for the account it uses. An
 * earlier 24-sample run wrote ~4,140 rows for one user, which both feeds the
 * impression penalty in that user's own feed and makes the table useless as a
 * Trending exposure denominator for a while. Prefer a dedicated benchmark
 * account, keep N modest, and do not run it repeatedly against an account whose
 * feed quality matters.
 *
 * Usage:
 *     node tests/performance/feedAcceptanceGates.mjs
 *     N=12 node tests/performance/feedAcceptanceGates.mjs
 *     LABEL=post-deploy node tests/performance/feedAcceptanceGates.mjs
 *
 * Exit: 0 all gates pass, 1 setup failure, 2 one or more gates failed.
 */

import "dotenv/config";

const API = process.env.API || "https://api.rorasocial.com";
const N = Number(process.env.N || 12);
const GAP_MS = Number(process.env.GAP_MS || 1200);
const LABEL = process.env.LABEL || "unlabelled";
const VERSE_TYPE = process.env.VERSE_TYPE || "aesthetics";
const CTRL_VERSE_ID = process.env.CTRL_VERSE_ID || "219";
const CTRL_VERSE_TYPE = process.env.CTRL_VERSE_TYPE || "aesthetic_club";

/**
 * The gates. `before` is the measured pre-reconstruction number, kept in the
 * file so a reader can see the distance travelled without hunting for a report.
 */
//
// `kind` distinguishes two genuinely different things:
//   improvement    — the target must be TIGHTER than the measured baseline, or
//                    the gate would pass on the unfixed system
//   non_regression — the value must simply not grow; the baseline was already
//                    acceptable and is not what this work set out to change
const GATES = [
  { key: "feed_min",      label: "Aesthetic feed — minimum",      before: 2326,  max: 600,   unit: "ms", kind: "improvement" },
  { key: "feed_p50",      label: "Aesthetic feed — p50",          before: 3265,  max: 800,   unit: "ms", kind: "improvement" },
  { key: "feed_p95",      label: "Aesthetic feed — p95",          before: 5001,  max: 1500,  unit: "ms", kind: "improvement" },
  { key: "focus_p50",     label: "Post Focus shell — p50",        before: 3826,  max: 400,   unit: "ms", kind: "improvement" },
  { key: "ordinary_p50",  label: "Ordinary Verse feed — p50",     before: 1301,  max: 600,   unit: "ms", kind: "improvement" },
  { key: "open_wall_max", label: "Verse-open wall — max",         before: 15888, max: 1500,  unit: "ms", kind: "improvement" },
  // NOTE ON THIS GATE. It measures the API RESPONSE, which is not the quantity
  // the reconstruction set out to reduce. The ~10.5 MB figure from the latency
  // recon is PROVIDER traffic — the pool RPC plus the `select *` feature chunks
  // between Railway and Supabase — and no client-side harness can observe that.
  //
  // The first run of this file made exactly that mistake: it compared a 10.5 MB
  // provider baseline against an 86 KB response and reported "PASS (−99%)" on a
  // build that predates the entire reconstruction. The gate had always passed
  // and measured nothing.
  //
  // So the baseline is now the response size actually measured before the work
  // (87 KB for a 60-item page), and the target only asks that the response does
  // not REGRESS. The provider-traffic budget is verified server-side in
  // semanticRegression.mjs, which can see it.
  { key: "feed_bytes",    label: "Feed response size (not provider traffic)", before: 87_642, max: 150 * 1024, unit: "B", kind: "non_regression" },
];

const jar = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function absorb(res) {
  for (const raw of res.headers.getSetCookie?.() || []) {
    const [kv] = raw.split(";");
    const i = kv.indexOf("=");
    if (i > 0) jar.set(kv.slice(0, i), kv.slice(i + 1));
  }
}
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

/**
 * Every request carries a hard timeout.
 *
 * `fetch` has no default timeout, so a single hung request blocks the whole
 * run indefinitely — which is exactly what happened on the first execution of
 * this file: it printed its header and then produced nothing at all. A
 * benchmark that can hang forever is a bad instrument for measuring latency,
 * and it is worse than a slow one because it yields no partial data.
 *
 * A timed-out request is recorded as the timeout value rather than dropped, so
 * it still counts against the gate. Silently discarding the slowest samples
 * would make the numbers look better the worse the system got.
 */
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 20000);

async function request(method, path, body, extra = {}) {
  const t = performance.now();
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Cookie: cookie(), "Content-Type": "application/json", ...extra },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    absorb(res);
    const text = await res.text();
    return { ms: Math.round(performance.now() - t), status: res.status, bytes: text.length, text };
  } catch (err) {
    const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
    return {
      ms: timedOut ? REQUEST_TIMEOUT_MS : Math.round(performance.now() - t),
      status: timedOut ? 408 : 0,
      bytes: 0,
      text: "",
      error: err?.message || String(err),
    };
  }
}

function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))];
  return { min: s[0], p50: at(0.5), p95: at(0.95), max: s[s.length - 1] };
}

async function sample(label, path, n = N) {
  const ms = [];
  let bytes = 0;
  let status = null;
  let timeouts = 0;
  for (let i = 0; i < n; i++) {
    const r = await request("GET", path);
    ms.push(r.ms);
    if (r.status === 408) timeouts += 1;
    if (r.bytes) bytes = r.bytes;
    status = status === null || status === r.status ? r.status : `${status}/${r.status}`;
    if (i < n - 1) await sleep(GAP_MS);
  }
  const s = { ...stats(ms), bytes, status, timeouts };
  // Progressive output: a hang later in the run cannot erase what was already
  // measured.
  console.log(
    `  measured ${label.padEnd(26)} min=${String(s.min).padStart(6)} p50=${String(s.p50).padStart(6)} ` +
    `p95=${String(s.p95).padStart(6)} bytes=${s.bytes}${timeouts ? `  TIMEOUTS=${timeouts}` : ""}`,
  );
  return s;
}

console.log(`\nManaged-Supabase acceptance gates`);
console.log(`  label   : ${LABEL}`);
console.log(`  api     : ${API}`);
console.log(`  samples : ${N} per endpoint, ${GAP_MS}ms apart`);
console.log(`  started : ${new Date().toISOString()}`);
console.log(`\n  NOTE: this run writes ~${N * 60} impression rows for the benchmark account.\n`);

let res = await request("GET", "/rora/main/csrf");
if (res.status !== 200) {
  console.error(`SETUP FAILED: csrf ${res.status}`);
  process.exit(1);
}
res = await request(
  "POST",
  "/rora/main/login",
  { identifier: process.env.AUTH_ACCOUNT_USERNAME, password: process.env.AUTH_ACCOUNT_PASSWORD },
  { "x-csrf-token": JSON.parse(res.text).token },
);
if (res.status !== 200) {
  console.error(`SETUP FAILED: login ${res.status}`);
  process.exit(1);
}

const health = await request("GET", "/health");
let deployedSha = "unknown";
try { deployedSha = JSON.parse(health.text).deployedSha || "unknown"; } catch { /* informational */ }
console.log(`  deployed: ${deployedSha}\n`);

const measured = {};

const feed = await sample("aesthetic feed", `/verses/feed?verseType=${VERSE_TYPE}&limit=60`);
measured.feed_min = feed.min;
measured.feed_p50 = feed.p50;
measured.feed_p95 = feed.p95;
measured.feed_bytes = feed.bytes;

const ordinary = await sample("ordinary verse feed", `/verses/feed?verseType=${CTRL_VERSE_TYPE}&verseId=${CTRL_VERSE_ID}&limit=60`);
measured.ordinary_p50 = ordinary.p50;

// Post Focus needs a real id from the verse under test.
let postId = process.env.POST_ID || null;
if (!postId) {
  const one = await request("GET", `/verses/feed?verseType=${VERSE_TYPE}&limit=1`);
  try { postId = String(JSON.parse(one.text).items?.[0]?.id || ""); } catch { /* fall through */ }
}
if (postId) {
  const focus = await sample("post focus", `/verses/feed/item?verseType=${VERSE_TYPE}&postId=${postId}`, Math.min(N, 6));
  measured.focus_p50 = focus.p50;
}

// Verse open, all lanes concurrent — the shape that actually reached the 12s
// client timeout. A sequential measurement would miss it entirely.
const LANES = [
  `/verses/feed?verseType=${VERSE_TYPE}&limit=60`,
  `/verses/aesthetics/explore?verseType=${VERSE_TYPE}`,
  `/verses/aesthetic/tracker?verseType=${VERSE_TYPE}`,
  `/verses/settings?verseType=${VERSE_TYPE}`,
  `/verses/activity/unread-count?verseType=${VERSE_TYPE}`,
];
const walls = [];
for (let round = 0; round < Math.max(3, Math.min(N, 5)); round++) {
  const t = performance.now();
  await Promise.all(LANES.map((p) => request("GET", p)));
  walls.push(Math.round(performance.now() - t));
  await sleep(GAP_MS);
}
measured.open_wall_max = Math.max(...walls);

// ── Report ─────────────────────────────────────────────────────────────────
console.log("gate                                 before        now     target   result");
console.log("─".repeat(76));

let failedGates = 0;
const fmt = (v, unit) =>
  v == null ? "—" : unit === "B" ? (v / 1024).toFixed(0) + "KB" : String(v) + "ms";

for (const g of GATES) {
  const now = measured[g.key];
  if (now == null) {
    console.log(`${g.label.padEnd(34)} ${fmt(g.before, g.unit).padStart(8)} ${"—".padStart(10)} ${fmt(g.max, g.unit).padStart(10)}   SKIPPED`);
    continue;
  }
  const pass = now <= g.max;
  if (!pass) failedGates += 1;
  const delta = g.before ? ` (${now < g.before ? "−" : "+"}${Math.abs(Math.round(((g.before - now) / g.before) * 100))}%)` : "";
  console.log(
    `${g.label.padEnd(34)} ${fmt(g.before, g.unit).padStart(8)} ${fmt(now, g.unit).padStart(10)} ${fmt(g.max, g.unit).padStart(10)}   ${pass ? "PASS" : "FAIL"}${pass ? delta : ""}`,
  );
}

console.log("─".repeat(76));
console.log(`\n${GATES.length - failedGates}/${GATES.length} gates pass on ${deployedSha}\n`);

if (failedGates) {
  console.log(
    "A failing gate is only meaningful against a deployment that CONTAINS the\n" +
    "reconstruction. Check the deployed SHA above before drawing a conclusion.\n",
  );
}

process.exit(failedGates === 0 ? 0 : 2);
