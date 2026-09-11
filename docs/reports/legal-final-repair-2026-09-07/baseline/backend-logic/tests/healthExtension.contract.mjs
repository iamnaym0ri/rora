// =====================================================================
// Command Panel V2 — Phase 7.1 — health extension contract
// =====================================================================
// Pure. No database, no network. Everything here is driven with fixtures so a
// failure is a statement about the code rather than about the environment.
//
// The live halves are elsewhere and are not duplicated here:
//   scripts/applySystemSettingsRlsRepair.mjs verify   the RLS repair, outside-in
//   scripts/applyPlatformHeartbeat.mjs verify         the store, read back
//   scripts/smokePlatformHeartbeat.mjs full           the real writer + model
//   scripts/auditPublicSchemaExposure.mjs             the neighbours

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  COVERAGE_ATTESTATION,
  COVERAGE_REASON,
  HEARTBEAT_CADENCE_SECONDS,
  HEARTBEAT_CLAIM,
  buildHeartbeatRow,
  expectedSlots,
  normalizeWriterId,
  resolveWriterIdentity,
  slotFor,
} from "../verseArch/platformHeartbeat/platformHeartbeatContract.js";
import { evaluateHeartbeatCoverage } from "../verseArch/platformHeartbeat/platformHeartbeatCoverage.js";
import { readHealthCoverage } from "../verseArch/platformHeartbeat/platformHeartbeatReader.js";
import {
  CLAIM_STATUS,
  CLAIM_TOKEN,
  HEALTH_CLAIM_DECLARATION,
  evaluateOperationalHealthClaims,
} from "../verseArch/operationalTelemetry/operationalHealthClaims.js";
import { buildOperationalHealthDiagnostics } from "../verseArch/operationalTelemetry/operationalHealthDiagnostics.js";
import { resolveChannelPostingState } from "../verseArch/services/channelHubChatAuthority.js";
import { classifyExposure, EXPOSURE } from "../scripts/auditPublicSchemaExposure.mjs";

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

const CAD = HEARTBEAT_CADENCE_SECONDS;
const HOUR = 3_600_000;
const DAY = 86_400_000;
// A slot boundary AND an hour boundary, so hour-aligned rules and slot
// arithmetic can both be reasoned about exactly.
const NOW = new Date("2026-08-20T12:00:00.000Z");

const VOCABULARY = Object.freeze({
  recipeKey: "channel_hub",
  healthSignals: Object.freeze([
    { key: "message-writes", label: "Message writes", kind: "write" },
    { key: "runtime-reads", label: "Runtime reads", kind: "read" },
    { key: "chat-dependency", label: "Chat dependency", kind: "dependency" },
  ]),
});

function healthRow({ key, at, aggregate, state = "ok", reason = null }) {
  return {
    metric_family: "health",
    metric_key: `health.${key}`,
    bucket_kind: "hour",
    bucket_start: new Date(at).toISOString(),
    last_event_at: new Date(at).toISOString(),
    coordinate_kind: "verse",
    coordinate_key: "all",
    value_state: state,
    reason,
    sample_count: 1,
    aggregate: state === "ok" ? aggregate : {},
  };
}

/** Every slot in [from, to). What a fully covered window looks like. */
function slotsBetween(fromMs, toMs) {
  const out = [];
  for (let t = slotFor(fromMs, CAD).getTime(); t < toMs; t += CAD * 1000) out.push(new Date(t).toISOString());
  return out;
}

/** Every UTC day key in the baseline range. What "35 covered days" looks like. */
function coveredDaySet(days, endMs) {
  const set = new Set();
  for (let index = 1; index <= days; index += 1) {
    set.add(new Date(endMs - index * DAY).toISOString().slice(0, 10));
  }
  return set;
}

// ─────────────────────────────────────────────────────────────────────────────
// §4 — the heartbeat's own arithmetic
// ─────────────────────────────────────────────────────────────────────────────

check("a tick is floored to its slot, so a retry is the same slot", () => {
  assert.equal(slotFor("2026-08-20T12:03:07.412Z", 300).toISOString(), "2026-08-20T12:00:00.000Z");
  assert.equal(slotFor("2026-08-20T12:04:59.999Z", 300).toISOString(), "2026-08-20T12:00:00.000Z");
  assert.equal(slotFor("2026-08-20T12:05:00.000Z", 300).toISOString(), "2026-08-20T12:05:00.000Z");
  assert.equal(slotFor(null, 300), null, "a nullish instant has no slot");
  assert.equal(slotFor(NOW, 0), null, "a zero cadence has no slot");
});

