// =====================================================================
// Command Panel V2 — Phase 7.2 — probes, latency and closeout contract
// =====================================================================
// Pure. No database, no network. Everything here is driven with fixtures so a
// failure is a statement about the code rather than about the environment.
//
// The live halves are elsewhere and are not duplicated here:
//   scripts/applyPlatformProbeObservations.mjs verify   the store, read back
//   scripts/smokePlatformProbe.mjs full                 the real runners,
//                                                       the real model over
//                                                       real PostgREST, and the
//                                                       real freshness evaluator
//
// §8's clauses are the spine of this file and each is named where it is proven.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
  PROBE_CADENCE_SECONDS,
  PROBE_CLAIM,
  PROBE_FRESHNESS,
  PROBE_FRESHNESS_REASON,
  PROBE_OUTCOME,
  PROBE_REASON,
  PROBE_SUBSTRATE,
  PROBE_TARGET,
  PROBE_TARGET_KEYS,
  SIGNAL_PROBE_BINDING,
  buildProbeRow,
  isKnownProbeKey,
  probeTargetsForSignal,
  slotFor,
} from "../verseArch/platformProbe/platformProbeContract.js";
import {
  evaluateProbeFreshness,
  isCurrentlyUnavailable,
  provenReachableSince,
} from "../verseArch/platformProbe/platformProbeFreshness.js";
import { createPlatformProbeRunner } from "../verseArch/platformProbe/platformProbeRunner.js";
import { PROBE_RUNNER, runProbeTarget } from "../verseArch/platformProbe/platformProbeTargets.js";
import { readProbeFreshness } from "../verseArch/platformProbe/platformProbeReader.js";
import {
  CLAIM_STATUS,
  CLAIM_TOKEN,
  HEALTH_CLAIM_DECLARATION,
  WITHHELD_REASON,
  evaluateOperationalHealthClaims,
} from "../verseArch/operationalTelemetry/operationalHealthClaims.js";
import {
  HEALTH_DIAGNOSTICS_REASON,
  HEALTH_DIAGNOSTICS_VERSION,
  HEALTH_MEASURE,
  buildOperationalHealthDiagnostics,
} from "../verseArch/operationalTelemetry/operationalHealthDiagnostics.js";
import { foldOperationalEvents } from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import { listRecipeTelemetryVocabularies, getRecipeTelemetryVocabulary }
  from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import {
  CHANNEL_POSTING_RESTRICTION,
  channelPolicyAllows,
  resolveChannelPostingRestriction,
  resolveChannelPostingState,
} from "../verseArch/services/channelHubChatAuthority.js";
import { VERSE_CHANNEL_POLICY_VALUES, VERSE_CHANNEL_POLICY_INVALID } from "../verseArch/verseModel.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = (relative) => readFileSync(resolve(__dirname, "../..", relative), "utf8");

let passed = 0;
const failures = [];
function check(label, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${label}`);
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`FAIL ${label}\n     ${error.message}`);
  }
}
async function checkAsync(label, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${label}`);
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`FAIL ${label}\n     ${error.message}`);
  }
}

const HOUR = 3_600_000;
const NOW = new Date("2026-08-21T12:00:00.000Z");
const MAX_AGE = DEFAULT_MAX_OBSERVATION_AGE_SECONDS;

const READER = getRecipeTelemetryVocabulary("reader");
const HEARTH = getRecipeTelemetryVocabulary("hearth");

function observation({
  probeKey,
  outcome = PROBE_OUTCOME.AVAILABLE,
  reason = null,
  ageSeconds = 30,
  latencyMs = 40,
}) {
  const at = new Date(NOW.getTime() - ageSeconds * 1000).toISOString();
  return [probeKey, {
    probe_key: probeKey, tick_at: at, observed_at: at,
    outcome, reason, latency_ms: latencyMs,
  }];
}

const allFresh = (extra = {}) => new Map(PROBE_TARGET_KEYS.map((key) => observation({ probeKey: key, ...extra })));

