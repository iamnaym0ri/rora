/**
 * Raw Railway -> OVH TCP throughput, with Tailscale entirely out of the path.
 *
 * This is the only measurement that can distinguish "the WAN between Railway and
 * OVH cannot carry more on one flow" from "the tunnel cannot". Everything else in
 * this recon has narrowed the ceiling to the path; without this number, attributing
 * it to tsnet would still be an assumption.
 *
 * The origin it talks to is a throwaway server that serves synthetic zero bytes and
 * has no access to any Rora data. It is reachable only from Railway's egress range
 * and only for the duration of this run.
 */
const RAW = process.env.RAW_BENCH_URL;
if (!RAW) { console.log("RAW no RAW_BENCH_URL set"); process.exit(0); }
const mbit = (b, ms) => ((b * 8) / (ms / 1000) / 1e6).toFixed(1);
(async () => {
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    try {
      const r = await fetch(RAW, { signal: AbortSignal.timeout(120000) });
      const ttfb = performance.now() - t0;
      let n = 0; for await (const c of r.body) n += c.length;
      const ms = performance.now() - t0;
      console.log(`RAW run${i + 1} ${ms.toFixed(0)}ms ${n} bytes ${mbit(n, ms)} Mbit/s ttfb ${ttfb.toFixed(0)}ms`);
    } catch (e) { console.log(`RAW run${i + 1} FAILED ${e.message}`); }
  }
  console.log("RAW-COMPLETE");
})();