check("the in-flight slot is not expected, so the newest slot is never permanently missed", () => {
  // Exactly one hour: twelve 300s slots, and the one the window ends inside has
  // not closed.
  assert.equal(expectedSlots({ from: NOW.getTime() - HOUR, to: NOW.getTime(), cadenceSeconds: CAD }), 12);
  assert.equal(expectedSlots({ from: NOW.getTime() - 60_000, to: NOW.getTime(), cadenceSeconds: CAD }), 0,
    "a window shorter than one slot expects nothing");
});

check("a writer identity is reduced to something the column's CHECK accepts", () => {
  assert.equal(normalizeWriterId("Railway-Replica ABC"), "railway-replica-abc");
  assert.equal(normalizeWriterId("!!!"), "unknown-instance", "an unusable identity falls back rather than failing the insert forever");
  assert.match(resolveWriterIdentity({ RAILWAY_REPLICA_ID: "rep-1", HEARTBEAT_PID: "42" }), /^rep-1\.42$/);
  assert.notEqual(
    resolveWriterIdentity({ RAILWAY_REPLICA_ID: "a", HEARTBEAT_PID: "1" }),
    resolveWriterIdentity({ RAILWAY_REPLICA_ID: "b", HEARTBEAT_PID: "1" }),
    "two replicas of one deployment are two writers, or the composite key under-counts them",
  );
});

check("the row a writer builds carries the slot, the observation and its retention", () => {
  const row = buildHeartbeatRow({ now: new Date("2026-08-20T12:03:07.000Z"), writerId: "w.1" });
  assert.equal(row.tick_at, "2026-08-20T12:00:00.000Z");
  assert.equal(row.observed_at, "2026-08-20T12:03:07.000Z", "lateness is preserved, so late and missing stay different");
  assert.equal(row.cadence_seconds, CAD);
  assert.ok(new Date(row.retain_until) > new Date(row.tick_at));
});

// ─────────────────────────────────────────────────────────────────────────────
// §4.5 — what the heartbeat's own absence means. NEVER a healthy zero.
// ─────────────────────────────────────────────────────────────────────────────

const WINDOW_24H = Object.freeze({ key: "24h", from: new Date(NOW.getTime() - DAY).toISOString(), to: NOW.toISOString() });

check("an empty store is unavailable/never_reported, with NO value field", () => {
  // REGRESSION GUARD. This returned `{ state: "ok", value: 0 }` until the live
  // smoke found it: `new Date(null)` is the epoch, not Invalid Date, so an
  // absent earliest-tick sailed through the never-reported guard and coverage
  // rendered a healthy zero — in the one file whose job is to refuse one.
  const coverage = evaluateHeartbeatCoverage({ slots: [], earliestRetainedAt: null, window: WINDOW_24H });
  assert.equal(coverage.envelope.state, "unavailable");
  assert.equal(coverage.envelope.reason, COVERAGE_REASON.NEVER_REPORTED);
  assert.equal(Object.hasOwn(coverage.envelope, "value"), false);
  assert.equal(coverage.attestation, COVERAGE_ATTESTATION.UNATTESTED);
});

check("a failed heartbeat read is unavailable, not a gap", () => {
  const coverage = evaluateHeartbeatCoverage({ window: WINDOW_24H, readReason: "boom" });
  assert.equal(coverage.envelope.reason, COVERAGE_REASON.READ_FAILED);
  assert.equal(Object.hasOwn(coverage.envelope, "value"), false);
  assert.equal(coverage.attestation, COVERAGE_ATTESTATION.UNATTESTED);
});

check("a window older than the heartbeat itself is unattested, not a frightening percentage", () => {
  // The LAUNCH case: the store is one day old and the owner picks 30 days.
  const dayOld = new Date(NOW.getTime() - DAY).toISOString();
  const coverage = evaluateHeartbeatCoverage({
    slots: slotsBetween(NOW.getTime() - DAY, NOW.getTime()),
    earliestRetainedAt: dayOld,
    window: { key: "30d", from: new Date(NOW.getTime() - 30 * DAY).toISOString(), to: NOW.toISOString() },
  });
  assert.equal(coverage.envelope.reason, COVERAGE_REASON.STARTED_AFTER_WINDOW);
  assert.equal(Object.hasOwn(coverage.envelope, "value"), false);
});

