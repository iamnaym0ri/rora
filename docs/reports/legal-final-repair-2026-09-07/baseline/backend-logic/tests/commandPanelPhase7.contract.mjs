import assert from "node:assert/strict";
import test from "node:test";

import {
  HEALTH_DIAGNOSTICS_REASON,
  HEALTH_MEASURE,
  buildOperationalHealthDiagnostics,
} from "../verseArch/operationalTelemetry/operationalHealthDiagnostics.js";
import { makeOperationalTelemetryService } from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import { getRecipeTelemetryVocabulary } from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";

const NOW = new Date("2026-08-20T12:34:56.000Z");
const INSTANCE = "11111111-1111-4111-8111-111111111111";
const VOCABULARY = getRecipeTelemetryVocabulary("channel_hub");

function row({
  metricKey,
  start,
  aggregate,
  valueState = "ok",
  reason = null,
  sampleCount = null,
  coordinateKind = "verse",
  coordinateKey = "all",
}) {
  const bucketStart = new Date(start).toISOString().replace(".000Z", "+00:00");
  const events = Number(aggregate?.events || 0);
  return {
    verse_id: 41,
    recipe_key: "channel_hub",
    recipe_instance_id: INSTANCE,
    metric_family: "health",
    metric_key: metricKey,
    metric_kind: metricKey.endsWith("dependencies") ? "state" : "counter",
    bucket_kind: "hour",
    bucket_start: bucketStart,
    coordinate_kind: coordinateKind,
    coordinate_key: coordinateKey,
    value_state: valueState,
    reason,
    aggregate: valueState === "ok" ? aggregate : {},
    sample_count: sampleCount == null ? events : sampleCount,
    first_event_at: events ? bucketStart : null,
    last_event_at: events ? new Date(new Date(start).getTime() + 15 * 60_000).toISOString().replace(".000Z", "+00:00") : null,
    recomputed_at: NOW.toISOString().replace(".000Z", "+00:00"),
    retain_until: "2027-09-24T00:00:00+00:00",
  };
}

function canonicalRows({ dependency = "available" } = {}) {
  return [
    row({
      metricKey: "health.message-writes",
      start: "2026-08-20T09:00:00Z",
      aggregate: { events: 3, succeeded: 2, failed: 1, last_successful_at: Date.parse("2026-08-20T09:12:00Z"), current_unavailable: 0 },
    }),
    row({
      metricKey: "health.message-writes",
      start: "2026-08-20T10:00:00Z",
      aggregate: { events: 1, succeeded: 1, failed: 0, last_successful_at: Date.parse("2026-08-20T10:07:00Z"), current_unavailable: 0 },
    }),
    // A real 5c slice must never enter the Verse-wide Phase 7 arithmetic.
    row({
      metricKey: "health.message-writes",
      start: "2026-08-20T10:00:00Z",
      aggregate: { events: 1, succeeded: 0, failed: 99, current_unavailable: 0 },
      coordinateKind: "channel",
      coordinateKey: "35",
    }),
    row({
      metricKey: "health.channel-reads",
      start: "2026-08-20T10:00:00Z",
      aggregate: { events: 4, succeeded: 2, degraded: 2, current_unavailable: 0 },
    }),
    row({
      metricKey: "health.realtime-dependencies",
      start: "2026-08-20T08:00:00Z",
      aggregate: { events: 1, unavailable: 1, available: 0, current_unavailable: 1 },
    }),
    row({
      metricKey: "health.realtime-dependencies",
      start: "2026-08-20T11:00:00Z",
      aggregate: dependency === "available"
        ? { events: 1, unavailable: 0, available: 1, current_unavailable: 0 }
        : { events: 1, unavailable: 1, available: 0, current_unavailable: 1 },
    }),
  ];
}

function byMeasure(output) {
  return new Map(output.current.map((measure) => [measure.key, measure]));
}

