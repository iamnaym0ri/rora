/**
 * Railway -> tsnet bridge -> OVH: single-flow throughput ladder.
 *
 * Answers one question: which hop imposes the ~35 Mbit/s per-stream ceiling.
 *
 * WHY COLD AND WARM ARE MEASURED SEPARATELY
 *   `tailscale ping` from the VPS shows the first several probes crossing
 *   DERP(sfo) and only later ones going direct. A Tailscale peer relationship
 *   starts relayed and upgrades to a direct path once endpoint discovery
 *   completes. A benchmark that opens a connection and immediately pushes 40 MiB
 *   therefore measures a mixture of both paths and attributes the result to
 *   neither. Running the identical ladder cold and again after sustained warm-up
 *   separates them.
 *
 * WHY THE BRIDGE FETCHES FOR ITSELF TOO
 *   /recon/fetch on the bridge downloads the same object over the same tsnet
 *   stack but never touches the accept loop, the Railway-internal TCP hop, or the
 *   io.Copy pair. Comparing it with the forwarded number is what exonerates or
 *   implicates the bridge's own code, rather than assuming.
 */
import crypto from "node:crypto";

const SUPABASE_URL = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "");
const BUCKET = process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET || "channel-hub-attachments";
const BRIDGE_HEALTH = process.env.BRIDGE_HEALTH_URL || "";
if (/supabase\.co/i.test(SUPABASE_URL)) { console.error("REFUSED: managed"); process.exit(2); }

const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const mbit = (b, ms) => ((b * 8) / (ms / 1000) / 1e6);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const say = (k, v) => console.log(`LAD ${String(k).padEnd(34)} ${v}`);

const SIZES = [["512B", 512], ["64KiB", 65536], ["1MiB", 1048576], ["2.5MiB", 2621440],
               ["5MiB", 5242880], ["10MiB", 10485760], ["40MiB", 41943040]];
const objKey = (label) => `__recon/ladder-${label}.bin`;
const objUrl = (label) => `${SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${objKey(label)}`;