check("a fully covered window is complete; a holed one names the gap without shrinking the total", () => {
  const from = NOW.getTime() - HOUR;
  const all = slotsBetween(from, NOW.getTime());
  const complete = evaluateHeartbeatCoverage({
    slots: all, earliestRetainedAt: all[0],
    window: { key: "1h", from: new Date(from).toISOString(), to: NOW.toISOString() },
  });
  assert.equal(complete.attestation, COVERAGE_ATTESTATION.COMPLETE);
  assert.equal(complete.envelope.value, 12);
  assert.equal(complete.missed.value, 0);

  const holed = evaluateHeartbeatCoverage({
    slots: all.filter((_, index) => index !== 4 && index !== 5), earliestRetainedAt: all[0],
    window: { key: "1h", from: new Date(from).toISOString(), to: NOW.toISOString() },
  });
  assert.equal(holed.attestation, COVERAGE_ATTESTATION.INCOMPLETE);
  assert.equal(holed.expected.value, 12, "the denominator does not shrink to hide the hole");
  assert.equal(holed.missed.value, 2);
  assert.equal(holed.longestGapSeconds.value, 2 * CAD,
    "one two-slot hole and two scattered misses are different events");
});

check("two instances at one slot are ONE covered slot and TWO writers — §4.2 is not silently widened", () => {
  const from = NOW.getTime() - HOUR;
  const all = slotsBetween(from, NOW.getTime());
  const coverage = evaluateHeartbeatCoverage({
    slots: [...all, ...all], writersInWindow: 2, earliestRetainedAt: all[0],
    window: { key: "1h", from: new Date(from).toISOString(), to: NOW.toISOString() },
  });
  assert.equal(coverage.claim, HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE);
  assert.equal(coverage.envelope.value, 12, "duplicate rows at one slot are one covered slot");
  assert.equal(coverage.writersObserved.value, 2, "writers are observable beside the claim");
});

// ─── the reader's bound: writers MULTIPLY rows ──────────────────────────────

const readerTests = [];
function asyncCheck(label, fn) { readerTests.push([label, fn]); }

asyncCheck("a capped read reports its HORIZON instead of under-counting the part it never fetched", async () => {
  // The trap: three live instances write three rows per slot, so a row cap is
  // reached three times sooner than a slot cap. Before the horizon existed this
  // returned `ok: false` and every window went unattested — a healthy
  // multi-instance deployment disabling its own monitoring by growing.
  // MID-HOUR on purpose. At exactly 12:00:00 the "current hour" window is
  // [12:00, 12:00] — zero slots long, correctly unattestable — so a NOW on the
  // hour boundary would make this assert the wrong thing for the right reason.
  const MID = new Date("2026-08-20T12:30:00.000Z");
  const recent = slotsBetween(MID.getTime() - HOUR, MID.getTime());
  const model = {
    async readCoverageWindow() {
      return {
        ok: true,
        slots: recent,
        writersInWindow: 3,
        earliestRetainedAt: new Date(MID.getTime() - 200 * DAY).toISOString(),
        readCoversFrom: new Date(MID.getTime() - HOUR).toISOString(),
        truncated: true,
      };
    },
  };
  const coverage = await readHealthCoverage({
    selectedWindow: { key: "30d", from: new Date(MID.getTime() - 30 * DAY).toISOString(), to: MID.toISOString() },
    retainedWindow: { key: "retained_history", from: new Date(MID.getTime() - 200 * DAY).toISOString(), to: MID.toISOString() },
    now: MID, model,
  });
  assert.equal(coverage.selected.envelope.reason, COVERAGE_REASON.WINDOW_EXCEEDS_READ_LIMIT,
    "the 30-day window is refused BY NAME, not evaluated against rows nobody fetched");
  assert.equal(Object.hasOwn(coverage.selected.envelope, "value"), false);
  assert.equal(coverage.currentHour.attestation, COVERAGE_ATTESTATION.COMPLETE,
    "…while the current hour, which the read DID cover, is still attested");
  assert.equal(coverage.coveredDays.size, 0, "and no partially-read day enters a rate baseline");
});

asyncCheck("a heartbeat read failure withdraws every coverage answer rather than half of them", async () => {
  const model = { async readCoverageWindow() { return { ok: false, code: "HEARTBEAT_READ_FAILED" }; } };
  const coverage = await readHealthCoverage({
    selectedWindow: { key: "24h", from: new Date(NOW.getTime() - DAY).toISOString(), to: NOW.toISOString() },
    retainedWindow: { key: "retained_history", from: new Date(NOW.getTime() - DAY).toISOString(), to: NOW.toISOString() },
    now: NOW, model,
  });
  for (const key of ["selected", "retained", "currentHour"]) {
    assert.equal(coverage[key].attestation, COVERAGE_ATTESTATION.UNATTESTED, `${key} is unattested`);
    assert.equal(Object.hasOwn(coverage[key].envelope, "value"), false, `${key} carries no value`);
  }
  assert.equal(coverage.coveredDays.size, 0);
  assert.equal(coverage.readOk, false);
});