const freshnessFor = (vocabulary, observations, options = {}) => evaluateProbeFreshness({
  observations, vocabulary, recipeKey: vocabulary.recipeKey, now: NOW, ...options,
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 / §3 — the declaration
// ─────────────────────────────────────────────────────────────────────────────

check("every declared health signal of every catalog recipe has a binding entry", () => {
  let signals = 0;
  for (const vocabulary of listRecipeTelemetryVocabularies()) {
    const binding = SIGNAL_PROBE_BINDING[vocabulary.recipeKey];
    assert.ok(binding, `${vocabulary.recipeKey} declares a probe binding`);
    for (const signal of vocabulary.healthSignals) {
      signals += 1;
      assert.ok(Object.hasOwn(binding, signal.key),
        `${vocabulary.recipeKey}.${signal.key} is named in the binding — an unnamed signal reads as a GAP, not as a decision`);
    }
    for (const key of Object.keys(binding)) {
      assert.ok(vocabulary.healthSignals.some((signal) => signal.key === key),
        `${vocabulary.recipeKey}.${key} is bound but not declared — the binding has drifted ahead of the catalog`);
    }
  }
  // The brief's count, re-measured rather than quoted.
  assert.equal(signals, 21);
});

check("NO write signal is probed, in any recipe — §3.1's asymmetry, in the declaration", () => {
  for (const vocabulary of listRecipeTelemetryVocabularies()) {
    for (const signal of vocabulary.healthSignals.filter((item) => item.kind === "write")) {
      assert.deepEqual(probeTargetsForSignal(vocabulary.recipeKey, signal.key), [],
        `${vocabulary.recipeKey}.${signal.key} binds to nothing`);
    }
  }
});

check("every bound target key resolves to a declared target that has a runner", () => {
  for (const [recipeKey, binding] of Object.entries(SIGNAL_PROBE_BINDING)) {
    for (const [signalKey, keys] of Object.entries(binding)) {
      for (const key of keys) {
        assert.ok(isKnownProbeKey(key), `${recipeKey}.${signalKey} → ${key} is a declared target`);
        assert.equal(typeof PROBE_RUNNER[key], "function",
          `${key} has a runner — a bound target with no runner would report a permanent outage`);
      }
    }
  }
  for (const target of PROBE_TARGET) {
    assert.ok(Object.values(PROBE_SUBSTRATE).includes(target.substrate), target.key);
    assert.ok(Number.isFinite(target.maxObservationAgeSeconds) && target.maxObservationAgeSeconds > 0, target.key);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §2.5 / §8 — A PROBE DOES NOT INFLATE ANYTHING
//
// This is the clause §10 says is "the one most likely to be got wrong quietly",
// and the guard that works against it is the one that reads the literal source —
// 7.1 §H9's lesson, applied before the defect rather than after it.
// ─────────────────────────────────────────────────────────────────────────────

check("no probe module imports the telemetry plane — a probe CANNOT emit activity.request", () => {
  for (const file of [
    "backend-logic/verseArch/platformProbe/platformProbeContract.js",
    "backend-logic/verseArch/platformProbe/platformProbeTargets.js",
    "backend-logic/verseArch/platformProbe/platformProbeModel.js",
    "backend-logic/verseArch/platformProbe/platformProbeRunner.js",
    "backend-logic/verseArch/platformProbe/platformProbeFreshness.js",
    "backend-logic/verseArch/platformProbe/platformProbeReader.js",
  ]) {
    const body = source(file);
    const imports = body.split("\n").filter((line) => /^\s*import\b/.test(line)).join("\n");
    assert.equal(/operationalTelemetry/.test(imports), false,
      `${file} imports nothing from operationalTelemetry/`);
    assert.equal(/operationalTelemetryService|\.emit\s*\(/.test(body), false,
      `${file} never reaches the emitter`);
  }
});

check("the runners issue no mutating verb and make no request to this application", () => {
  const body = source("backend-logic/verseArch/platformProbe/platformProbeTargets.js");
  const executable = body.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  for (const verb of ["insert", "update", "upsert", "delete", "remove", "upload"]) {
    assert.equal(new RegExp(`\\.${verb}\\s*\\(`).test(executable), false,
      `the runners never call .${verb}() — §2.5: a probe must not mutate state`);
  }
  // No self-request: an HTTP call to its own backend would pass through
  // `observeOperationalTelemetry` and be counted as real traffic.
  assert.equal(/fetch\s*\(|axios|http:\/\/localhost|INTERNAL_API_URL/.test(executable), false,
    "the runners never speak to this application over HTTP");
  assert.match(executable, /list\(UNOCCUPIED_PREFIX/,
    "storage is probed at a prefix no upload can occupy, so a green check reads nothing about any member");
});

check("no probe row can be Verse-scoped — the store has no verse coordinate", () => {
  const sql = source("backend-logic/scripts/sql/2026-08-21_platform_probe_observations.sql");
  const executable = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n")
    .replace(/'(?:[^']|'')*'/g, "''");
  assert.equal(/verse_/i.test(executable), false,
    "the migration names no verse-scoped table in any executable statement");
  const row = buildProbeRow({ probeKey: "database.primary", outcome: PROBE_OUTCOME.AVAILABLE, now: NOW, writerId: "t.1" });
  assert.equal(Object.hasOwn(row, "verse_id"), false);
  assert.equal(Object.hasOwn(row, "recipe_instance_id"), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// §3.4 — THE FRESHNESS CONTRACT
// ─────────────────────────────────────────────────────────────────────────────

check("a fresh observation is fresh, names its age, and produces a substrate verdict", () => {
  const record = freshnessFor(READER, allFresh()).byMetricKey.get("health.reference-dependencies");
  assert.equal(record.freshness, PROBE_FRESHNESS.FRESH);
  assert.equal(record.reason, null);
  assert.deepEqual(record.observationAge, { state: "ok", value: 30 });
  assert.equal(record.substrateState, PROBE_OUTCOME.AVAILABLE);
  assert.equal(record.claim, PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE);
  assert.match(record.claimText, /not a claim that this Verse's own content/i,
    "the sentence refuses the stronger reading out loud, exactly as the heartbeat's does");
});

check("§8 — an observation past its declared maximum age is STALE BY NAME", () => {
  const record = freshnessFor(READER, allFresh({ ageSeconds: MAX_AGE + 1 }))
    .byMetricKey.get("health.reference-dependencies");
  assert.equal(record.freshness, PROBE_FRESHNESS.STALE);
  assert.equal(record.reason, PROBE_FRESHNESS_REASON.STALE);
  assert.equal(record.substrateState, null,
    "a stale set of observations still describes something; calling it the substrate's state is the overclaim");
  // The boundary itself is fresh, not stale: the contract is "no older than".
  assert.equal(freshnessFor(READER, allFresh({ ageSeconds: MAX_AGE }))
    .byMetricKey.get("health.reference-dependencies").freshness, PROBE_FRESHNESS.FRESH);
});

check("§8 — a probe that NEVER RAN is distinguishable from a probe that FAILED", () => {
  const never = freshnessFor(READER, new Map()).byMetricKey.get("health.reference-dependencies");
  assert.equal(never.freshness, PROBE_FRESHNESS.NEVER_RAN);
  assert.equal(never.reason, PROBE_FRESHNESS_REASON.NEVER_RAN);
  assert.equal(never.observationAge.state, "unavailable");
  assert.equal(Object.hasOwn(never.observationAge, "value"), false);
  assert.equal(never.substrateState, null);

  const failed = freshnessFor(HEARTH, new Map([observation({
    probeKey: "database.primary", outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.ERROR,
  })])).byMetricKey.get("health.room-dependencies");
  assert.equal(failed.freshness, PROBE_FRESHNESS.FRESH, "a failure IS an observation");
  assert.equal(failed.substrateState, PROBE_OUTCOME.UNAVAILABLE);
  assert.notEqual(failed.freshness, never.freshness);
});

check("7.1 §H1's trap, in a new place: null never becomes a 1970 observation", () => {
  assert.equal(slotFor(null), null);
  assert.equal(slotFor(""), null);
  for (const value of [null, "", undefined]) {
    const record = freshnessFor(HEARTH, new Map([["database.primary", {
      probe_key: "database.primary", tick_at: value, observed_at: value,
      outcome: PROBE_OUTCOME.AVAILABLE, reason: null, latency_ms: 1,
    }]])).byMetricKey.get("health.room-dependencies");
    assert.equal(record.freshness, PROBE_FRESHNESS.NEVER_RAN,
      `an observation with ${String(value)} timestamps is ABSENT, not fifty-six years old`);
    assert.equal(Object.hasOwn(record.observationAge, "value"), false);
  }
});

check("a signal is only as fresh as its OLDEST bound substrate", () => {
  const mixed = new Map([
    observation({ probeKey: "database.primary", ageSeconds: 10 }),
    observation({ probeKey: "storage.media", ageSeconds: 10 }),
    observation({ probeKey: "storage.private", ageSeconds: MAX_AGE + 60 }),
  ]);
  const record = freshnessFor(READER, mixed).byMetricKey.get("health.reference-dependencies");
  assert.equal(record.freshness, PROBE_FRESHNESS.STALE,
    "two of three answering recently does not make the dependency current");
  assert.equal(record.substrateState, null);
});

check("the worst outcome across bound substrates wins, not the newest", () => {
  const mixed = new Map([
    observation({ probeKey: "database.primary", ageSeconds: 5 }),
    observation({ probeKey: "storage.media", outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.TIMEOUT, ageSeconds: 60 }),
    observation({ probeKey: "storage.private", outcome: PROBE_OUTCOME.DEGRADED, reason: PROBE_REASON.SLOW, ageSeconds: 30 }),
  ]);
  const record = freshnessFor(READER, mixed).byMetricKey.get("health.reference-dependencies");
  assert.equal(record.substrateState, PROBE_OUTCOME.UNAVAILABLE);
  assert.equal(isCurrentlyUnavailable(record), true);
});

check("a failed probe READ is read_failed, and is neither never_ran nor a substrate verdict", () => {
  const record = freshnessFor(READER, new Map(), { readOk: false })
    .byMetricKey.get("health.reference-dependencies");
  assert.equal(record.freshness, PROBE_FRESHNESS.READ_FAILED);
  assert.equal(record.reason, PROBE_FRESHNESS_REASON.READ_FAILED);
  assert.equal(record.substrateState, null);
  assert.equal(isCurrentlyUnavailable(record), false);
  assert.equal(provenReachableSince(record, new Date(0).toISOString()), false);
});

check("§3.1 — a write signal is not_probed BY DESIGN, and an unbound one says something else", () => {
  const write = freshnessFor(READER, allFresh()).signals.find((item) => item.signalKind === "write");
  assert.equal(write.probed, false);
  assert.equal(write.freshness, PROBE_FRESHNESS.NOT_PROBED);
  assert.equal(write.reason, PROBE_FRESHNESS_REASON.NOT_PROBED);
  assert.equal(write.claim, null, "an unprobed signal makes no claim, so it borrows none from the probed ones");
  assert.match(write.freshnessText, /write probe would have to write something/i);

  // A signal the binding does not name at all is a GAP, and says so differently.
  const undeclared = evaluateProbeFreshness({
    observations: allFresh(), now: NOW, recipeKey: "reader",
    vocabulary: { recipeKey: "reader", healthSignals: [{ key: "invented-reads", label: "Invented", kind: "read" }] },
  }).signals[0];
  assert.equal(undeclared.freshness, PROBE_FRESHNESS.NOT_PROBED);
  assert.equal(undeclared.reason, PROBE_FRESHNESS_REASON.UNDECLARED);
  assert.notEqual(undeclared.reason, write.reason,
    "a decision and a gap must not be spelled the same way");
});

check("provenReachableSince is conservative: EVERY bound substrate must have answered since", () => {
  const trafficAt = new Date(NOW.getTime() - 10 * 60_000).toISOString();
  const allAfter = freshnessFor(READER, allFresh({ ageSeconds: 60 })).byMetricKey.get("health.reference-dependencies");
  assert.equal(provenReachableSince(allAfter, trafficAt), true);

  const oneBefore = freshnessFor(READER, new Map([
    observation({ probeKey: "database.primary", ageSeconds: 60 }),
    observation({ probeKey: "storage.media", ageSeconds: 60 }),
    observation({ probeKey: "storage.private", ageSeconds: 11 * 60 }),
  ])).byMetricKey.get("health.reference-dependencies");
  assert.equal(provenReachableSince(oneBefore, trafficAt), false,
    "one substrate answering before the traffic observation is not a recovery");

  const failing = freshnessFor(READER, allFresh({ outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.ERROR }))
    .byMetricKey.get("health.reference-dependencies");
  assert.equal(provenReachableSince(failing, trafficAt), false,
    "a probe that answered UNAVAILABLE corroborates the traffic observation; it does not supersede it");
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 — the row builder and the runner
// ─────────────────────────────────────────────────────────────────────────────

check("the row builder mirrors every shape the table refuses", () => {
  assert.equal(buildProbeRow({ probeKey: "nope.nope", outcome: PROBE_OUTCOME.AVAILABLE, now: NOW, writerId: "t.1" }), null);
  assert.equal(buildProbeRow({ probeKey: "database.primary", outcome: "flaky", now: NOW, writerId: "t.1" }), null);
  assert.equal(buildProbeRow({ probeKey: "database.primary", outcome: PROBE_OUTCOME.AVAILABLE, now: null, writerId: "t.1" }), null);

  const available = buildProbeRow({
    probeKey: "database.primary", outcome: PROBE_OUTCOME.AVAILABLE, reason: PROBE_REASON.SLOW,
    now: NOW, writerId: "t.1", latencyMs: 12.6,
  });
  assert.equal(available.reason, null, "`available` never carries a reason — the table refuses it and so does this");
  assert.equal(available.latency_ms, 13, "latency is stored as an integer millisecond");

  const failed = buildProbeRow({
    probeKey: "storage.media", outcome: PROBE_OUTCOME.UNAVAILABLE, reason: null, now: NOW, writerId: "t.1",
  });
  assert.equal(failed.reason, PROBE_REASON.ERROR, "a failure with no reason gets a named one rather than a null");

  const slot = new Date(available.tick_at).getTime() / 1000;
  assert.equal(slot % PROBE_CADENCE_SECONDS, 0, "tick_at IS a slot — the table's CHECK, mirrored");
  assert.equal(new Date(available.retain_until).getTime() > new Date(available.tick_at).getTime(), true);
  // A malformed identity is SANITIZED rather than rejected, so a surprising
  // hostname cannot become an INSERT that fails every five minutes forever.
  assert.equal(buildProbeRow({ probeKey: "database.primary", outcome: PROBE_OUTCOME.AVAILABLE, now: NOW, writerId: "Instance A!" }).writer_id,
    "instance-a-");
  // And one that sanitizes to nothing falls back rather than producing a row
  // the column's CHECK would refuse.
  assert.equal(buildProbeRow({ probeKey: "database.primary", outcome: PROBE_OUTCOME.AVAILABLE, now: NOW, writerId: "!!!" }).writer_id,
    "unknown-instance");
});

await checkAsync("a probe target reports slow as DEGRADED and a hang as a named TIMEOUT", async () => {
  const target = { key: "database.primary", slowMs: 5, maxObservationAgeSeconds: MAX_AGE };
  let clock = 0;
  const slow = await runProbeTarget(target, {
    db: { from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) },
    now: () => (clock += 100),
  });
  assert.equal(slow.outcome, PROBE_OUTCOME.DEGRADED);
  assert.equal(slow.reason, PROBE_REASON.SLOW);

  const hung = await runProbeTarget({ ...target, slowMs: 100_000 }, {
    db: { from: () => ({ select: () => ({ limit: () => new Promise(() => {}) }) }) },
    timeoutMs: 20,
  });
  assert.equal(hung.outcome, PROBE_OUTCOME.UNAVAILABLE);
  assert.equal(hung.reason, PROBE_REASON.TIMEOUT);

  const threw = await runProbeTarget({ ...target, slowMs: 100_000 }, {
    db: { from: () => { throw new Error("boom"); } },
  });
  assert.equal(threw.outcome, PROBE_OUTCOME.UNAVAILABLE);
  assert.equal(threw.reason, PROBE_REASON.THREW);
  assert.equal(/boom/.test(JSON.stringify(threw)), false,
    "a driver message never becomes a stored reason — the vocabulary is closed");
});

await checkAsync("one substrate's write failure does not discard the observations that succeeded", async () => {
  const stored = [];
  const runner = createPlatformProbeRunner({
    logger: { info() {}, warn() {}, error() {} },
    writerId: "t.1",
    now: () => NOW,
    runCycle: async () => PROBE_TARGET.map((target) => ({
      probeKey: target.key, outcome: PROBE_OUTCOME.AVAILABLE, reason: null, latencyMs: 5,
    })),
    model: {
      async recordObservation(row) {
        if (row.probe_key === "storage.media") return { ok: false, code: "PROBE_WRITE_FAILED" };
        stored.push(row.probe_key);
        return { ok: true };
      },
    },
  });
  const result = await runner.cycleOnce();
  assert.equal(result.ok, true);
  assert.equal(stored.length, PROBE_TARGET.length - 1);
  assert.equal(result.observations.filter((item) => item.stored === false).length, 1,
    "the failure is reported per target rather than collapsing the cycle");
});

await checkAsync("the runner never throws, and a cycle already in flight is not queued behind another", async () => {
  let started = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const runner = createPlatformProbeRunner({
    logger: { info() {}, warn() {}, error() {} },
    writerId: "t.1",
    runCycle: async () => { started += 1; await gate; return []; },
    model: { async recordObservation() { return { ok: true }; } },
  });
  const first = runner.cycleOnce();
  const second = await runner.cycleOnce();
  assert.deepEqual({ ok: second.ok, skipped: second.skipped }, { ok: true, skipped: true });
  release();
  await first;
  assert.equal(started, 1);

  const throwing = createPlatformProbeRunner({
    logger: { info() {}, warn() {}, error() {} },
    writerId: "t.1",
    runCycle: async () => { throw new Error("substrate exploded"); },
    model: { async recordObservation() { return { ok: true }; } },
  });
  const result = await throwing.cycleOnce();
  assert.equal(result.ok, false, "a throwing cycle is a typed failure, never an exception out of a timer");
});

await checkAsync("the reader degrades a failing model into read_failed rather than throwing", async () => {
  const thrown = await readProbeFreshness({
    vocabulary: READER, recipeKey: "reader", now: NOW,
    model: { async readLatestObservations() { throw new Error("network"); } },
  });
  assert.equal(thrown.readOk, false);
  assert.equal(thrown.signals.every((signal) => signal.probed === false
    || signal.freshness === PROBE_FRESHNESS.READ_FAILED), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// §3.4 / §10 — the claims
// ─────────────────────────────────────────────────────────────────────────────

function dependencyRow({ at, unavailable = 1 }) {
  return {
    metric_family: "health",
    metric_key: "health.room-dependencies",
    bucket_kind: "hour",
    bucket_start: new Date(at).toISOString(),
    last_event_at: new Date(at).toISOString(),
    coordinate_kind: "verse",
    coordinate_key: "all",
    value_state: "ok",
    reason: null,
    sample_count: 1,
    aggregate: { events: 1, available: 1 - unavailable, unavailable, current_unavailable: unavailable },
  };
}

const claimsFor = (rows, probes = null) => evaluateOperationalHealthClaims({
  rows, vocabulary: HEARTH, now: NOW, coverage: null, currentHourCoverage: null,
  coveredDays: new Set(), probes,
});

check("§10 clause 1 — a recovered dependency is reported as recovered, without waiting for a user", () => {
  const rows = [dependencyRow({ at: NOW.getTime() - 4 * HOUR })];
  const stale = claimsFor(rows);
  assert.equal(stale.claims.some((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE), true,
    "with no probe evidence the 7.1 behaviour is unchanged");

  const probes = freshnessFor(HEARTH, allFresh({ ageSeconds: 60 }));
  const recovered = claimsFor(rows, probes);
  assert.equal(recovered.claims.some((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE), false);
  const withheld = recovered.withheld.find((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE);
  assert.equal(withheld.reason, WITHHELD_REASON.SUPERSEDED_BY_FRESH_PROBE,
    "WITHHELD BY NAME, not silently dropped — the panel renders withheld rules, so the owner sees why");
  assert.match(withheld.detail, /scheduled check/);
});

check("a STALE probe does not supersede — the rule must be BETTER-informed, not merely present", () => {
  const rows = [dependencyRow({ at: NOW.getTime() - 4 * HOUR })];
  const result = claimsFor(rows, freshnessFor(HEARTH, allFresh({ ageSeconds: MAX_AGE + 60 })));
  assert.equal(result.claims.some((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE), true);
});

check("a probe OLDER than the traffic observation does not supersede it", () => {
  const rows = [dependencyRow({ at: NOW.getTime() - 60_000 })];
  const result = claimsFor(rows, freshnessFor(HEARTH, allFresh({ ageSeconds: 120 })));
  assert.equal(result.claims.some((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE), true,
    "a check that ran BEFORE the failure knows nothing about it");
});

check("§0.2 — a fresh FAILING probe speaks on a Verse with zero retained health rows", () => {
  const probes = freshnessFor(HEARTH, allFresh({ outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.ERROR }));
  const result = claimsFor([], probes);
  assert.equal(result.status, CLAIM_STATUS.CLAIMS);
  const claim = result.claims.find((item) => item.token === CLAIM_TOKEN.DEPENDENCY_PROBE_UNAVAILABLE);
  assert.ok(claim, "a quiet Verse and a broken Verse no longer look identical");
  const byKey = new Map(claim.evidence.map((item) => [item.key, item]));
  assert.equal(byKey.get("observation_age_seconds").envelope.state, "ok");
  assert.equal(byKey.get("max_observation_age_seconds").envelope.value, MAX_AGE);
  assert.ok(byKey.get("substrates_not_answering").probeKeys.length > 0,
    "the claim names which substrates, so it is reconstructible from stored rows");
  assert.match(claim.claimText, /not a claim that this Verse's own content/i);
});

check("with no probe evidence a Verse with no rows is still `no_observations` — 7.1, unchanged", () => {
  assert.equal(claimsFor([]).status, CLAIM_STATUS.NO_OBSERVATIONS);
  assert.equal(claimsFor([], freshnessFor(HEARTH, allFresh())).status, CLAIM_STATUS.NO_OBSERVATIONS,
    "and a HEALTHY probe on a quiet Verse says nothing at all");
});

check("§8 — the fourth rule's wording follows the freshness fact rather than leading it", () => {
  const declaration = HEALTH_CLAIM_DECLARATION.claims
    .find((item) => item.token === CLAIM_TOKEN.DEPENDENCY_PROBE_UNAVAILABLE);
  assert.equal(declaration.requiresProbeFreshness, true);
  assert.match(declaration.text, /as of the most recent scheduled check/i,
    "the tense is bounded by the check, and says so");
  assert.equal(/\bis down\b|\bhas failed\b/i.test(declaration.text), false);
  assert.ok(declaration.falsePositive.length > 40);
  assert.match(declaration.falsePositive, /shared/i,
    "its own most likely false positive is that this is the SHARED substrate, not this Verse's path");

  // And R1's wording is untouched: it still rests on traffic.
  const r1 = HEALTH_CLAIM_DECLARATION.claims
    .find((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE);
  assert.equal(/\bactive\b|\bis down\b|\bcurrently unavailable\b/i.test(r1.text), false);
});

check("prose still comes from the declaration, never composed at runtime", () => {
  const probes = freshnessFor(HEARTH, allFresh({ outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.ERROR }));
  const claim = claimsFor([], probes).claims[0];
  const declaration = HEALTH_CLAIM_DECLARATION.claims.find((item) => item.token === claim.token);
  assert.equal(claim.text, declaration.text);
  assert.equal(claim.falsePositive, declaration.falsePositive);
});

// ─────────────────────────────────────────────────────────────────────────────
// §4 — LATENCY
// ─────────────────────────────────────────────────────────────────────────────

const durationEvent = (ms, index) => ({
  outcome: "succeeded", outcome_class: "success", actor_user_id: 1,
  created_at: new Date(NOW.getTime() + index * 1000).toISOString(), duration_ms: ms,
});

check("the fold keeps an EXACT nearest-rank percentile, and a summable total beside it", () => {
  const aggregate = foldOperationalEvents(
    Array.from({ length: 100 }, (_, index) => durationEvent(index + 1, index)),
  );
  assert.equal(aggregate.duration_samples, 100);
  assert.equal(aggregate.duration_p50_ms, 50);
  assert.equal(aggregate.duration_p95_ms, 95, "nearest rank: a real request's duration, never an interpolation");
  assert.equal(aggregate.duration_max_ms, 100);
  assert.equal(aggregate.duration_total_ms, 5050);
  // The tail is what a user experiences, and the mean does not see it — with
  // enough volume for a percentile to reach it.
  const skewed = foldOperationalEvents([
    ...Array.from({ length: 180 }, (_, index) => durationEvent(10, index)),
    ...Array.from({ length: 20 }, (_, index) => durationEvent(8000, 180 + index)),
  ]);
  assert.equal(skewed.duration_p95_ms, 8000,
    "one request in ten at eight seconds reaches the 95th percentile");
  assert.equal(Math.round(skewed.duration_total_ms / skewed.duration_samples), 809,
    "the mean of the same hour is 809ms, which reads as a slightly slow hour rather than a broken one");

  // AND THE HONEST LIMIT OF A PERCENTILE, asserted rather than left to be
  // discovered: at 20 samples the 95th percentile is the 19th value, so ONE
  // eight-second request in twenty does not move it at all. That is arithmetic,
  // not a defect — and it is why `duration_max_ms` is folded beside it and why
  // the measurement carries `maxInThatHour`. A single outlier is a maximum, not
  // a tail.
  const sparse = foldOperationalEvents([
    ...Array.from({ length: 19 }, (_, index) => durationEvent(10, index)),
    durationEvent(8000, 19),
  ]);
  assert.equal(sparse.duration_p95_ms, 10);
  assert.equal(sparse.duration_max_ms, 8000);
});

check("an hour with no measured duration reports ZERO SAMPLES and NO percentile", () => {
  const aggregate = foldOperationalEvents([
    { outcome: "succeeded", outcome_class: "success", created_at: NOW.toISOString() },
    { outcome: "failed", outcome_class: "failure", created_at: NOW.toISOString(), duration_ms: -1 },
    { outcome: "failed", outcome_class: "failure", created_at: NOW.toISOString(), duration_ms: "slow" },
  ]);
  assert.equal(aggregate.duration_samples, 0, "a count is legitimately zero");
  for (const field of ["duration_p50_ms", "duration_p95_ms", "duration_max_ms", "duration_total_ms"]) {
    assert.equal(Object.hasOwn(aggregate, field), false,
      `${field} is ABSENT — a p95 of zero would say every request was instantaneous`);
  }
});

function readRow({ at, p95 = null, samples = 0, state = "ok", reason = null, degraded = 0 }) {
  return {
    metric_family: "health",
    metric_key: "health.archive-reads",
    bucket_kind: "hour",
    bucket_start: new Date(at).toISOString(),
    last_event_at: new Date(at).toISOString(),
    coordinate_kind: "verse",
    coordinate_key: "all",
    value_state: state,
    reason,
    sample_count: samples,
    aggregate: state === "ok"
      ? {
        events: Math.max(samples, 1), succeeded: Math.max(samples, 1), degraded,
        duration_samples: samples,
        ...(p95 == null ? {} : { duration_p50_ms: Math.round(p95 / 2), duration_p95_ms: p95, duration_max_ms: p95 + 10 }),
      }
      : {},
  };
}

const latencyMeasure = (rows) => buildOperationalHealthDiagnostics({
  rollups: rows, vocabulary: READER, window: "24h", now: NOW,
}).current.find((measure) => measure.key === HEALTH_MEASURE.SLOWEST_READ_HOUR);

check("§4 — the measurement is the WORST hourly p95 in the window, and it names its bucket", () => {
  const worstAt = NOW.getTime() - 5 * HOUR;
  const measure = latencyMeasure([
    readRow({ at: NOW.getTime() - 9 * HOUR, p95: 120, samples: 40 }),
    readRow({ at: worstAt, p95: 4200, samples: 40 }),
    readRow({ at: NOW.getTime() - HOUR, p95: 180, samples: 40 }),
  ]);
  assert.deepEqual(measure.envelope, { state: "ok", value: 4200 });
  assert.equal(measure.source.atBucket.start, new Date(worstAt).toISOString(),
    "'which hour was that' is answerable from the payload, not by re-querying");
  assert.equal(measure.source.reduction, "max_of_hourly_p95");
  assert.equal(measure.source.summable, false,
    "5d's rule: a value that cannot be summed must not be presented as though it can");
  assert.equal(measure.source.percentileMethod, "nearest_rank");
  assert.deepEqual(measure.medianInThatHour, { state: "ok", value: 2100 });
  assert.equal(measure.source.observedSamplesInWindow, 120);
});

check("§4 — an unavailable bucket poisons the tail exactly as it poisons a count", () => {
  const measure = latencyMeasure([
    readRow({ at: NOW.getTime() - 2 * HOUR, p95: 300, samples: 10 }),
    readRow({ at: NOW.getTime() - HOUR, state: "unavailable", reason: "source_truncated" }),
  ]);
  assert.deepEqual(measure.envelope, { state: "unavailable", reason: "source_truncated" });
  assert.equal(Object.hasOwn(measure.envelope, "value"), false,
    "an unreadable hour might have been the slow one, so a max around it is a FLOOR wearing a total's clothes");
});

check("§4 — rows with no samples are NOT a fault, and are not a zero either", () => {
  const measure = latencyMeasure([
    readRow({ at: NOW.getTime() - 2 * HOUR, samples: 0 }),
    readRow({ at: NOW.getTime() - HOUR, samples: 0 }),
  ]);
  assert.deepEqual(measure.envelope, {
    state: "unavailable", reason: HEALTH_DIAGNOSTICS_REASON.NO_LATENCY_OBSERVED,
  });
  assert.equal(Object.hasOwn(measure.envelope, "value"), false);

  // A bucket that counted samples and lost its statistic IS a fault.
  const malformed = latencyMeasure([readRow({ at: NOW.getTime() - HOUR, samples: 12, p95: null })]);
  assert.deepEqual(malformed.envelope, { state: "unavailable", reason: "not_computed" });
});

check("§4 — no window-wide percentile exists anywhere in the payload", () => {
  const health = buildOperationalHealthDiagnostics({
    rollups: [
      readRow({ at: NOW.getTime() - 2 * HOUR, p95: 300, samples: 10 }),
      readRow({ at: NOW.getTime() - HOUR, p95: 900, samples: 10 }),
    ],
    vocabulary: READER, window: "24h", now: NOW,
  });
  // Every percentile in the payload must be traceable to ONE bucket. A field
  // that carried a percentile over a window would be an average of percentiles
  // wearing a number's clothes.
  const walk = (node, path = "$") => {
    if (Array.isArray(node)) { node.forEach((item, index) => walk(item, `${path}[${index}]`)); return; }
    if (!node || typeof node !== "object") return;
    if (Object.hasOwn(node, "summable")) {
      assert.equal(node.summable, false, `${path} declares its percentile non-summable`);
      const windowKey = node.window?.key;
      assert.ok(windowKey === "utc_hour" || Object.hasOwn(node, "atBucket"),
        `${path} either IS one hour or names the one bucket it came from`);
    }
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  };
  walk(health);
  const series = health.history.find((item) => item.signalKind === "read");
  assert.deepEqual(series.points.at(-1).latency, { state: "ok", value: 900 });
  assert.equal(series.points.at(-1).latencySource.summable, false);
});

// ─────────────────────────────────────────────────────────────────────────────
// The envelope
// ─────────────────────────────────────────────────────────────────────────────

check("the envelope carries the probe record, and every measurement its own freshness", () => {
  const health = buildOperationalHealthDiagnostics({
    rollups: [readRow({ at: NOW.getTime() - HOUR, p95: 200, samples: 5 })],
    vocabulary: READER, window: "24h", now: NOW,
    probes: freshnessFor(READER, allFresh()),
  });
  assert.equal(health.version, HEALTH_DIAGNOSTICS_VERSION);
  assert.equal(health.probes.claim, PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE);
  assert.equal(health.probes.writeProbe.built, false);
  assert.match(health.probes.writeProbe.text, /write probe would have to write something/i);
  assert.equal(health.probes.cadenceSeconds, PROBE_CADENCE_SECONDS);

  const byKey = new Map(health.current.map((measure) => [measure.key, measure]));
  // §3.1: a green read check must not read as evidence about writes.
  for (const key of [HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE, HEALTH_MEASURE.FAILED_WRITES]) {
    assert.equal(byKey.get(key).freshness.probed, false, key);
    assert.equal(byKey.get(key).freshness.reason, PROBE_FRESHNESS_REASON.NOT_PROBED, key);
  }
  for (const key of [HEALTH_MEASURE.DEGRADED_READS, HEALTH_MEASURE.SLOWEST_READ_HOUR, HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE]) {
    assert.equal(byKey.get(key).freshness.freshness, PROBE_FRESHNESS.FRESH, key);
    assert.equal(byKey.get(key).freshness.observationAgeSeconds, 30, key);
  }
});

check("an absent probe read never reads as a substrate that answered", () => {
  const health = buildOperationalHealthDiagnostics({
    rollups: [], vocabulary: READER, window: "24h", now: NOW, probes: null,
  });
  assert.equal(health.probes.readOk, false);
  assert.deepEqual(health.probes.signals, []);
  for (const measure of health.current) {
    assert.equal(measure.freshness.freshness, PROBE_FRESHNESS.NOT_PROBED);
    assert.equal(measure.freshness.observationAgeSeconds, null);
  }
});

check("still no score, and the probe plane did not become one", () => {
  const health = buildOperationalHealthDiagnostics({
    rollups: [readRow({ at: NOW.getTime() - HOUR, p95: 200, samples: 5 })],
    vocabulary: READER, window: "24h", now: NOW, probes: freshnessFor(READER, allFresh()),
  });
  assert.equal(health.statusVector.score, null);
  assert.equal(health.statusVector.scoreReason, "not_built_by_decision");
  const forbidden = ["healthScore", "grade", "uptime", "percent", "tone", "colour", "color", "severity", "level"];
  const walk = (node, path = "$") => {
    if (Array.isArray(node)) { node.forEach((item, index) => walk(item, `${path}[${index}]`)); return; }
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      assert.equal(forbidden.includes(key), false, `${path}.${key} is a score wearing different clothes`);
      walk(value, `${path}.${key}`);
    }
  };
  walk(health);
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 — the ledger
// ─────────────────────────────────────────────────────────────────────────────

check("§5.1 L5 — `upsertMembership` is gone from the repository, not merely unexported", () => {
  const model = source("backend-logic/verseArch/verseModel.js");
  assert.equal(/export async function upsertMembership/.test(model), false);
  assert.equal(/\bupsertMembership\s*\(/.test(model), false,
    "and nothing calls it, because it does not exist");
});

check("§5.2 L7 — an unrecognised policy value is REFUSED, by name and by field", () => {
  assert.deepEqual(VERSE_CHANNEL_POLICY_VALUES.write_policy, ["members", "mod", "owner"]);
  assert.deepEqual(VERSE_CHANNEL_POLICY_VALUES.posting_mode, ["free", "announcements"]);
  const model = source("backend-logic/verseArch/verseModel.js");
  const body = model.slice(model.indexOf("export async function patchVerseChannel"));
  assert.match(body.slice(0, 900), /assertChannelPolicyValue\("write_policy", writePolicy\)/);
  assert.match(body.slice(0, 900), /assertChannelPolicyValue\("read_policy", readPolicy\)/);
  assert.match(body.slice(0, 900), /assertChannelPolicyValue\("posting_mode", postingMode\)/);
  assert.equal(/String\(writePolicy\)/.test(body.slice(0, 900)), false,
    "the unvalidated write is gone, not shadowed");

  const service = source("backend-logic/verseArch/verseService.js");
  const handler = service.slice(service.indexOf("export async function patchVerseChannelHandler"));
  assert.match(handler.slice(0, 3000), /VERSE_CHANNEL_POLICY_INVALID/);
  assert.match(handler.slice(0, 3000), /400/);
  assert.equal(typeof VERSE_CHANNEL_POLICY_INVALID, "string");
});

check("§5.2 L7 — and the failure still stays CLOSED for anything that slips past the allowlist", () => {
  for (const policy of ["everyone", "public", "", null, undefined, "ADMIN"]) {
    assert.equal(channelPolicyAllows({ policy, role: "member", action: "write" }), false,
      `an unrecognised stored policy denies rather than permits (${String(policy)})`);
  }
  assert.equal(channelPolicyAllows({ policy: "everyone", role: "owner", action: "write" }), true,
    "the owner exemption is unchanged — this repair adds a gate, it does not move the floor");
});

const CHANNEL = Object.freeze({ write_policy: "members", posting_mode: "free" });
const VERSE = Object.freeze({ owner_user_id: 900, governance: { roles: {} } });
const MEMBER = Object.freeze({ id: 5, verse_id: 41, user_id: 7, role: "member", status: "active", metadata: {} });

check("§5.3 L8 — the composer names WHICH restriction, from the member's side", () => {
  const until = new Date(NOW.getTime() + HOUR).toISOString();
  const muted = resolveChannelPostingRestriction({
    channel: CHANNEL, role: "member", membership: { ...MEMBER, metadata: { muted_until: until } },
    verse: VERSE, now: NOW.getTime(),
  });
  assert.deepEqual(muted, {
    postingState: "read_only", restriction: CHANNEL_POSTING_RESTRICTION.MUTED, restrictedUntil: until,
  });

  const byPolicy = resolveChannelPostingRestriction({
    channel: { ...CHANNEL, write_policy: "mod" }, role: "member", membership: MEMBER, verse: VERSE,
  });
  assert.equal(byPolicy.restriction, CHANNEL_POSTING_RESTRICTION.CHANNEL_POLICY);
  assert.equal(byPolicy.restrictedUntil, null,
    "a restriction that does not expire carries no expiry — the difference a member acts on");

  // A REAL custom role: `governance.roles` is an ARRAY of `{ id, label,
  // capabilities }` and an empty bundle is rejected outright, so the fixture
  // grants a capability that is not `verse.chat.write` rather than none.
  const byRole = resolveChannelPostingRestriction({
    channel: CHANNEL, role: "member",
    verse: {
      owner_user_id: 900,
      governance: { roles: [{ id: "curator", label: "Curator", capabilities: ["verse.diagnostics.view"] }] },
    },
    membership: { ...MEMBER, metadata: { custom_role: "curator" } },
  });
  assert.equal(byRole.restriction, CHANNEL_POSTING_RESTRICTION.ROLE_CANNOT_POST);

  assert.deepEqual(
    resolveChannelPostingRestriction({ channel: CHANNEL, role: "member", membership: MEMBER, verse: VERSE }),
    { postingState: "enabled", restriction: null, restrictedUntil: null });
});

check("§5.3 L8 — the bare token is a PROJECTION of the reason, so the two cannot disagree", () => {
  const cases = [
    { channel: CHANNEL, role: "member", membership: MEMBER, verse: VERSE },
    { channel: { ...CHANNEL, write_policy: "owner" }, role: "member", membership: MEMBER, verse: VERSE },
    { channel: CHANNEL, role: "owner", isOwner: true, membership: MEMBER, verse: VERSE },
    { channel: CHANNEL, role: "member", membership: { ...MEMBER, metadata: { muted_until: new Date(NOW.getTime() + HOUR).toISOString() } }, verse: VERSE, now: NOW.getTime() },
  ];
  for (const input of cases) {
    assert.equal(resolveChannelPostingState(input), resolveChannelPostingRestriction(input).postingState);
  }
  const authority = source("backend-logic/verseArch/services/channelHubChatAuthority.js");
  const projection = authority.slice(authority.indexOf("export function resolveChannelPostingState"));
  assert.match(projection, /resolveChannelPostingRestriction\(input\)\.postingState/,
    "one decision, projected — never a second implementation to keep in step");
});

check("§5.3 L8 — both wire contracts widened ADDITIVELY, and both services carry it", () => {
  const wall = source("backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js");
  const dock = source("backend-logic/verseArch/channelHub/dock/dockSchemas.js");
  for (const [name, body] of [["wall", wall], ["dock", dock]]) {
    assert.match(body, /postingRestriction: z\.enum\(\["channel_policy", "muted", "role_cannot_post"\]\)\.optional\(\)/,
      `${name} carries the token, optionally`);
    assert.match(body, /postingRestrictedUntil: isoTimestamp\.optional\(\)/, `${name} carries the expiry`);
    assert.match(body, /postingState: z\.enum\(\["enabled", "read_only"/,
      `${name} still declares postingState unchanged — every existing reader is untouched`);
  }
  for (const file of [
    "backend-logic/verseArch/channelHub/wall/wallSummaryService.js",
    "backend-logic/verseArch/channelHub/dock/dockService.js",
  ]) {
    const body = source(file);
    assert.match(body, /resolveChannelPostingRestriction\s*\(/, `${file} asks the authority`);
    assert.match(body, /postingRestriction: state\.restriction/, `${file} carries the reason`);
    assert.equal(/postingRestriction: null/.test(body), false,
      `${file} omits the optional fields rather than nulling them`);
  }
  // And the member-facing prose lives in the frontend, chosen by token.
  const viewModel = source("rora-frontend/src/blocks/features/channel-hub/switchboard/switchboardViewModel.js");
  assert.match(viewModel, /muted: "You're muted"/);
  assert.match(viewModel, /export function postingRestrictionLabel/);
  assert.match(viewModel, /return postingStateLabel\(channel\?\.postingState\)/,
    "an older payload with no token degrades to exactly what it said before, not to nothing");
});

// CORRECTIVE PASS O8 — the clause the check above could not reach.
//
// The check above proved the server widened additively, the services carry the
// reason, and the frontend has prose for it. It never looked at the code BETWEEN
// the wire and that prose. `wallSummaryContract.parseWallSummaryPayload` is a
// hand-written allow-list parser: `exactObject` REJECTS an unknown key rather
// than ignoring it. So the widening threw `WALL_SUMMARY_CONTRACT_INVALID` on
// every payload that carried the new field, the transport mapped that to a
// synthetic 503, and the wall rendered "temporarily unavailable" with zero
// channels — for members only, because an owner is never restricted and never
// receives the field. Live for every Channel Hub member in production.
//
// This asserts the SUPERSET RELATION rather than the two field names, so the
// next server-side widening fails here instead of blanking a member's wall.
check("§5.3 L8 — and the CLIENT parser accepts every field the wall schema can send", () => {
  const schema = source("backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js");
  const parser = source("rora-frontend/src/blocks/features/channel-hub/runtime/wallSummaryContract.js");

  const schemaBlock = schema.split("export const switchboardReadableChannelSummarySchema = z.object({")[1];
  assert.ok(schemaBlock, "the readable-channel schema is where this test thinks it is");
  const declared = new Set(
    [...schemaBlock.split("}).strict();")[0].matchAll(/^\s{2}([A-Za-z][A-Za-z0-9_]*):/gm)].map((m) => m[1]),
  );
  assert.ok(declared.size >= 12, `expected the full readable-channel field set, saw ${declared.size}`);

  // `parseChannel` holds two allow-lists — the locked placeholder's and the
  // readable channel's. Reading the whole function covers both, which is what
  // matters: a field the parser accepts anywhere in it does not throw.
  const parseChannelBody = parser.split("function parseChannel(")[1]?.split("\nfunction ")[0];
  assert.ok(parseChannelBody, "parseChannel is where this test thinks it is");
  const allowed = new Set([...parseChannelBody.matchAll(/"([A-Za-z][A-Za-z0-9_]*)"/g)].map((m) => m[1]));

  const missing = [...declared].filter((field) => !allowed.has(field));
  assert.deepEqual(missing, [],
    `the client parser rejects ${missing.join(", ")} — a payload carrying one blanks the whole wall`);

  // And the two fields this defect was actually about survive parsing rather
  // than being silently dropped, since the view model reads them by name.
  assert.match(parser, /out\.postingRestriction = row\.postingRestriction/,
    "the reason is carried through to the view model, not merely tolerated");
  assert.match(parser, /out\.postingRestrictedUntil = timestamp\(row\.postingRestrictedUntil/,
    "the expiry is carried through and validated as a timestamp");
});

check("§5.4 L4 — `runtime.commandPanel.enabled` has a writer, and it cannot produce the trap", () => {
  const compiler = source("backend-logic/verseArch/templateCompiler/compiler.cjs");
  assert.match(compiler, /enabled:\s*resolveCommandPanelEnabled\(/,
    "the hardcoded `true` is gone");
  // Scoped to the commandPanel block: `enabled: true` appears elsewhere in this
  // compiler for the member-search widget, which is a different field entirely.
  const block = compiler.slice(compiler.indexOf("commandPanel: {"), compiler.indexOf("commandPanel: {") + 400);
  assert.equal(/enabled:\s*true,/.test(block), false);
  const resolver = compiler.slice(compiler.indexOf("function resolveCommandPanelEnabled"));
  assert.match(resolver.slice(0, 900), /recipe\.commandPanel/,
    "a recipe declaration is the writer");
  assert.match(resolver.slice(0, 900), /blockMode === SELF_VERSE_NAMESPACE/,
    "and a self-verse cannot opt out, because the panel holds its only EXIT_VERSE control");
});

// ─────────────────────────────────────────────────────────────────────────────

const total = passed + failures.length;
console.log(`\nCommand Panel Phase 7.2 probes + latency contract — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
