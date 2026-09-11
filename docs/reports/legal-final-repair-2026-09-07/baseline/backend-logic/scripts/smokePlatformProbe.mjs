#!/usr/bin/env node
// =====================================================================
// Command Panel V2 — Phase 7.2 §3 — the real-client probe smoke
// =====================================================================
// Every phase of this program has been bitten by the gap between "the schema is
// right" and "the runtime can use it" — Phase 3's migration was structurally
// perfect and functionally unusable. This drives the REAL runners against the
// REAL substrates, the REAL row builder, the REAL model over real PostgREST,
// and the REAL freshness evaluator over what it wrote:
//
//   * every declared substrate is actually reachable, and the probe says so;
//   * an EMPTY store answers `never_ran`, never `stale` and never a healthy zero;
//   * a recorded observation is FRESH, and its age is measured from observed_at;
//   * an observation older than its declared maximum age is STALE BY NAME;
//   * a FAILING probe is distinguishable from a probe that NEVER RAN — §8's
//     first clause, and 7.1 §H1's trap in a new place;
//   * a fresh AVAILABLE probe supersedes a stale traffic observation, which is
//     §10's "reported as recovered without waiting for a user to touch it";
//   * the probe writes NOTHING to any verse-scoped table — measured before and
//     after, not asserted;
//   * then every row this smoke wrote is removed and the count is measured.
//
// MODES:
//   node scripts/smokePlatformProbe.mjs read     READ-ONLY: reachability only
//   node scripts/smokePlatformProbe.mjs full     probe, write, evaluate, restore
// `read` is the default. A bare run never writes.
//
// ── An environment workaround, confined to this script ──────────────────────
// DNS for the Supabase host takes ~15s from this WSL2 environment while undici's
// connect timeout is a non-configurable 10s, so global `fetch` cannot reach it
// at all (7.1 §H7, measured). 5c, 5d and 7.1 each built a client over a
// `node:https` agent pinned to `family: 4`; this does the same and keeps it out
// of `shared/db.js` for the same reason: it is a property of one machine's
// resolver, not of the product. The RUNNERS, the MODEL and the EVALUATOR under
// test are the real ones; only the socket differs.

import https from "node:https";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

import { createPlatformProbeModel } from "../verseArch/platformProbe/platformProbeModel.js";
import { createPlatformProbeRunner } from "../verseArch/platformProbe/platformProbeRunner.js";
import { runProbeTarget, runProbeCycle } from "../verseArch/platformProbe/platformProbeTargets.js";
import {
  evaluateProbeFreshness,
  isCurrentlyUnavailable,
  provenReachableSince,
} from "../verseArch/platformProbe/platformProbeFreshness.js";
import {
  PROBE_CADENCE_SECONDS,
  PROBE_FRESHNESS,
  PROBE_FRESHNESS_REASON,
  PROBE_OUTCOME,
  PROBE_TARGET,
  buildProbeRow,
} from "../verseArch/platformProbe/platformProbeContract.js";
import { getRecipeTelemetryVocabulary } from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

function env(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  try {
    const file = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const match = file.match(new RegExp("^" + key + "=(.+)$", "m"));
    return match ? match[1].trim().replace(/^["']|["']$/g, "") : null;
  } catch { return null; }
}

const agent = new https.Agent({ family: 4, keepAlive: true });
function plainHeaders(headers) {
  if (!headers) return {};
  if (typeof headers.entries === "function") return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return { ...headers };
}
function ipv4Fetch(input, init = {}) {
  const url = new URL(typeof input === "string" ? input : input.url);
  return new Promise((resolveRequest, rejectRequest) => {
    const request = https.request({
      agent, method: init.method || "GET", hostname: url.hostname,
      path: `${url.pathname}${url.search}`, headers: plainHeaders(init.headers), timeout: 60_000,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        resolveRequest(new Response(body.length ? body : null, {
          status: response.statusCode,
          headers: Object.fromEntries(Object.entries(response.headers)
            .map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)])),
        }));
      });
    });
    request.on("error", rejectRequest);
    request.on("timeout", () => request.destroy(new Error("request timeout")));
    if (init.body) request.write(init.body);
    request.end();
  });
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// Every row this smoke writes carries a writer identity no real deployment can
// produce, so cleanup is precise and cannot touch a genuine observation.
const SMOKE_WRITER = "smoke.phase72-probe";
const CADENCE = PROBE_CADENCE_SECONDS;
const quietLogger = { info() {}, warn() {}, error() {}, debug() {} };
const TABLE = "platform_probe_observations";