asyncCheck("a thrown heartbeat read never propagates into the diagnostics read", async () => {
  const model = { async readCoverageWindow() { throw new Error("network"); } };
  const coverage = await readHealthCoverage({
    selectedWindow: { key: "24h", from: new Date(NOW.getTime() - DAY).toISOString(), to: NOW.toISOString() },
    retainedWindow: { key: "retained_history", from: null, to: NOW.toISOString() },
    now: NOW, model,
  });
  assert.equal(coverage.readOk, false, "coverage degrades; the four facts still get to be read");
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 — coverage-aware reporting, and NO SCORE
// ─────────────────────────────────────────────────────────────────────────────

function projection({ rows = [], coverage = null, window = "24h", readReason = null } = {}) {
  return buildOperationalHealthDiagnostics({
    rollups: rows, vocabulary: VOCABULARY, window, now: NOW, readReason, coverage,
  });
}

const FULL_COVERAGE = (() => {
  const from = NOW.getTime() - DAY;
  const all = slotsBetween(from, NOW.getTime());
  const evaluate = (windowKey, fromMs) => evaluateHeartbeatCoverage({
    slots: all, writersInWindow: 1, earliestRetainedAt: all[0],
    window: { key: windowKey, from: new Date(fromMs).toISOString(), to: NOW.toISOString() },
  });
  return {
    selected: evaluate("24h", from),
    retained: evaluate("retained_history", from),
    currentHour: evaluate("current_hour", NOW.getTime() - HOUR),
    coveredDays: coveredDaySet(35, NOW.getTime()),
  };
})();

check("every one of the four measurements gains a coverage qualifier", () => {
  const health = projection({
    rows: [healthRow({ key: "message-writes", at: NOW.getTime() - HOUR, aggregate: { events: 10, succeeded: 10, failed: 0, last_successful_at: NOW.getTime() - HOUR } })],
    coverage: FULL_COVERAGE,
  });
  // JUSTIFIED DIFF (Phase 7.2 §4). 4 → 5: `slowest_observed_read_hour` joins
  // the measurements. The property this check protects — that EVERY
  // measurement carries its own coverage qualifier rather than sharing a banner
  // — is exactly as strong with five as with four, and the loop below proves it
  // for whatever the count is.
  assert.equal(health.current.length, 5);
  for (const measure of health.current) {
    assert.ok(measure.coverage, `${measure.key} carries a coverage qualifier`);
    assert.ok(Object.values(COVERAGE_ATTESTATION).includes(measure.coverage.attestation));
  }
});

check("a measurement over an uncovered window says so rather than reading as a total", () => {
  const health = projection({
    rows: [healthRow({ key: "message-writes", at: NOW.getTime() - HOUR, aggregate: { events: 10, succeeded: 10, failed: 0 } })],
    coverage: null,
  });
  for (const measure of health.current) {
    assert.equal(measure.coverage.attestation, COVERAGE_ATTESTATION.UNATTESTED);
  }
  assert.equal(health.coverage.envelope.state, "unavailable");
  assert.equal(Object.hasOwn(health.coverage.envelope, "value"), false);
});

check("the status vector is seven elements and states IN THE PAYLOAD that no score was built", () => {
  const health = projection({ rows: [], coverage: FULL_COVERAGE });
  // JUSTIFIED DIFF (Phase 7.2). Five → seven: the latency measurement and the
  // probe plane. Neither is a score in disguise — `slowest_observed_read_hour`
  // is one bucket's exact percentile and `probes` is a three-state freshness
  // fact per signal — and the refusal below is unchanged and re-asserted.
  assert.deepEqual(health.statusVector.elements, [
    "last_successful_write", "failed_writes", "degraded_reads", "dependencies_unavailable",
    "slowest_observed_read_hour", "coverage", "probes",
  ]);
  assert.equal(health.statusVector.score, null);
  assert.equal(health.statusVector.scoreReason, "not_built_by_decision");
});

check("nothing in the payload is a percentage, grade, colour or composite", () => {
  const health = projection({
    rows: [healthRow({ key: "message-writes", at: NOW.getTime() - HOUR, aggregate: { events: 10, succeeded: 9, failed: 1 } })],
    coverage: FULL_COVERAGE,
  });
  // Checked by KEY rather than by substring: the payload legitimately contains
  // the WORD "grade" inside `scoreNote`, which is the sentence explaining that
  // no grade exists. A test that failed on that would be forbidding the
  // explanation rather than the thing.
  const forbiddenKeys = ["healthScore", "grade", "uptime", "percent", "tone", "colour", "color", "severity", "level"];
  const walk = (node, path = "$") => {
    if (Array.isArray(node)) { node.forEach((item, index) => walk(item, `${path}[${index}]`)); return; }
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      assert.equal(forbiddenKeys.includes(key), false, `${path}.${key} is a score wearing different clothes`);
      walk(value, `${path}.${key}`);
    }
  };
  walk(health);
  // Coverage carries covered SLOTS and the denominator beside it, not a ratio.
  assert.equal(health.coverage.envelope.value, health.coverage.expected.value - health.coverage.missed.value);
});

check("the coverage record carries the §4.2 decision as a token AND the one sentence for it", () => {
  const health = projection({ rows: [], coverage: FULL_COVERAGE });
  assert.equal(health.coverage.claim, HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE);
  assert.match(health.coverage.claimText, /at least one backend instance/i);
  assert.match(health.coverage.claimText, /not a claim that every running instance/i,
    "the sentence must refuse the stronger claim out loud");
});

// ─────────────────────────────────────────────────────────────────────────────
// §6 — the anomaly rules
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A Verse behaving normally: 35 heartbeat-covered days of a steady 2% write
 * failure rate and 1% read degradation, plus one quiet hour today.
 *
 * Baseline rows are pinned to 02:00/06:00/10:00 UTC of each PAST day so that
 * every one of them falls in exactly one calendar day AND outside the 24-hour
 * rate window. The first fixture put them at `NOW - day*DAY + hour*HOUR`, which
 * dropped six of "yesterday's" rows inside the 24h window and diluted the spike
 * the test was trying to measure — the fixture disagreeing with the rule, which
 * is the failure mode that makes a test report the wrong thing.
 */
function normalVerseRows() {
  const rows = [];
  for (let day = 1; day <= 35; day += 1) {
    const midnight = Date.UTC(2026, 7, 20 - day);
    for (const hour of [2, 6, 10]) {
      const at = midnight + hour * HOUR;
      rows.push(healthRow({ key: "message-writes", at, aggregate: { events: 100, succeeded: 98, failed: 2, last_successful_at: at } }));
      rows.push(healthRow({ key: "runtime-reads", at, aggregate: { events: 100, succeeded: 99, degraded: 1 } }));
      rows.push(healthRow({ key: "chat-dependency", at, aggregate: { events: 4, available: 4, unavailable: 0, current_unavailable: 0 } }));
    }
  }
  // Today, at the same steady rate. The dependency row is placed BEFORE the
  // current hour so a test that adds a later observation is genuinely the
  // latest one.
  rows.push(healthRow({ key: "message-writes", at: NOW.getTime() - HOUR, aggregate: { events: 100, succeeded: 98, failed: 2, last_successful_at: NOW.getTime() - HOUR } }));
  rows.push(healthRow({ key: "runtime-reads", at: NOW.getTime(), aggregate: { events: 100, succeeded: 99, degraded: 1 } }));
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime() - 3 * HOUR, aggregate: { events: 4, available: 4, unavailable: 0, current_unavailable: 0 } }));
  return rows;
}