test("the four fact-only measures reconstruct from named whole-Verse hourly rows", () => {
  const output = buildOperationalHealthDiagnostics({
    rollups: canonicalRows(),
    vocabulary: VOCABULARY,
    window: "24h",
    now: NOW,
  });
  const measures = byMeasure(output);
  // JUSTIFIED DIFF (Phase 7.2 §4). 4 → 5: `slowest_observed_read_hour` joins
  // the fact-only measurements. Phase 7 §F1 recorded that request duration
  // exists on raw events and is not folded, so a Verse that works but crawls
  // read as perfectly healthy; the fold now keeps an exact per-hour p95 and
  // this is the measurement that surfaces it. The four measurements this suite
  // was written to protect are asserted unchanged immediately below.
  assert.equal(measures.size, 5);
  assert.deepEqual(measures.get(HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE).envelope, {
    state: "ok",
    value: Date.parse("2026-08-20T10:07:00Z"),
  });
  assert.deepEqual(measures.get(HEALTH_MEASURE.FAILED_WRITES).envelope, { state: "ok", value: 1 });
  assert.deepEqual(measures.get(HEALTH_MEASURE.DEGRADED_READS).envelope, { state: "ok", value: 2 });
  assert.deepEqual(measures.get(HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE).envelope, { state: "ok", value: 0 });
  // And the fifth is honest about a fixture whose rows predate the latency
  // fold: no sample, therefore NO NUMBER. `ok/0` here would say every request
  // was instantaneous, which is the exact defect the three-state rule exists to
  // forbid — and it is what every rollup written before Phase 7.2 will report.
  const slowest = measures.get(HEALTH_MEASURE.SLOWEST_READ_HOUR);
  assert.deepEqual(slowest.envelope, { state: "unavailable", reason: "no_latency_observed" });
  assert.equal(Object.hasOwn(slowest.envelope, "value"), false);
  assert.deepEqual(output.claims, []);

  for (const measure of output.current) {
    assert.ok(measure.source.metricKeys.length > 0, measure.key);
    assert.ok(measure.source.metricKeys.every((key) => key.startsWith("health.")), measure.key);
    assert.ok(measure.source.field, measure.key);
    assert.equal(measure.source.bucketKind, "hour", measure.key);
    assert.deepEqual(measure.source.coordinate, { kind: "verse", key: "all" }, measure.key);
    assert.ok(measure.source.window.key, measure.key);
  }
});

test("the latest dependency transition controls current state", () => {
  const available = byMeasure(buildOperationalHealthDiagnostics({
    rollups: canonicalRows({ dependency: "available" }), vocabulary: VOCABULARY, window: "24h", now: NOW,
  })).get(HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE);
  const unavailable = byMeasure(buildOperationalHealthDiagnostics({
    rollups: canonicalRows({ dependency: "unavailable" }), vocabulary: VOCABULARY, window: "24h", now: NOW,
  })).get(HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE);
  assert.deepEqual(available.envelope, { state: "ok", value: 0 });
  assert.deepEqual(unavailable.envelope, { state: "ok", value: 1 });
  assert.equal(unavailable.source.observations[0].at, "2026-08-20T11:15:00+00:00");
});

test("a dependency that never reported is unavailable, never a healthy zero", () => {
  const output = buildOperationalHealthDiagnostics({
    rollups: canonicalRows().filter((entry) => entry.metric_key !== "health.realtime-dependencies"),
    vocabulary: VOCABULARY,
    window: "24h",
    now: NOW,
  });
  const dependency = byMeasure(output).get(HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE);
  assert.deepEqual(dependency.envelope, {
    state: "unavailable",
    reason: HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED,
  });
  assert.equal(Object.hasOwn(dependency.envelope, "value"), false);
  const series = output.history.find((entry) => entry.signalKind === "dependency");
  assert.equal(series.availability.state, "unavailable");
  assert.equal(series.points.length, 0);
});

test("a missing signal inside the selected window is unknown rather than a quiet zero", () => {
  const oldRead = row({
    metricKey: "health.channel-reads",
    start: "2026-08-18T10:00:00Z",
    aggregate: { events: 2, succeeded: 2, degraded: 0, current_unavailable: 0 },
  });
  const output = buildOperationalHealthDiagnostics({
    rollups: [
      ...canonicalRows().filter((entry) => entry.metric_key !== "health.channel-reads"),
      oldRead,
    ],
    vocabulary: VOCABULARY,
    window: "24h",
    now: NOW,
  });
  const reads = byMeasure(output).get(HEALTH_MEASURE.DEGRADED_READS);
  assert.deepEqual(reads.envelope, {
    state: "unavailable",
    reason: HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED_IN_WINDOW,
  });
  assert.equal(Object.hasOwn(reads.envelope, "value"), false);
});

test("an unavailable bucket makes a window aggregate unavailable instead of smaller", () => {
  const rows = canonicalRows();
  rows.push(row({
    metricKey: "health.channel-reads",
    start: "2026-08-20T11:00:00Z",
    aggregate: {},
    valueState: "unavailable",
    reason: "source_truncated",
    sampleCount: 50_000,
  }));
  const output = buildOperationalHealthDiagnostics({ rollups: rows, vocabulary: VOCABULARY, window: "24h", now: NOW });
  const reads = byMeasure(output).get(HEALTH_MEASURE.DEGRADED_READS);
  assert.deepEqual(reads.envelope, { state: "unavailable", reason: "source_truncated" });
  assert.equal(Object.hasOwn(reads.envelope, "value"), false);
});

test("a malformed aggregate field is unavailable rather than a fabricated zero", () => {
  const rows = canonicalRows();
  rows[0] = row({
    metricKey: "health.message-writes",
    start: "2026-08-20T09:00:00Z",
    aggregate: { events: 3, succeeded: 2, last_successful_at: Date.parse("2026-08-20T09:12:00Z"), current_unavailable: 0 },
  });
  const output = buildOperationalHealthDiagnostics({ rollups: rows, vocabulary: VOCABULARY, window: "24h", now: NOW });
  const writes = byMeasure(output).get(HEALTH_MEASURE.FAILED_WRITES);
  assert.deepEqual(writes.envelope, { state: "unavailable", reason: "not_computed" });
  assert.equal(Object.hasOwn(writes.envelope, "value"), false);
  assert.deepEqual(output.history[0].points[0].envelope, { state: "unavailable", reason: "not_computed" });
});