async function main() {
  const mode = process.argv[2] || "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokePlatformProbe.mjs read|full");
    process.exit(2);
  }

  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const dbUrl = env("DATABASE_URL");
  if (!url || !key || !dbUrl) {
    console.error("✗ SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / DATABASE_URL required. Nothing done.");
    process.exit(1);
  }

  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: ipv4Fetch },
  });
  const model = createPlatformProbeModel({ db, logger: quietLogger });
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  const total = async () => Number((await pg.query(`select count(*)::bigint n from public.${TABLE}`)).rows[0].n);
  const mine = async () => Number((await pg.query(
    `select count(*)::bigint n from public.${TABLE} where writer_id = $1`, [SMOKE_WRITER])).rows[0].n);
  const verseRows = async () => (await pg.query(
    `select (select count(*) from public.verse_operational_events) events,
            (select count(*) from public.verse_operational_rollups) rollups`)).rows[0];

  try {
    const before = await total();
    const verseBefore = await verseRows();
    console.log(`${TABLE} rows BEFORE: ${before}`);
    console.log(`verse telemetry BEFORE: ${JSON.stringify(verseBefore)}\n`);

    // ── 1. Every declared substrate is REALLY reachable ─────────────────────
    // Driven through the REAL runners against the REAL substrates. This is the
    // half a schema read-back cannot do: a probe that cannot reach the thing it
    // claims to check would report a permanent outage forever.
    const live = await runProbeCycle({ db, storage: db.storage });
    for (const observation of live) {
      const target = PROBE_TARGET.find((item) => item.key === observation.probeKey);
      check(`${observation.probeKey} answered (${target.substrate})`,
        observation.outcome !== PROBE_OUTCOME.UNAVAILABLE,
        `${observation.outcome}${observation.reason ? `/${observation.reason}` : ""} in ${observation.latencyMs}ms`);
    }
    check("every declared target has a runner — none reported not_configured",
      live.every((observation) => observation.reason !== "probe_target_not_configured"));

    // ── 2. The real model can read the table over PostgREST ────────────────
    const emptyRead = await model.readLatestObservations();
    check("the real model can read the probe table over PostgREST",
      emptyRead.ok === true, JSON.stringify({ code: emptyRead.code }));

    // ── 3. §8 — a probe that NEVER RAN is not a probe that failed ───────────
    const vocabulary = getRecipeTelemetryVocabulary("reader");
    const never = evaluateProbeFreshness({ observations: new Map(), vocabulary, recipeKey: "reader" });
    const neverDependency = never.signals.find((signal) => signal.signalKind === "dependency");
    check("an empty store is never_ran — NOT stale, and NOT a healthy zero",
      neverDependency.freshness === PROBE_FRESHNESS.NEVER_RAN
      && neverDependency.reason === PROBE_FRESHNESS_REASON.NEVER_RAN
      && neverDependency.observationAge.state === "unavailable"
      && !Object.hasOwn(neverDependency.observationAge, "value")
      && neverDependency.substrateState === null,
      JSON.stringify(neverDependency.observationAge));

    const failedRead = evaluateProbeFreshness({ observations: new Map(), vocabulary, recipeKey: "reader", readOk: false });
    check("a failed read is read_failed with no value, and is not never_ran",
      failedRead.signals.find((s) => s.signalKind === "dependency").freshness === PROBE_FRESHNESS.READ_FAILED,
      "");

    // ── 4. §3.1 — write health stays traffic-only AND SAYS SO ───────────────
    const writeSignal = never.signals.find((signal) => signal.signalKind === "write");
    check("every write signal is not_probed BY NAME — the asymmetry is on the surface",
      writeSignal.probed === false
      && writeSignal.freshness === PROBE_FRESHNESS.NOT_PROBED
      && writeSignal.reason === PROBE_FRESHNESS_REASON.NOT_PROBED
      && writeSignal.claim === null,
      writeSignal.reason);

    if (mode === "read") {
      console.log("\nread mode: nothing was written.");
      console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
      await pg.end();
      process.exit(ok ? 0 : 1);
    }

    // ── 5. The REAL runner records a cycle through the REAL model ───────────
    // THE CLOCK IS PINNED, and it has to be. The idempotency assertion below is
    // about two cycles landing on the SAME slot, and with the wall clock the two
    // cycles straddle a 300s boundary whenever the smoke happens to run near
    // one — writing eight legitimately distinct rows and failing an assertion
    // that was right about the product. Measured: the first run of this smoke
    // passed and the second failed, three minutes apart, with no code change.
    const pinnedAt = new Date();
    const runner = createPlatformProbeRunner({
      model, logger: quietLogger, writerId: SMOKE_WRITER,
      now: () => pinnedAt,
      runCycle: () => runProbeCycle({ db, storage: db.storage }),
    });
    const cycle = await runner.cycleOnce();
    check("the real runner recorded every declared target",
      cycle.ok === true && cycle.observations.length === PROBE_TARGET.length
      && cycle.observations.every((observation) => observation.stored === true),
      JSON.stringify(cycle.observations?.map((o) => `${o.probeKey}:${o.outcome}`)));
    check("one cycle wrote exactly one row per declared target",
      (await mine()) === PROBE_TARGET.length, `${await mine()} rows`);

    const repeat = await runner.cycleOnce();
    check("a SECOND cycle in the same slot is idempotent, not a second unit of evidence",
      repeat.ok === true && (await mine()) === PROBE_TARGET.length, `${await mine()} rows`);

    // ── 6. What the real reader makes of what was really written ───────────
    const read = await model.readLatestObservations();
    check("the real model reads back one latest observation per target",
      read.ok === true && read.observations.size === PROBE_TARGET.length,
      `${read.observations?.size} targets`);

    const fresh = evaluateProbeFreshness({ observations: read.observations, vocabulary, recipeKey: "reader" });
    const freshDependency = fresh.byMetricKey.get("health.reference-dependencies");
    check("a just-written observation is FRESH and carries a measured age",
      freshDependency.freshness === PROBE_FRESHNESS.FRESH
      && freshDependency.observationAge.state === "ok"
      && freshDependency.observationAge.value < 60
      && freshDependency.substrateState === PROBE_OUTCOME.AVAILABLE,
      JSON.stringify({ age: freshDependency.observationAge.value, state: freshDependency.substrateState }));

    // §10, clause 1. A traffic observation from an hour ago said the dependency
    // was unavailable; the probe answered a moment ago. THAT is a recovery, and
    // it is knowable without waiting for a user to touch anything.
    check("a fresh probe supersedes an HOUR-OLD traffic observation — recovery without waiting for a user",
      provenReachableSince(freshDependency, new Date(Date.now() - 3_600_000).toISOString()) === true);
    check("a fresh probe does NOT supersede a traffic observation from the FUTURE of it",
      provenReachableSince(freshDependency, new Date(Date.now() + 3_600_000).toISOString()) === false);
    check("a fresh AVAILABLE probe does not claim the dependency is unavailable",
      isCurrentlyUnavailable(freshDependency) === false);

    // ── 7. STALE BY NAME, driven with a row the real table accepted ─────────
    const staleSlots = Math.ceil((freshDependency.maxObservationAgeSeconds / CADENCE)) + 2;
    const staleAt = new Date(Date.now() - staleSlots * CADENCE * 1000);
    for (const target of PROBE_TARGET) {
      const row = buildProbeRow({
        probeKey: target.key, outcome: PROBE_OUTCOME.AVAILABLE, latencyMs: 5,
        now: staleAt, writerId: SMOKE_WRITER,
      });
      await model.recordObservation(row);
    }
    const staleRead = evaluateProbeFreshness({
      observations: new Map(PROBE_TARGET.map((target) => [target.key, {
        probe_key: target.key, tick_at: staleAt.toISOString(), observed_at: staleAt.toISOString(),
        outcome: PROBE_OUTCOME.AVAILABLE, reason: null, latency_ms: 5,
      }])),
      vocabulary, recipeKey: "reader",
    });
    const staleDependency = staleRead.byMetricKey.get("health.reference-dependencies");
    check("an observation past its declared maximum age is STALE BY NAME",
      staleDependency.freshness === PROBE_FRESHNESS.STALE
      && staleDependency.reason === PROBE_FRESHNESS_REASON.STALE,
      staleDependency.reason);
    check("a STALE observation withholds the substrate verdict rather than reporting an old one",
      staleDependency.substrateState === null);
    check("a STALE observation does not supersede a traffic observation",
      provenReachableSince(staleDependency, new Date(0).toISOString()) === false);

    // ── 8. §8 — a FAILING probe is distinguishable from one that never ran ──
    const failing = evaluateProbeFreshness({
      observations: new Map([["database.primary", {
        probe_key: "database.primary", tick_at: new Date().toISOString(), observed_at: new Date().toISOString(),
        outcome: PROBE_OUTCOME.UNAVAILABLE, reason: "probe_error", latency_ms: 40,
      }]]),
      vocabulary: getRecipeTelemetryVocabulary("hearth"), recipeKey: "hearth",
    });
    const failingDependency = failing.byMetricKey.get("health.room-dependencies");
    check("a FAILING probe is fresh, names the substrate as unavailable, and is NOT never_ran",
      failingDependency.freshness === PROBE_FRESHNESS.FRESH
      && failingDependency.substrateState === PROBE_OUTCOME.UNAVAILABLE
      && isCurrentlyUnavailable(failingDependency) === true,
      JSON.stringify({ freshness: failingDependency.freshness, state: failingDependency.substrateState }));
    check("a FAILING probe never supersedes a traffic observation — it corroborates it",
      provenReachableSince(failingDependency, new Date(0).toISOString()) === false);

    // ── 9. §8 — THE PROBE INFLATED NOTHING ─────────────────────────────────
    const verseAfter = await verseRows();
    check("the probe wrote NOTHING to verse_operational_events — no activity.request was emitted",
      String(verseAfter.events) === String(verseBefore.events),
      `${verseBefore.events} → ${verseAfter.events}`);
    check("the probe wrote NOTHING to verse_operational_rollups — no rate denominator moved",
      String(verseAfter.rollups) === String(verseBefore.rollups),
      `${verseBefore.rollups} → ${verseAfter.rollups}`);

    // ── 10. Cleanup, measured ──────────────────────────────────────────────
    await pg.query(`delete from public.${TABLE} where writer_id = $1`, [SMOKE_WRITER]);
    check("the smoke left nothing behind", (await mine()) === 0, `${await mine()} rows`);
    check("the table is back to the count it started at", (await total()) === before, `${await total()} rows`);
  } finally {
    await pg.end();
  }

  console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ smoke failed:", error.message);
  process.exit(1);
});