function claims(rows, coverage = FULL_COVERAGE) {
  return evaluateOperationalHealthClaims({
    rows, vocabulary: VOCABULARY, now: NOW,
    coverage: coverage?.selected ?? null,
    currentHourCoverage: coverage?.currentHour ?? null,
    coveredDays: coverage?.coveredDays ?? new Set(),
  });
}

check("A VERSE BEHAVING NORMALLY PRODUCES NO CLAIM — the demonstration that matters most", () => {
  const result = claims(normalVerseRows());
  assert.deepEqual([...result.claims], [], "silence is the common case");
  assert.equal(result.status, CLAIM_STATUS.NOTHING_UNUSUAL);
  assert.match(result.statusText, /none stands/i, "and it says WHY it is silent");
});

check("a rate rule is WITHHELD when coverage is unattested, not evaluated leniently", () => {
  const rows = normalVerseRows();
  // A real spike, but with no coverage to stand on.
  rows.push(healthRow({ key: "message-writes", at: NOW.getTime() - 2 * HOUR, aggregate: { events: 100, succeeded: 40, failed: 60 } }));
  const result = claims(rows, { selected: null, currentHour: null, coveredDays: FULL_COVERAGE.coveredDays });
  assert.deepEqual([...result.claims], []);
  assert.equal(result.status, CLAIM_STATUS.COVERAGE_UNATTESTED);
  assert.ok(result.withheld.some((item) => item.token === CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED));
});

check("a rate rule is WITHHELD without 35 heartbeat-covered baseline days", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "message-writes", at: NOW.getTime() - 2 * HOUR, aggregate: { events: 100, succeeded: 40, failed: 60 } }));
  const result = claims(rows, { ...FULL_COVERAGE, coveredDays: coveredDaySet(10, NOW.getTime()) });
  assert.deepEqual([...result.claims], []);
  assert.equal(result.status, CLAIM_STATUS.INSUFFICIENT_HISTORY);
  const withheld = result.withheld.find((item) => item.token === CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED);
  assert.match(withheld.detail, /10\/35 covered days/);
});