async function seed() {
  const unit = crypto.randomBytes(1048576);
  for (const [label, size] of SIZES) {
    const body = size <= 1048576 ? unit.subarray(0, size)
      : Buffer.concat(Array(Math.ceil(size / 1048576)).fill(unit)).subarray(0, size);
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${objKey(label)}`, {
      method: "POST", headers: { ...H, "content-type": "application/octet-stream", "x-upsert": "true" }, body });
    if (!r.ok && r.status !== 409) console.log(`  seed ${label}: HTTP ${r.status}`);
  }
  console.log(`seeded ${SIZES.length} objects`);
}

/** One bounded GET. A hang is a distinct outcome from a slow success. */
async function get(url, timeoutMs = 120000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const r = await fetch(url, { headers: H, signal: ac.signal });
    const ttfb = performance.now() - t0;
    let n = 0; for await (const c of r.body) n += c.length;
    return { ms: performance.now() - t0, ttfb, bytes: n, status: r.status };
  } catch (e) { return { hung: e.name === "AbortError", err: String(e.message).slice(0, 60), ms: performance.now() - t0 }; }
  finally { clearTimeout(t); }
}

async function ladder(tag, reps = 3) {
  console.log(`\n--- ladder (${tag}) ---`);
  for (const [label] of SIZES) {
    const runs = [];
    for (let i = 0; i < reps; i++) {
      const r = await get(objUrl(label));
      if (r.hung) { say(`${tag} ${label}`, `HUNG after ${r.ms.toFixed(0)}ms`); runs.length = 0; break; }
      if (r.err) { say(`${tag} ${label}`, `ERR ${r.err}`); runs.length = 0; break; }
      runs.push(r);
    }
    if (!runs.length) continue;
    const m = med(runs.map((r) => r.ms));
    const best = runs.reduce((a, b) => (a.ms < b.ms ? a : b));
    say(`${tag} ${label}`,
      `median ${m.toFixed(0)}ms  ${mbit(runs[0].bytes, m).toFixed(1)} Mbit/s  ` +
      `best ${mbit(best.bytes, best.ms).toFixed(1)}  ttfb ${med(runs.map(r=>r.ttfb)).toFixed(0)}ms`);
  }
}

async function warmUp(seconds) {
  // Small, back-to-back requests: enough continuous traffic for endpoint discovery
  // to complete without moving enough bytes to matter.
  const until = Date.now() + seconds * 1000; let n = 0;
  while (Date.now() < until) { await get(objUrl("512B"), 15000); n += 1; }
  console.log(`warm-up: ${n} small requests over ${seconds}s`);
}

async function concurrency() {
  console.log("\n--- concurrency (5 MiB) ---");
  for (const n of [1, 2, 4, 8]) {
    const t0 = performance.now();
    const rs = await Promise.all(Array.from({ length: n }, () => get(objUrl("5MiB"), 180000)));
    const ms = performance.now() - t0;
    if (rs.some((r) => r.hung || r.err)) { say(`${n} stream(s)`, "HUNG/ERR"); continue; }
    const bytes = rs.reduce((a, r) => a + r.bytes, 0);
    say(`${n} stream(s)`, `${ms.toFixed(0)}ms  aggregate ${mbit(bytes, ms).toFixed(1)} Mbit/s  ` +
      `per-stream ${(mbit(bytes, ms) / n).toFixed(1)}`);
  }
}

async function bridgeInternal() {
  if (!BRIDGE_HEALTH) { console.log("\n(no BRIDGE_HEALTH_URL — skipping bridge-internal fetch)"); return; }
  console.log("\n--- bridge-internal tsnet fetch (no forwarding hop, no io.Copy) ---");
  const path = `/storage/v1/object/authenticated/${BUCKET}/${objKey("40MiB")}`;
  try {
    const r = await fetch(`${BRIDGE_HEALTH}/recon/fetch?path=${encodeURIComponent(path)}&n=3`,
      { headers: { "x-recon-apikey": KEY }, signal: AbortSignal.timeout(400000) });
    const j = await r.json();
    say("bridge GOMAXPROCS / NumCPU", `${j.gomaxprocs} / ${j.numcpu}  goroutines=${j.goroutines}  mtu=${j.mtu}`);
    for (const [i, run] of (j.runs || []).entries()) {
      say(`bridge-internal 40MiB #${i + 1}`,
        run.error ? `ERR ${run.error}` : `${run.ms}ms  ${run.mbit_s.toFixed(1)} Mbit/s  ttfb ${run.ttfb_ms}ms  HTTP ${run.http_status}`);
    }
  } catch (e) { console.log("  bridge-internal fetch failed:", String(e.message).slice(0, 120)); }
}

async function sustain(seconds) {
  // A long, steady single stream so the VPS side can be sampled with `ss -ti`
  // while exactly one flow is in progress.
  console.log(`\n--- SUSTAIN START (${seconds}s, single stream, sample the VPS now) ---`);
  const until = Date.now() + seconds * 1000; const rates = [];
  while (Date.now() < until) {
    const r = await get(objUrl("40MiB"), 180000);
    if (r.bytes) rates.push(mbit(r.bytes, r.ms));
  }
  say("sustained single-stream median", `${med(rates).toFixed(1)} Mbit/s over ${rates.length} transfers`);
  console.log("--- SUSTAIN END ---");
}

(async () => {
  console.log(`LADDER gateway=${SUPABASE_URL} mtu=${process.env.PROBE_MTU_LABEL || "?"}`);
  await seed();
  await ladder("COLD", 1);
  await warmUp(45);
  await ladder("WARM", 3);
  await concurrency();
  await bridgeInternal();
  await sustain(120);
  console.log("LADDER-COMPLETE");
})();