function serviceModel(rows, { failRead = false } = {}) {
  return {
    async listOperationalEvents() { return { ok: true, events: [], truncated: false }; },
    async upsertOperationalRollups() { return { ok: true, rollups: [] }; },
    async listOperationalRollups() {
      return failRead
        ? { ok: false, code: "FORCED_PHASE7_READ_FAILURE" }
        : { ok: true, rollups: rows, truncated: false };
    },
  };
}

// PHASE 7.1 — the heartbeat did not exist when this suite was written, so the
// service read had no second source. It has one now, and these two tests inject
// a stub for it: they are about the ROLLUP projection, and letting them make a
// live network call would make them slow, flaky and about something else.
// `readOk: false` is the honest stand-in — it is exactly what the real reader
// returns when the heartbeat cannot be consulted.
// PHASE 7.2 — the same stub reasoning, for the probe plane. These tests are
// about the ROLLUP projection; `readOk: false` is exactly what the real reader
// returns when the probe store cannot be consulted, and it is the state that
// withdraws every freshness-dependent claim rather than inventing one.
const noProbes = async ({ vocabulary }) => ({
  readOk: false,
  readCode: "PROBE_READ_FAILED",
  cadenceSeconds: 300,
  signals: (vocabulary?.healthSignals || []).map((signal) => ({
    signalKey: signal.key, signalKind: signal.kind, metricKey: `health.${signal.key}`,
    probed: signal.kind !== "write", freshness: "read_failed", reason: "probe_read_failed",
    observationAge: { state: "unavailable", reason: "probe_read_failed" },
    maxObservationAgeSeconds: 900, substrateState: null, targets: [],
    earliestObservedAt: null, latestObservedAt: null,
  })),
  byMetricKey: new Map(),
  checkedAt: new Date().toISOString(),
});

const noCoverage = async ({ selectedWindow, retainedWindow }) => ({
  selected: { attestation: "unattested", envelope: { state: "unavailable", reason: "platform_heartbeat_never_reported" }, window: selectedWindow },
  retained: { attestation: "unattested", envelope: { state: "unavailable", reason: "platform_heartbeat_never_reported" }, window: retainedWindow },
  currentHour: { attestation: "unattested", envelope: { state: "unavailable", reason: "platform_heartbeat_never_reported" } },
  coveredDays: new Set(),
  readOk: false,
});

test("the diagnostics endpoint projection is additive and survives PostgREST timestamp spelling", async () => {
  const service = makeOperationalTelemetryService({
    model: serviceModel(canonicalRows()),
    clock: () => NOW,
    coverageReader: noCoverage,
    probeReader: noProbes,
  });
  const output = await service.read({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    scope: "diagnostics",
    window: "24h",
  });
  assert.equal(output.available, true);
  assert.ok(Array.isArray(output.rows), "the Phase 3 rows contract remains present");
  // JUSTIFIED DIFF (Phase 7.1). Bumped from 1 because the envelope gained
  // `coverage` with real content, `claims` and `statusVector`.
  // JUSTIFIED DIFF (Phase 7.2). Bumped to 3 because it gained `probes`, a fifth
  // measurement, a `freshness` qualifier on every measurement and a `latency`
  // sibling on every history point. The three-state guarantees this suite
  // exists to protect are unchanged and still asserted above and below.
  assert.equal(output.health.version, 3);
  assert.equal(output.health.history[0].points[0].bucket.start.endsWith(".000Z"), true);
});

test("a forced rollup read failure reaches every health value as unavailable without zero", async () => {
  const service = makeOperationalTelemetryService({
    model: serviceModel([], { failRead: true }),
    clock: () => NOW,
    coverageReader: noCoverage,
    probeReader: noProbes,
  });
  const output = await service.read({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    scope: "diagnostics",
    window: "24h",
  });
  assert.equal(output.available, false);
  for (const measure of output.health.current) {
    assert.deepEqual(measure.envelope, { state: "unavailable", reason: "read_failed" });
    assert.equal(Object.hasOwn(measure.envelope, "value"), false);
  }
  // JUSTIFIED DIFF (Phase 7.1). The heartbeat IS installed now, so the reason a
  // reader sees when there is no coverage is that no tick has been retained —
  // not that the feature is missing. Both are `unavailable`, both carry no
  // `value`, and the rule this test protects ("never a healthy zero") is
  // unchanged: asserted immediately below.
  assert.equal(output.health.coverage.envelope.reason, "platform_heartbeat_never_reported");
  assert.equal(Object.hasOwn(output.health.coverage.envelope, "value"), false);
  assert.equal(output.health.coverage.attestation, "unattested");
});