check("write_failure_rate_elevated stands on a real spike, and every number is reconstructible", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "message-writes", at: NOW.getTime() - 2 * HOUR, aggregate: { events: 200, succeeded: 60, failed: 140 } }));
  const result = claims(rows);
  const claim = result.claims.find((item) => item.token === CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED);
  assert.ok(claim, "the rule stands");
  assert.equal(claim.window.key, "24h");
  const byKey = new Map(claim.evidence.map((item) => [item.key, item]));
  assert.equal(byKey.get("write_observed").envelope.value, 300, "the denominator is the observed writes in the window");
  assert.equal(byKey.get("write_failed").envelope.value, 142);
  assert.equal(byKey.get("baseline_days").envelope.value, 35);
  for (const item of claim.evidence) {
    assert.ok(["ok", "unavailable", "not_applicable"].includes(item.envelope.state), `${item.key} is three-state`);
    assert.ok(item.window?.key, `${item.key} names its exact window`);
  }
});

check("a low-volume burst does not trip a rate rule", () => {
  const rows = normalVerseRows();
  // 100% failure, but on four operations. Below the floor, so silent.
  rows.push(healthRow({ key: "message-writes", at: NOW.getTime() - 2 * HOUR, aggregate: { events: 4, succeeded: 0, failed: 4 } }));
  const result = claims(rows);
  assert.equal(result.claims.some((item) => item.token === CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED), false);
});

check("read degradation needs COMPLETE CURRENT-HOUR coverage specifically, not the selected window's", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "runtime-reads", at: NOW.getTime(), aggregate: { events: 100, succeeded: 40, degraded: 60 } }));
  const stands = claims(rows);
  assert.ok(stands.claims.some((item) => item.token === CLAIM_TOKEN.READ_DEGRADATION_RATE_ELEVATED));

  // Selected window fully covered, current hour NOT. The rule is withdrawn.
  const hourHoled = evaluateHeartbeatCoverage({
    slots: slotsBetween(NOW.getTime() - HOUR, NOW.getTime()).slice(0, 6),
    earliestRetainedAt: new Date(NOW.getTime() - DAY).toISOString(),
    window: { key: "current_hour", from: new Date(NOW.getTime() - HOUR).toISOString(), to: NOW.toISOString() },
  });
  const withheld = claims(rows, { ...FULL_COVERAGE, currentHour: hourHoled });
  assert.equal(withheld.claims.some((item) => item.token === CLAIM_TOKEN.READ_DEGRADATION_RATE_ELEVATED), false);
});

check("dependency_last_observed_unavailable stands WITHOUT coverage, and never says 'active'", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime() - 30 * 60_000, aggregate: { events: 1, available: 0, unavailable: 1, current_unavailable: 1 } }));
  // No coverage at all: the two rate rules are withdrawn, this one is not,
  // because it rests on a stored fact rather than on a rate over an interval.
  const result = claims(rows, { selected: null, currentHour: null, coveredDays: new Set() });
  const claim = result.claims.find((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE);
  assert.ok(claim, "a stored fact does not need platform coverage to be true");
  assert.equal(/\bactive\b|\bis down\b|\bcurrently unavailable\b/i.test(claim.text), false,
    "Phase 7's caution: 'last observed unavailable' is what the data supports");
  const byKey = new Map(claim.evidence.map((item) => [item.key, item]));
  assert.equal(byKey.get("observation_age_seconds").envelope.value, 1800);
});

check("a recovered dependency stops the claim", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime() - 30 * 60_000, aggregate: { events: 1, unavailable: 1, current_unavailable: 1 } }));
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime() - 10 * 60_000, aggregate: { events: 1, available: 1, current_unavailable: 0 } }));
  const result = claims(rows);
  assert.equal(result.claims.some((item) => item.token === CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE), false);
});

check("`expected_signal_absent` was NOT built", () => {
  assert.equal(Object.values(CLAIM_TOKEN).includes("expected_signal_absent"), false);
  // JUSTIFIED DIFF (Phase 7.2 §3.4). 3 → 4 declared rules. The fourth is
  // `dependency_probe_unavailable`, which rests on a SCHEDULED CHECK rather
  // than on absent traffic — the distinction 7.1 §E2 turned on. The rule this
  // check refuses is still refused, and the source-count assertion below is the
  // guard that keeps it refused.
  assert.equal(HEALTH_CLAIM_DECLARATION.claims.length, 4);
  const body = source("backend-logic/verseArch/operationalTelemetry/operationalHealthClaims.js");
  // Named only in the comment that explains why it is absent.
  assert.equal((body.match(/expected_signal_absent/g) || []).length, 1);
});

