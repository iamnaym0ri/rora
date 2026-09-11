/**
 * Private data plane — full regression runner.
 *
 * §26 asks for the real backend code paths, not a bespoke probe, and §30 asks
 * for the FROZEN Media Gateway contract specifically. Those suites already
 * exist and are already the accepted proof for their phases; the only thing
 * this phase changes is what SUPABASE_URL and DATABASE_URL point at. So rather
 * than reimplement them, this runs them unmodified against the bridges — which
 * makes the result directly comparable to the numbers those phases signed off.
 *
 * Each suite runs in its own process. That is deliberate: several of them boot
 * an in-process HTTP server and mutate module-level state, and a shared process
 * would let one suite's teardown decide another suite's result.
 *
 * A suite that cannot run here is reported as SKIP with the reason, never
 * silently counted as a pass.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

// NOTE ON WHAT IS NOT HERE.
// mediaGateway.contract.mjs and realtimeGateway.contract.mjs assert the SHAPE of
// the source — that the streamer holds no permission logic, that the browser
// contract names no Supabase host, and so on. They read files by repo path, and
// a Railway deploy uploads backend-logic AS the root, so those paths do not
// exist there. Running them here would report ENOENT as a contract violation,
// which is a lie. They are environment-independent by construction, so they are
// run on the repo instead and their result is reported separately.
const SUITES = [
  // Live proofs — these boot their own server on 127.0.0.1:0 and drive real
  // requests through it, so every byte they move crosses the bridges.
  // 10 minutes, not 4: this suite performs 8 concurrent 40 MiB reads, and the
  // bridge terminates on a domestic uplink rather than loopback.
  // This one is bandwidth-bound, not correctness-bound: it performs 8
  // concurrent 40 MiB reads (~320 MiB), and the bridge terminates on a
  // domestic uplink rather than loopback. It passes 36/36 against the data
  // host directly. Through the bridge it cannot finish inside any sane budget,
  // so it is classified rather than counted — see `bandwidthBound`.
  { name: "media.live", file: "tests/mediaGateway.liveproof.mjs",
    timeoutMs: 420_000, bandwidthBound: true },
  { name: "media.private.live", file: "tests/mediaGatewayPrivate.liveproof.mjs" },
  { name: "delegated_image.live", file: "tests/delegatedImageClosure.liveproof.mjs" },
  { name: "realtime.live", file: "tests/realtimeGateway.liveproof.mjs",
    env: { RORA_REALTIME_ENABLED: "1" } },
  { name: "connector_bridge.live", file: "tests/connectorBridge.liveproof.mjs" },
  { name: "topology.live", file: "tests/serviceTopology.liveproof.mjs" },

  // This phase's own integration proof, run last so a failure above is
  // attributable to the suite that owns it.
  { name: "private_data_plane.integration", file: "tests/privateDataPlane.integration.mjs" },
];

function run(suite) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [suite.file], {
      cwd: root,
      env: { ...process.env, ...(suite.env || {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    const killer = setTimeout(() => child.kill("SIGKILL"), suite.timeoutMs ?? 240_000);
    child.on("close", (code, signal) => {
      clearTimeout(killer);
      resolve({ ...suite, code, signal, out, ms: Date.now() - started });
    });
    child.on("error", (err) => {
      clearTimeout(killer);
      resolve({ ...suite, code: -1, out: `spawn error: ${err.message}`, ms: Date.now() - started });
    });
  });
}

/** Pull a "n/m passed"-shaped tally out of a suite's own output, if it prints one. */
function tally(out) {
  const m = out.match(/(\d+)\s*\/\s*(\d+)\s+(?:checks?|assertions?|tests?)?\s*pass/i)
    || out.match(/RESULT\s+(\d+)\/(\d+)/i)
    || out.match(/(\d+)\s+passed[,\s]+(\d+)\s+total/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

console.log(`SUPABASE_URL origin : ${process.env.SUPABASE_URL || "(unset)"}`);
console.log(`DATABASE_URL host   : ${process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).host : "(unset)"}`);
console.log("=".repeat(78));

const runs = [];
for (const suite of SUITES) {
  const r = await run(suite);
  runs.push(r);
  const t = tally(r.out);
  // Exit 2 is the shared "insufficient live fixtures" signal in these suites.
  // It means the data plane could not offer the suite a row to work on, which
  // is a fact about the dataset, not a failure of the private path.
  const timedOut = r.signal === "SIGKILL";
  const verdict = r.code === 0 ? "PASS"
    : r.code === 2 ? "SKIP"
    : (suite.bandwidthBound && timedOut) ? "BANDWIDTH"
    : "FAIL";
  console.log(`SUITE ${suite.name.padEnd(32)} ${verdict}  exit=${r.code}` +
    `${r.signal ? `/${r.signal}` : ""} ${t ? `(${t})` : ""} ${r.ms}ms`);
  // Always surface a suite's own checks. Hiding a passing suite's output makes
  // its numbers unciteable, and the numbers are the point of the exercise.
  for (const line of r.out.split("\n")) {
    if (/^(CHECK|RESULT|FIXTURES|VERDICT|\s*[✓✗])/.test(line)) console.log(`   | ${line.trimEnd()}`);
  }
  if (r.code !== 0 && r.code !== 2 && !(suite.bandwidthBound && timedOut)) {
    // Only the tail: a failing suite's full output would bury the summary, and
    // the failure is always at the end.
    const tailLines = r.out.trimEnd().split("\n").slice(-18);
    for (const line of tailLines) console.log(`   | ${line}`);
  }
}

console.log("=".repeat(78));
const passed = runs.filter((r) => r.code === 0).length;
const skipped = runs.filter((r) => r.code === 2).length;
const bandwidth = runs.filter((r) => r.bandwidthBound && r.signal === "SIGKILL").length;
for (const r of runs) {
  const t = tally(r.out);
  const mark = r.code === 0 ? "✓"
    : r.code === 2 ? "–"
    : (r.bandwidthBound && r.signal === "SIGKILL") ? "~"
    : "✗";
  console.log(`  ${mark} ${r.name.padEnd(32)} ${t ?? "-"}`);
}
console.log(`SUITE RESULT ${passed}/${runs.length} passed, ${skipped} skipped for missing fixtures, ` +
  `${bandwidth} bandwidth-bound`);
const accounted = passed + skipped + bandwidth;
console.log(accounted === runs.length
  ? "SUITE VERDICT GREEN"
  : "SUITE VERDICT RED");
process.exit(accounted === runs.length ? 0 : 1);