check("every rule reports its own most likely false positive WHERE AN OWNER CAN SEE IT", () => {
  for (const declaration of HEALTH_CLAIM_DECLARATION.claims) {
    assert.ok(declaration.falsePositive && declaration.falsePositive.length > 40,
      `${declaration.token} names its false positive`);
  }
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime(), aggregate: { events: 1, unavailable: 1, current_unavailable: 1 } }));
  const claim = claims(rows).claims[0];
  assert.ok(claim.falsePositive, "and it travels on the claim itself, not only in the declaration");
});

check("prose comes from the declaration, never composed at runtime", () => {
  const rows = normalVerseRows();
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime(), aggregate: { events: 1, unavailable: 1, current_unavailable: 1 } }));
  const claim = claims(rows).claims[0];
  const declared = HEALTH_CLAIM_DECLARATION.claims.find((item) => item.token === claim.token);
  assert.equal(claim.text, declared.text);
  assert.equal(claim.falsePositive, declared.falsePositive);
});

check("the claims reach the projection, and silence reaches it too", () => {
  const silent = projection({ rows: normalVerseRows(), coverage: FULL_COVERAGE });
  assert.deepEqual([...silent.claims], []);
  assert.equal(silent.claimStatus.status, CLAIM_STATUS.NOTHING_UNUSUAL);

  const rows = normalVerseRows();
  rows.push(healthRow({ key: "chat-dependency", at: NOW.getTime(), aggregate: { events: 1, unavailable: 1, current_unavailable: 1 } }));
  const speaking = projection({ rows, coverage: FULL_COVERAGE });
  assert.equal(speaking.claims.length, 1);
  assert.equal(speaking.claimStatus.status, CLAIM_STATUS.CLAIMS);
});

check("a failed source read evaluates no rule at all", () => {
  const health = projection({ rows: [], coverage: FULL_COVERAGE, readReason: "read_failed" });
  assert.deepEqual([...health.claims], []);
  assert.equal(health.claimStatus.status, CLAIM_STATUS.READ_FAILED);
});

// ─────────────────────────────────────────────────────────────────────────────
// §7.2 — the composer, from the member's side
// ─────────────────────────────────────────────────────────────────────────────

const CHANNEL = Object.freeze({ id: 1, write_policy: "members", read_policy: "members", posting_mode: "open" });
const VERSE = Object.freeze({ verse_id: 41, owner_user_id: 900, governance: null });
const MEMBER = Object.freeze({ id: 5, verse_id: 41, user_id: 7, role: "member", status: "active", subaccount_id: 3, metadata: {} });

check("an unrestricted member's composer is enabled", () => {
  assert.equal(resolveChannelPostingState({
    channel: CHANNEL, role: "member", isOwner: false, membership: MEMBER, verse: VERSE,
  }), "enabled");
});

check("A MUTED MEMBER SEES THE RESTRICTION BEFORE THEY TYPE — the §11 exit clause", () => {
  const muted = { ...MEMBER, metadata: { muted_until: new Date(NOW.getTime() + HOUR).toISOString() } };
  assert.equal(resolveChannelPostingState({
    channel: CHANNEL, role: "member", isOwner: false, membership: muted, verse: VERSE, now: NOW.getTime(),
  }), "read_only", "this rendered `enabled` before Phase 7.1, and the member learned on a 403");
});

check("an EXPIRED mute lifts itself, with no sweeper", () => {
  const expired = { ...MEMBER, metadata: { muted_until: new Date(NOW.getTime() - HOUR).toISOString() } };
  assert.equal(resolveChannelPostingState({
    channel: CHANNEL, role: "member", isOwner: false, membership: expired, verse: VERSE, now: NOW.getTime(),
  }), "enabled");
});

check("a custom role without verse.chat.write renders read_only", () => {
  const governed = {
    ...VERSE,
    // A REAL capability that is not CHAT_WRITE. `verse.chat.read` does not exist
    // in the descriptor table, and `normalizeCustomRoles` rejects a role naming
    // an unknown capability outright — so the first fixture defined a role that
    // never resolved, the actor fell back to the built-in `member` grade, and the
    // composer correctly rendered `enabled`. The test was wrong, not the code.
    governance: { roles: [{ id: "lurker", label: "Lurker", capabilities: ["verse.resources.view"] }] },
  };
  const lurker = { ...MEMBER, metadata: { custom_role: "lurker" } };
  assert.equal(resolveChannelPostingState({
    channel: CHANNEL, role: "member", isOwner: false, membership: lurker, verse: governed,
  }), "read_only");
});

check("the owner is exempt, because a muted-owner row can only be drift", () => {
  const muted = { ...MEMBER, user_id: 900, metadata: { muted_until: new Date(NOW.getTime() + HOUR).toISOString() } };
  assert.equal(resolveChannelPostingState({
    channel: CHANNEL, role: "owner", isOwner: true, membership: muted, verse: VERSE, now: NOW.getTime(),
  }), "enabled");
});

check("a channel policy denial still wins, ahead of everything else", () => {
  assert.equal(resolveChannelPostingState({
    channel: { ...CHANNEL, write_policy: "mod" }, role: "member", isOwner: false, membership: MEMBER, verse: VERSE,
  }), "read_only");
  assert.equal(resolveChannelPostingState({
    channel: { ...CHANNEL, posting_mode: "announcements" }, role: "member", isOwner: false, membership: MEMBER, verse: VERSE,
  }), "read_only", "announcement mode is owner-only for writes");
});

check("BOTH recipe services ask the authority, and NEITHER calls the policy helper any more", () => {
  for (const file of [
    "backend-logic/verseArch/channelHub/wall/wallSummaryService.js",
    "backend-logic/verseArch/channelHub/dock/dockService.js",
  ]) {
    const body = source(file);
    // JUSTIFIED DIFF (Phase 7.2 §5.3). The services now call
    // `resolveChannelPostingRestriction`, of which `resolveChannelPostingState`
    // is a projection. Matching the OLD name would have kept passing — it still
    // appears in both files' comments — which is a test certifying prose. The
    // property this check protects is that the services ask the AUTHORITY and
    // never the policy helper, and it is asserted against the name they call.
    assert.match(body, /resolveChannelPostingRestriction\s*\(/, `${file} calls the shared authority`);
    assert.equal(/channelPolicyAllows\s*\(/.test(body), false, `${file} makes no direct policy call`);
    assert.match(body, /membership: authority\.membership/, `${file} passes the membership the mute lives on`);
    assert.match(body, /verse: authority\.verse/, `${file} passes the verse the custom roles live on`);
  }
});

check("the models SELECT the columns the resolver reads — the wrong-column trap, closed", () => {
  // In-memory contracts cannot catch this: a fixture membership has `metadata`
  // because the fixture author wrote it, while production's projection does not
  // unless the column is named. An absent `metadata` parses as "not muted", so
  // the repair would pass every test above and change nothing live.
  for (const file of [
    "backend-logic/verseArch/channelHub/wall/wallSummaryModel.js",
    "backend-logic/verseArch/channelHub/dock/dockModel.js",
  ]) {
    const body = source(file);
    assert.match(body, /\.select\("verse_id, owner_user_id, template_key, status, is_predefined, governance"\)/,
      `${file} selects governance`);
    assert.match(body, /\.select\("id, verse_id, user_id, role, subaccount_id, status, metadata"\)/,
      `${file} selects metadata`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §3.3 — the exposure survey's own classifier
// ─────────────────────────────────────────────────────────────────────────────

check("the exposure classifier refuses a raw grant STRING rather than misreporting it", () => {
  // The first live run reported EXPOSED: 0 against a database with 35
  // browser-writable tables, because `array_agg(privilege_type)` on an unparsed
  // domain type arrives as "{DELETE,INSERT,…}" and `new Set(thatString)` is a
  // set of characters. A survey that reports the wrong thing is worse than one
  // that fails.
  assert.throws(
    () => classifyExposure({ rls: false, policies: 0, apiPrivileges: "{DELETE,INSERT,SELECT}" }),
    /must be an array/,
  );
  assert.equal(classifyExposure({ rls: false, policies: 0, apiPrivileges: ["SELECT", "INSERT"] }), EXPOSURE.EXPOSED);
  assert.equal(classifyExposure({ rls: false, policies: 0, apiPrivileges: ["SELECT"] }), EXPOSURE.EXPOSED_READ);
  assert.equal(classifyExposure({ rls: false, policies: 0, apiPrivileges: [] }), EXPOSURE.CLOSED_NO_GRANT);
  assert.equal(classifyExposure({ rls: true, policies: 2, apiPrivileges: ["SELECT"] }), EXPOSURE.POLICY_GATED);
  assert.equal(classifyExposure({ rls: true, policies: 0, apiPrivileges: ["SELECT"] }), EXPOSURE.SERVICE_ONLY,
    "RLS with zero policies refuses every non-BYPASSRLS role regardless of grant");
});

for (const [label, fn] of readerTests) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${label}`);
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`FAIL ${label}\n     ${error.message}`);
  }
}

console.log(`\nCommand Panel Phase 7.1 health extension contract — ${passed}/${passed + failures.length} checks passed`);
if (failures.length) {
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
