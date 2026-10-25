import {
  VALUE_REASON,
  VALUE_STATE,
  okValue,
  unavailableValue,
} from "../../roraArch/contracts/valueState.js";
import {
  COVERAGE_ATTESTATION,
  COVERAGE_REASON,
  HEARTBEAT_CADENCE_SECONDS,
  HEARTBEAT_CLAIM,
  HEARTBEAT_CLAIM_TEXT,
  COVERAGE_ATTESTATION_TEXT,
} from "../platformHeartbeat/platformHeartbeatContract.js";
import {
  PROBE_CADENCE_SECONDS,
  PROBE_CLAIM,
  PROBE_CLAIM_TEXT,
  PROBE_FRESHNESS,
  PROBE_FRESHNESS_REASON,
  PROBE_FRESHNESS_TEXT,
} from "../platformProbe/platformProbeContract.js";
import { CLAIM_STATUS, evaluateOperationalHealthClaims } from "./operationalHealthClaims.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const WINDOW_MS = Object.freeze({
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS,
  all: null,
});

// PHASE 7.1 — bumped to 2 because the envelope gained `coverage` with real
// content, `claims`, and `statusVector`.
//
// PHASE 7.2 — bumped to 3 because it gained `probes` (scheduled checks with a
// freshness contract), a fifth current measurement (`slowest_observed_read_hour`),
// a `freshness` qualifier on every measurement, and a `latency` sibling on every
// history point. Phase 8's terminal may render this object; it must not
// recompute an aggregate, infer a missing signal as zero, invent a score, or
// AVERAGE A PERCENTILE ACROSS BUCKETS — and the version is how it can tell
// which contract it is holding.
export const HEALTH_DIAGNOSTICS_VERSION = 3;

export const HEALTH_DIAGNOSTICS_REASON = Object.freeze({
  NEVER_REPORTED: "never_reported",
  NEVER_REPORTED_IN_WINDOW: "never_reported_in_window",
  NO_SUCCESSFUL_WRITE: "no_successful_write",
  // Retained as a legal reason, but no longer the answer: the heartbeat IS
  // installed. It is what a reader sees when a deployment has not armed the
  // writer at all, which is a different thing from a gap in its ticks.
  PLATFORM_HEARTBEAT_NOT_INSTALLED: "platform_heartbeat_not_installed",
  // PHASE 7.2 §4. An hour whose rows are perfectly readable and simply carry no
  // measured duration. Distinct from `not_computed` (the field is missing from
  // a row that should have had it) and from `never_reported_in_window` (there
  // is no row at all), because the remedy differs: this one resolves itself the
  // moment one observed request carries a duration.
  NO_LATENCY_OBSERVED: "no_latency_observed",
});

export const HEALTH_MEASURE = Object.freeze({
  LAST_SUCCESSFUL_WRITE: "last_successful_write",
  FAILED_WRITES: "failed_writes",
  DEGRADED_READS: "degraded_reads",
  DEPENDENCIES_UNAVAILABLE: "dependencies_unavailable",
  // PHASE 7.2 §4 — the fifth fact. Phase 7 §F1 recorded that request duration
  // exists on raw events and is not folded, so "works but crawls" and "fine"
  // have been the same reading. This is the cheapest real gap in the surface
  // and this closes it.
  SLOWEST_READ_HOUR: "slowest_observed_read_hour",
});

const MEASURE_LABEL = Object.freeze({
  [HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE]: "Last thing saved successfully",
  [HEALTH_MEASURE.FAILED_WRITES]: "Saves that failed",
  [HEALTH_MEASURE.DEGRADED_READS]: "Things that loaded badly",
  [HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE]: "Parts that weren\u2019t answering",
  [HEALTH_MEASURE.SLOWEST_READ_HOUR]: "Slowest hour for loading",
});

const HISTORY_FIELD = Object.freeze({
  write: "failed",
  read: "degraded",
  dependency: "unavailable",
});

const HISTORY_LABEL = Object.freeze({
  write: "Saves that failed",
  read: "Loads that went badly",
  dependency: "Unavailable observations",
});

function asDate(value, fallback = new Date()) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : fallback;
}

function rowTime(row) {
  return asDate(row?.last_event_at || row?.bucket_start || 0, new Date(0)).getTime();
}

function aggregateNumber(row, field) {
  const value = row?.aggregate?.[field];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function wholeVerseHealthHour(row) {
  return row?.metric_family === "health"
    && row?.bucket_kind === "hour"
    && String(row?.coordinate_kind || "verse") === "verse"
    && String(row?.coordinate_key || "all") === "all";
}

function metricKeyFor(signal) {
  return `health.${signal.key}`;
}

function source(metricKeys, field, window, extra = {}) {
  return Object.freeze({
    metricKeys: Object.freeze([...metricKeys]),
    field,
    bucketKind: "hour",
    coordinate: Object.freeze({ kind: "verse", key: "all" }),
    window: Object.freeze({ ...window }),
    ...extra,
  });
}

/**
 * The coverage qualifier that rides on ONE measurement.
 *
 * §5.1: "Every one of Phase 7's four measurements gains a coverage qualifier,
 * and the copy can stop saying 'observed' as a hedge." A measurement whose
 * window is completely covered means what it says; the same measurement over a
 * window with holes is a floor, not a total, and the difference has to travel
 * with the number rather than sitting in a banner above four of them.
 *
 * Deliberately COMPACT — attestation, what is missing, and why. The full
 * coverage record is a sibling on the envelope; duplicating it four times would
 * be four chances for the copies to disagree.
 */
function coverageQualifier(coverage) {
  if (!coverage) {
    return Object.freeze({
      attestation: COVERAGE_ATTESTATION.UNATTESTED,
      reason: COVERAGE_REASON.NEVER_REPORTED,
      missedSlots: null,
    });
  }
  return Object.freeze({
    attestation: coverage.attestation,
    reason: coverage.envelope?.state === VALUE_STATE.OK ? null : (coverage.envelope?.reason ?? null),
    missedSlots: coverage.missed?.state === VALUE_STATE.OK ? coverage.missed.value : null,
  });
}

function selectedWindow(window, at, rows) {
  const key = Object.hasOwn(WINDOW_MS, window) ? window : "7d";
  const duration = WINDOW_MS[key];
  const from = duration == null
    ? rows.reduce((earliest, row) => {
      const candidate = asDate(row.bucket_start, new Date(0));
      return earliest == null || candidate < earliest ? candidate : earliest;
    }, null)
    : new Date(at.getTime() - duration);
  return Object.freeze({
    key,
    from: from ? from.toISOString() : null,
    to: at.toISOString(),
  });
}

function retainedWindow(rows, at) {
  const from = rows.reduce((earliest, row) => {
    const candidate = asDate(row.bucket_start, new Date(0));
    return earliest == null || candidate < earliest ? candidate : earliest;
  }, null);
  return Object.freeze({
    key: "retained_history",
    from: from ? from.toISOString() : null,
    to: at.toISOString(),
    retentionDays: 400,
  });
}

/**
 * The retained-history window for a Verse's health rows.
 *
 * Exported because the COVERAGE READ needs the same bounds the projection will
 * use, and it happens before the projection runs. Deriving them twice — once
 * here and once in the service — is how a coverage answer ends up qualifying a
 * window one slot different from the one it is attached to.
 */
export function retainedHealthWindow(rollups = [], at = new Date()) {
  return retainedWindow((Array.isArray(rollups) ? rollups : []).filter(wholeVerseHealthHour), asDate(at));
}

function rowsForSignals(rows, signals) {
  const keys = new Set(signals.map(metricKeyFor));
  return rows.filter((row) => keys.has(row.metric_key));
}

function unavailableMeasure(key, kind, reason, metricKeys, field, window) {
  return Object.freeze({
    key,
    label: MEASURE_LABEL[key],
    kind,
    envelope: unavailableValue(reason),
    source: source(metricKeys, field, window),
  });
}

function countMeasure({ key, signals, rows, field, window, readReason = null }) {
  const metricKeys = signals.map(metricKeyFor);
  if (readReason) return unavailableMeasure(key, "counter", readReason, metricKeys, field, window);
  if (rows.length === 0) {
    return unavailableMeasure(
      key,
      "counter",
      HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED_IN_WINDOW,
      metricKeys,
      field,
      window,
    );
  }
  const unavailable = rows.find((row) => row.value_state !== VALUE_STATE.OK);
  if (unavailable) {
    return unavailableMeasure(
      key,
      "counter",
      unavailable.reason || VALUE_REASON.READ_FAILED,
      metricKeys,
      field,
      window,
    );
  }
  const values = rows.map((row) => aggregateNumber(row, field));
  if (values.some((value) => value == null)) {
    return unavailableMeasure(
      key,
      "counter",
      VALUE_REASON.NOT_COMPUTED,
      metricKeys,
      field,
      window,
    );
  }
  const value = values.reduce((sum, item) => sum + item, 0);
  return Object.freeze({
    key,
    label: MEASURE_LABEL[key],
    kind: "counter",
    envelope: okValue(value),
    source: source(metricKeys, field, window, { rowCount: rows.length }),
  });
}

function lastSuccessfulWriteMeasure({ signals, rows, window, readReason = null }) {
  const metricKeys = signals.map(metricKeyFor);
  if (readReason) {
    return unavailableMeasure(
      HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE,
      "timestamp",
      readReason,
      metricKeys,
      "last_successful_at",
      window,
    );
  }
  if (rows.length === 0) {
    return unavailableMeasure(
      HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE,
      "timestamp",
      HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED,
      metricKeys,
      "last_successful_at",
      window,
    );
  }

  let latestSuccess = null;
  for (const row of rows) {
    if (row.value_state !== VALUE_STATE.OK) continue;
    const candidate = aggregateNumber(row, "last_successful_at");
    if (candidate != null) latestSuccess = Math.max(latestSuccess || 0, candidate);
  }
  const laterUnavailable = rows
    .filter((row) => row.value_state !== VALUE_STATE.OK && rowTime(row) > Number(latestSuccess || 0))
    .sort((left, right) => rowTime(right) - rowTime(left))[0];
  if (laterUnavailable) {
    return unavailableMeasure(
      HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE,
      "timestamp",
      laterUnavailable.reason || VALUE_REASON.READ_FAILED,
      metricKeys,
      "last_successful_at",
      window,
    );
  }
  if (latestSuccess == null) {
    return unavailableMeasure(
      HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE,
      "timestamp",
      HEALTH_DIAGNOSTICS_REASON.NO_SUCCESSFUL_WRITE,
      metricKeys,
      "last_successful_at",
      window,
    );
  }
  return Object.freeze({
    key: HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE,
    label: MEASURE_LABEL[HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE],
    kind: "timestamp",
    envelope: okValue(latestSuccess),
    source: source(metricKeys, "last_successful_at", window, { rowCount: rows.length }),
  });
}

function dependenciesUnavailableMeasure({ signals, rows, window, readReason = null }) {
  const metricKeys = signals.map(metricKeyFor);
  if (readReason) {
    return unavailableMeasure(
      HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE,
      "counter",
      readReason,
      metricKeys,
      "current_unavailable",
      window,
    );
  }

  const latestRows = [];
  for (const signal of signals) {
    const latest = rows
      .filter((row) => row.metric_key === metricKeyFor(signal))
      .sort((left, right) => rowTime(right) - rowTime(left))[0];
    if (!latest) {
      return unavailableMeasure(
        HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE,
        "counter",
        HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED,
        metricKeys,
        "current_unavailable",
        window,
      );
    }
    if (latest.value_state !== VALUE_STATE.OK) {
      return unavailableMeasure(
        HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE,
        "counter",
        latest.reason || VALUE_REASON.READ_FAILED,
        metricKeys,
        "current_unavailable",
        window,
      );
    }
    latestRows.push(latest);
  }

  const values = latestRows.map((row) => aggregateNumber(row, "current_unavailable"));
  if (values.some((value) => value !== 0 && value !== 1)) {
    return unavailableMeasure(
      HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE,
      "counter",
      VALUE_REASON.NOT_COMPUTED,
      metricKeys,
      "current_unavailable",
      window,
    );
  }
  return Object.freeze({
    key: HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE,
    label: MEASURE_LABEL[HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE],
    kind: "counter",
    envelope: okValue(values.reduce((sum, value) => sum + value, 0)),
    source: source(metricKeys, "current_unavailable", window, {
      observations: Object.freeze(latestRows.map((row) => Object.freeze({
        metricKey: row.metric_key,
        at: row.last_event_at || row.bucket_start,
      }))),
    }),
  });
}

/**
 * PHASE 7.2 §4 — THE TAIL, NOT THE MEAN, AND NEVER A SUM.
 *
 * The value is the WORST hourly 95th percentile inside the selected window,
 * and the source names the exact bucket it came from.
 *
 * ── Why a max over buckets is legal where a sum is not ──────────────────────
 *
 * 5d's rule: a value that cannot be summed across buckets must not be presented
 * as though it can, and the program has already been bitten by exactly this
 * shape once with `unique_actors`. A percentile is not summable and it is not
 * averageable either — the mean of two hours' p95s is a number no hour had.
 *
 * A MAX is neither: it is a SELECTION. "The worst stored hour in this window had
 * a p95 of X" names one real bucket and one real statistic computed from every
 * event inside it. That is reconstructible from a single stored row, which is
 * the property every claim in this surface has to have.
 *
 * `summable: false` travels on the source so a later terminal cannot combine it
 * by accident, and `reduction` names what was actually done.
 *
 * ── Why an unavailable bucket poisons it, exactly like the counters ─────────
 *
 * Not symmetry for its own sake. An unreadable hour might have been the slow
 * one, so a max computed around it is a FLOOR presented as a worst case — the
 * same failure the counters refuse, one aggregation apart.
 *
 * ── And why an hour with no samples is skipped rather than poisoning ────────
 *
 * That hour is perfectly readable; it simply contains no measured duration.
 * Every rollup written before this phase is that hour, and reporting them as
 * broken would make the surface unavailable for 400 days for a reason that is
 * not a fault. `no_latency_observed` is the name for "nothing to measure yet".
 */
function slowestHourMeasure({ key, signals, rows, window, readReason = null }) {
  const metricKeys = signals.map(metricKeyFor);
  const field = "duration_p95_ms";
  if (readReason) return unavailableMeasure(key, "duration", readReason, metricKeys, field, window);
  if (signals.length === 0) {
    return unavailableMeasure(key, "duration", HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED, metricKeys, field, window);
  }
  if (rows.length === 0) {
    return unavailableMeasure(key, "duration", HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED_IN_WINDOW, metricKeys, field, window);
  }
  const unavailable = rows.find((row) => row.value_state !== VALUE_STATE.OK);
  if (unavailable) {
    return unavailableMeasure(key, "duration", unavailable.reason || VALUE_REASON.READ_FAILED, metricKeys, field, window);
  }

  let worst = null;
  let observedSamples = 0;
  let malformed = false;
  for (const row of rows) {
    const samples = aggregateNumber(row, "duration_samples") ?? 0;
    if (samples <= 0) continue;
    observedSamples += samples;
    const p95 = aggregateNumber(row, field);
    // A bucket that counted samples and then lost its statistic is malformed,
    // not empty. `not_computed` rather than a quieter answer.
    if (p95 == null) { malformed = true; continue; }
    if (worst == null || p95 > worst.value) {
      worst = { value: p95, row };
    }
  }
  if (malformed) {
    return unavailableMeasure(key, "duration", VALUE_REASON.NOT_COMPUTED, metricKeys, field, window);
  }
  if (worst == null) {
    return unavailableMeasure(key, "duration", HEALTH_DIAGNOSTICS_REASON.NO_LATENCY_OBSERVED, metricKeys, field, window);
  }
  const bucketStart = asDate(worst.row.bucket_start).toISOString();
  return Object.freeze({
    key,
    label: MEASURE_LABEL[key],
    kind: "duration",
    unit: "ms",
    envelope: okValue(worst.value),
    source: source(metricKeys, field, window, {
      // The one bucket this number came from. "Which hour was that?" has to be
      // answerable from the payload, not by re-querying.
      atBucket: Object.freeze({ kind: "hour", start: bucketStart }),
      reduction: "max_of_hourly_p95",
      summable: false,
      percentileMethod: "nearest_rank",
      observedSamplesInWindow: observedSamples,
      rowCount: rows.length,
    }),
    // Siblings from the SAME bucket, so the tail has a middle to be read
    // against. Both are exact for that hour and neither is combinable.
    medianInThatHour: (() => {
      const p50 = aggregateNumber(worst.row, "duration_p50_ms");
      return p50 == null ? unavailableValue(VALUE_REASON.NOT_COMPUTED) : okValue(p50);
    })(),
    maxInThatHour: (() => {
      const max = aggregateNumber(worst.row, "duration_max_ms");
      return max == null ? unavailableValue(VALUE_REASON.NOT_COMPUTED) : okValue(max);
    })(),
    samplesInThatHour: okValue(aggregateNumber(worst.row, "duration_samples") ?? 0),
  });
}

/**
 * PHASE 7.2 §3.1 / §3.4 — the PROBE FRESHNESS qualifier that rides on ONE
 * measurement, exactly as 7.1's coverage qualifier does.
 *
 * §3.1: "If write health remains traffic-only, the surface must say so rather
 * than letting an owner infer that a green read probe means writes work."
 *
 * That sentence is the reason this is per-measurement rather than a banner. The
 * write measurements and the read measurements sit next to each other, and the
 * ONLY thing that distinguishes "checked four minutes ago" from "nobody has
 * checked this at all, ever, by design" is a token attached to each of them.
 */
function freshnessQualifier(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return Object.freeze({
      freshness: PROBE_FRESHNESS.NOT_PROBED,
      reason: PROBE_FRESHNESS_REASON.NOT_PROBED,
      observationAgeSeconds: null,
      maxObservationAgeSeconds: null,
      probed: false,
    });
  }
  // Worst-first, and in the same order the per-signal evaluator uses: a group
  // is only as fresh as its least fresh member.
  const order = [
    PROBE_FRESHNESS.READ_FAILED,
    PROBE_FRESHNESS.NEVER_RAN,
    PROBE_FRESHNESS.NOT_PROBED,
    PROBE_FRESHNESS.STALE,
    PROBE_FRESHNESS.FRESH,
  ];
  const worst = records.reduce((carried, record) => (
    order.indexOf(record.freshness) < order.indexOf(carried.freshness) ? record : carried
  ), records[0]);
  const ages = records
    .map((record) => (record.observationAge?.state === VALUE_STATE.OK ? record.observationAge.value : null))
    .filter((age) => age != null);
  return Object.freeze({
    freshness: worst.freshness,
    reason: worst.reason ?? null,
    // Present only when EVERY record in the group could be aged. A partial
    // maximum would be a floor wearing a total's clothes.
    observationAgeSeconds: ages.length === records.length && ages.length > 0 ? Math.max(...ages) : null,
    maxObservationAgeSeconds: worst.maxObservationAgeSeconds ?? null,
    probed: records.every((record) => record.probed === true),
  });
}

function historySeries({ signal, rows, window, readReason = null }) {
  const metricKey = metricKeyFor(signal);
  const field = HISTORY_FIELD[signal.kind] || "events";
  if (readReason || rows.length === 0) {
    const reason = readReason || HEALTH_DIAGNOSTICS_REASON.NEVER_REPORTED_IN_WINDOW;
    return Object.freeze({
      metricKey,
      label: signal.label,
      signalKind: signal.kind,
      issueLabel: HISTORY_LABEL[signal.kind] || "Recorded problems",
      latencyLabel: "how long the slowest 5% took",
      availability: unavailableValue(reason),
      source: source([metricKey], field, window),
      points: Object.freeze([]),
    });
  }

  const points = rows
    .slice()
    .sort((left, right) => asDate(left.bucket_start) - asDate(right.bucket_start))
    .map((row) => {
      const start = asDate(row.bucket_start);
      const pointWindow = Object.freeze({
        key: "utc_hour",
        from: start.toISOString(),
        to: new Date(start.getTime() + HOUR_MS).toISOString(),
      });
      const numericIssue = aggregateNumber(row, field);
      const issue = row.value_state !== VALUE_STATE.OK
        ? unavailableValue(row.reason || VALUE_REASON.READ_FAILED)
        : numericIssue != null
          ? okValue(numericIssue)
          : unavailableValue(VALUE_REASON.NOT_COMPUTED);
      // PHASE 7.2 §4 — the tail for THIS hour, beside the issue count for this
      // hour. A sibling rather than a second series, because both describe the
      // same stored row and splitting them would let a renderer align two
      // series that are already aligned. Exact for this bucket; combinable with
      // nothing.
      const samples = aggregateNumber(row, "duration_samples") ?? 0;
      const p95 = aggregateNumber(row, "duration_p95_ms");
      const latency = row.value_state !== VALUE_STATE.OK
        ? unavailableValue(row.reason || VALUE_REASON.READ_FAILED)
        : samples <= 0
          ? unavailableValue(HEALTH_DIAGNOSTICS_REASON.NO_LATENCY_OBSERVED)
          : p95 != null
            ? okValue(p95)
            : unavailableValue(VALUE_REASON.NOT_COMPUTED);
      return Object.freeze({
        bucket: Object.freeze({ kind: "hour", start: start.toISOString() }),
        envelope: issue,
        source: source([metricKey], field, pointWindow),
        latency,
        latencySource: source([metricKey], "duration_p95_ms", pointWindow, {
          reduction: "hourly_p95",
          summable: false,
          percentileMethod: "nearest_rank",
        }),
      });
    });
  return Object.freeze({
    metricKey,
    label: signal.label,
    signalKind: signal.kind,
    issueLabel: HISTORY_LABEL[signal.kind] || "Recorded problems",
    latencyLabel: "how long the slowest 5% took",
    availability: okValue(points.length),
    source: source([metricKey], field, window),
    points: Object.freeze(points),
  });
}

/**
 * Build the read model from stored whole-Verse hourly rows.
 *
 * PHASE 7 built the four facts. PHASE 7.1 adds the two things they could not
 * carry on their own: platform COVERAGE, which is what finally separates a
 * quiet Verse from an unobserved one, and CLAIMS, which are the three anomaly
 * rules §6 authorized.
 *
 * IT STILL PERFORMS NO SCORING. §5.2 is a decision, not an omission, and
 * `statusVector.score === null` states it inside the payload so a later
 * renderer cannot mistake its absence for something it should fill in.
 *
 * Every numeric envelope carries the exact metric key, aggregate field,
 * coordinate, grain and window needed to reconstruct it from
 * `verse_operational_rollups` — and now the coverage of that window too.
 *
 * @param {object} input.coverage        `{ selected, retained, currentHour, coveredDays }`, each
 *                                       from `evaluateHeartbeatCoverage`. Absent means the
 *                                       heartbeat could not be consulted, which is `unattested`
 *                                       and NEVER a covered zero.
 * @param {object} input.probes          `{ readOk, signals, byMetricKey }` from
 *                                       `readProbeFreshness`. Absent means the probe plane could
 *                                       not be consulted, which reads `never_ran` per signal and
 *                                       NEVER as a substrate that answered.
 */
export function buildOperationalHealthDiagnostics({
  rollups = [],
  vocabulary,
  window = "7d",
  now = new Date(),
  readReason = null,
  coverage = null,
  probes = null,
} = {}) {
  const at = asDate(now);
  const signals = Array.isArray(vocabulary?.healthSignals) ? vocabulary.healthSignals : [];
  const healthRows = (Array.isArray(rollups) ? rollups : []).filter(wholeVerseHealthHour);
  const selected = selectedWindow(window, at, healthRows);
  const fromMs = selected.from ? asDate(selected.from).getTime() : null;
  const selectedRows = healthRows.filter((row) => (
    fromMs == null || asDate(row.bucket_start, new Date(0)).getTime() >= fromMs
  ));
  const writeSignals = signals.filter((signal) => signal.kind === "write");
  const readSignals = signals.filter((signal) => signal.kind === "read");
  const dependencySignals = signals.filter((signal) => signal.kind === "dependency");
  const writeRows = rowsForSignals(healthRows, writeSignals);
  const selectedWriteRows = rowsForSignals(selectedRows, writeSignals);
  const selectedReadRows = rowsForSignals(selectedRows, readSignals);
  const dependencyRows = rowsForSignals(healthRows, dependencySignals);
  const retained = retainedWindow(healthRows, at);

  const current = Object.freeze([
    lastSuccessfulWriteMeasure({
      signals: writeSignals,
      rows: writeRows,
      window: retained,
      readReason,
    }),
    countMeasure({
      key: HEALTH_MEASURE.FAILED_WRITES,
      signals: writeSignals,
      rows: selectedWriteRows,
      field: "failed",
      window: selected,
      readReason,
    }),
    countMeasure({
      key: HEALTH_MEASURE.DEGRADED_READS,
      signals: readSignals,
      rows: selectedReadRows,
      field: "degraded",
      window: selected,
      readReason,
    }),
    dependenciesUnavailableMeasure({
      signals: dependencySignals,
      rows: dependencyRows,
      window: retained,
      readReason,
    }),
    // PHASE 7.2 §4. Over the READ signals, and deliberately not over reads and
    // writes together: a write's duration and a read's duration answer
    // different questions, and one number covering both would be attributable
    // to neither. Writes are not invisible — every signal's per-hour p95 rides
    // on its own history series below.
    slowestHourMeasure({
      key: HEALTH_MEASURE.SLOWEST_READ_HOUR,
      signals: readSignals,
      rows: selectedReadRows,
      window: selected,
      readReason,
    }),
  ]);

  const history = Object.freeze(signals.map((signal) => historySeries({
    signal,
    rows: rowsForSignals(selectedRows, [signal]),
    window: selected,
    readReason,
  })));
  const observedRows = healthRows.filter((row) => Number(row.sample_count || 0) > 0);
  const historyStartsAt = observedRows.length
    ? observedRows.reduce((earliest, row) => {
      const candidate = row.first_event_at || row.bucket_start;
      return earliest == null || asDate(candidate) < asDate(earliest) ? candidate : earliest;
    }, null)
    : null;

  // ── Coverage, per window ──────────────────────────────────────────────────
  // Two windows are in play and they are not interchangeable: the two retained
  // measures span up to 400 days, the two counters span the selected window.
  // Qualifying a 24-hour count with 400 days of coverage would be a coverage
  // claim about the wrong interval.
  const selectedCoverage = coverage?.selected ?? null;
  const retainedCoverage = coverage?.retained ?? null;

  // ── Probe freshness, per SIGNAL GROUP ────────────────────────────────────
  // A measurement is qualified by the freshness of the signals it is computed
  // from — write measures by the write signals (which are not probed at all),
  // read measures by the read signals, the dependency measure by the
  // dependency signals. Attaching one blended freshness to all five would put
  // a read probe's greenness on a write measurement, which is precisely the
  // inference §3.1 says the surface must prevent.
  const probeSignals = Array.isArray(probes?.signals) ? probes.signals : [];
  const probeRecordsForKind = (kind) => probeSignals.filter((record) => record.signalKind === kind);
  const kindOfMeasure = Object.freeze({
    [HEALTH_MEASURE.LAST_SUCCESSFUL_WRITE]: "write",
    [HEALTH_MEASURE.FAILED_WRITES]: "write",
    [HEALTH_MEASURE.DEGRADED_READS]: "read",
    [HEALTH_MEASURE.SLOWEST_READ_HOUR]: "read",
    [HEALTH_MEASURE.DEPENDENCIES_UNAVAILABLE]: "dependency",
  });

  const withQualifiers = (measure) => Object.freeze({
    ...measure,
    coverage: coverageQualifier(
      measure.source?.window?.key === "retained_history" ? retainedCoverage : selectedCoverage,
    ),
    freshness: freshnessQualifier(probeRecordsForKind(kindOfMeasure[measure.key])),
  });
  const currentWithCoverage = Object.freeze(current.map(withQualifiers));

  // ── The claims ────────────────────────────────────────────────────────────
  const claimResult = evaluateOperationalHealthClaims({
    rows: healthRows,
    vocabulary,
    now: at,
    coverage: selectedCoverage,
    currentHourCoverage: coverage?.currentHour ?? null,
    coveredDays: coverage?.coveredDays ?? new Set(),
    readReason,
    // PHASE 7.2 §3.4. This is what turns "last observed unavailable" into a
    // bounded statement: a rule may now be SUPERSEDED by a fresher scheduled
    // check, and a fresh failing check may speak in its own right.
    probes,
  });

  const coverageRecord = Object.freeze({
    label: "Monitoring coverage",
    scope: "platform",
    // The §4.2 decision, carried in the payload rather than assumed by a
    // reader. `claimText` is the ONLY sentence a surface may render for it.
    claim: selectedCoverage?.claim ?? HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE,
    claimText: HEARTBEAT_CLAIM_TEXT[selectedCoverage?.claim ?? HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE],
    attestation: selectedCoverage?.attestation ?? COVERAGE_ATTESTATION.UNATTESTED,
    attestationText: COVERAGE_ATTESTATION_TEXT[selectedCoverage?.attestation ?? COVERAGE_ATTESTATION.UNATTESTED],
    cadenceSeconds: selectedCoverage?.cadenceSeconds ?? HEARTBEAT_CADENCE_SECONDS,
    // `ok` carries COVERED SLOTS, not a percentage. A percentage is the shape a
    // score wears, and §5.2 forbids one; the reader can divide by `expected`
    // itself and will have both numbers when it does.
    envelope: selectedCoverage?.envelope ?? unavailableValue(COVERAGE_REASON.NEVER_REPORTED),
    expected: selectedCoverage?.expected ?? unavailableValue(COVERAGE_REASON.NEVER_REPORTED),
    missed: selectedCoverage?.missed ?? unavailableValue(COVERAGE_REASON.NEVER_REPORTED),
    longestGapSeconds: selectedCoverage?.longestGapSeconds ?? unavailableValue(COVERAGE_REASON.NEVER_REPORTED),
    // Observable beside the claim, never promoted into it.
    writersObserved: selectedCoverage?.writersObserved ?? unavailableValue(COVERAGE_REASON.NEVER_REPORTED),
    window: selectedCoverage?.window ?? selected,
    // VERSE-B6S2 (DIAG-02): when an instance last checked in. Without it a
    // reader could only infer staleness from the missed-slot count. The newest
    // tick the coverage read saw, not only the selected window's (iMac
    // SR-C00-03: a 25-hour outage emptied the 24-hour window and read "never").
    lastCheckInAt: coverage?.latestTickAt ?? selectedCoverage?.lastTickAt ?? null,
    checkedAt: at.toISOString(),
    source: Object.freeze({ kind: "platform_heartbeat", scope: "platform", table: "platform_heartbeats" }),
  });

  // ── The probe record ──────────────────────────────────────────────────────
  // A sibling of `coverage`, and shaped like it on purpose: a claim token, the
  // one sentence a surface may render for it, a cadence, and per-signal detail
  // whose numbers are all three-state.
  //
  // `writeProbe` is a first-class member rather than an absence, because §3.1's
  // asymmetry has to be VISIBLE. An owner reading four green read checks must
  // be able to see, on the same surface, that nothing checked whether a write
  // would succeed — and why nothing did.
  const probeRecord = Object.freeze({
    label: "Automatic check-ins",
    scope: "platform",
    claim: PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE,
    claimText: PROBE_CLAIM_TEXT[PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE],
    cadenceSeconds: probes?.cadenceSeconds ?? PROBE_CADENCE_SECONDS,
    readOk: probes?.readOk === true,
    signals: Object.freeze(probeSignals),
    freshnessText: Object.freeze({ ...PROBE_FRESHNESS_TEXT }),
    writeProbe: Object.freeze({
      built: false,
      reason: PROBE_FRESHNESS_REASON.NOT_PROBED,
      text: PROBE_FRESHNESS_TEXT[PROBE_FRESHNESS.NOT_PROBED],
    }),
    checkedAt: at.toISOString(),
    source: Object.freeze({ kind: "platform_probe", scope: "platform", table: "platform_probe_observations" }),
  });

  return Object.freeze({
    version: HEALTH_DIAGNOSTICS_VERSION,
    window: selected,
    historyStartsAt,
    // VERSE-B6S2 C6-S2-HEALTH (O14, DIAG-02): the phone's Health page reads this
    // first; everything below stays the technical detail behind it.
    summary: summarizeHealth({
      lastCheckInAt: coverageRecord.lastCheckInAt,
      coverageAttestation: coverageRecord.attestation,
      coverageReadOk: typeof coverage?.readOk === "boolean" ? coverage.readOk : null,
      historyRetained: coverage?.readOk === true ? coverage.earliestRetainedAt != null : null,
      readHorizonAt: coverage?.horizonAt ?? null,
      probeSignals,
      claimStatus: claimResult.status,
      current: currentWithCoverage,
      healthSignals: vocabulary?.healthSignals ?? [],
      now: at,
    }),
    current: currentWithCoverage,
    history,
    coverage: coverageRecord,
    probes: probeRecord,
    claims: claimResult.claims,
    claimStatus: Object.freeze({
      status: claimResult.status,
      text: claimResult.statusText,
      withheld: claimResult.withheld ?? Object.freeze([]),
    }),
    // ── §5.2, stated in the payload ──────────────────────────────────────────
    // THE STATUS VECTOR IS THE DELIVERABLE. Five elements, each three-state,
    // each traceable, and no sixth element that is a grade in disguise.
    //
    // `score: null` with a reason is not decoration. A later phase reading this
    // object has to be able to tell "no score was computed" from "a score was
    // computed and came out null", and a renderer looking for something to fill
    // a headline slot with has to find a refusal rather than a hole.
    statusVector: Object.freeze({
      elements: Object.freeze([
        ...currentWithCoverage.map((measure) => measure.key),
        "coverage",
        // PHASE 7.2. A seventh element, and still not a score: `probes` is a
        // three-state freshness fact per signal, not a number that can be
        // averaged with the six beside it.
        "probes",
      ]),
      score: null,
      scoreReason: "not_built_by_decision",
      scoreNote: "No scalar health score, grade, colour or composite is produced. Severity, traffic volume and a stale dependency state do not collapse into one number without losing what makes each actionable.",
    }),
  });
}


// ─── VERSE-B6S2 C6-S2-HEALTH: the summary a Health page shows first ─────────
//
// Owner decision O14: Health first, a verdict and its few signals, the rest
// behind "Technical details". The rule the verdict must never break (DIAG-02):
// a Verse whose monitoring stopped checking in can't read as fine, however
// quiet its own rows look; "287 of 287 check-ins missed" is "we can't tell",
// never "healthy". The verdict is a category, not a score: §5.2's "no scalar
// health score" still holds.
export const HEALTH_SUMMARY_STALE_AFTER_SECONDS = HEARTBEAT_CADENCE_SECONDS * 3;

export const HEALTH_SUMMARY_TEXT = Object.freeze({
  monitoring: Object.freeze({
    current: "Rora is checking this Verse.",
    stale: "Rora's checks stopped reporting. What you see here may be out of date.",
    never: "Rora hasn't checked this Verse yet.",
    unknown: "We can't tell whether Rora's checks are running.",
  }),
  verdict: Object.freeze({
    fine: "Everything looks normal.",
    attention: "Something here needs a look.",
    unknown: "We can't vouch for this Verse right now.",
  }),
});

/**
 * Pure. Exported for tests and for the contract fixture.
 *
 * Monitoring (iMac SR-C00-03 keeps these apart):
 *   current  a check-in within three cadences
 *   stale    an older check-in (`lastCheckInAt`), or history older than the
 *            coverage read (`lastCheckInAt` null, `lastCheckInBefore` = horizon)
 *   never    the read succeeded and no check-in was ever retained
 *   unknown  the coverage read failed or couldn't be attested
 * `reason`: `checking_in` | `no_recent_check_in` | `no_history` | `read_failed` | `unattested`.
 */
export function summarizeHealth({ lastCheckInAt = null, coverageAttestation = null, coverageReadOk = null, historyRetained = null, readHorizonAt = null, probeSignals = [], claimStatus = null, current = [], healthSignals = [], now = new Date() } = {}) {
  // The recipe's own words for what a measure is about ("Publishing work",
  // "Sending messages"), from its declared health signals.
  const signalLabel = new Map((Array.isArray(healthSignals) ? healthSignals : []).map((signal) => [`health.${signal.key}`, signal.label]));
  const at = now instanceof Date ? now : new Date(now);
  const lastMs = lastCheckInAt ? Date.parse(lastCheckInAt) : NaN;
  let monitoringState;
  let monitoringReason;
  if (coverageReadOk === false) {
    monitoringState = "unknown"; monitoringReason = "read_failed";
  } else if (Number.isFinite(lastMs)) {
    monitoringState = (at.getTime() - lastMs) / 1000 <= HEALTH_SUMMARY_STALE_AFTER_SECONDS ? "current" : "stale";
    monitoringReason = monitoringState === "current" ? "checking_in" : "no_recent_check_in";
  } else if (historyRetained === true) {
    // Check-ins exist, all older than the read could see.
    monitoringState = "stale"; monitoringReason = "no_recent_check_in";
  } else if (historyRetained === false) {
    monitoringState = "never"; monitoringReason = "no_history";
  } else if (coverageAttestation === COVERAGE_ATTESTATION.UNATTESTED) {
    monitoringState = "unknown"; monitoringReason = "unattested";
  } else {
    monitoringState = "never"; monitoringReason = "no_history";
  }

  const probed = (Array.isArray(probeSignals) ? probeSignals : []).filter((record) => record?.freshness && record.freshness !== PROBE_FRESHNESS.NOT_PROBED);
  const newestProbeMs = probed.map((record) => Date.parse(record.observedAt)).filter(Number.isFinite).reduce((max, ms) => Math.max(max, ms), -Infinity);
  let checksState;
  if (probed.some((record) => record.freshness === PROBE_FRESHNESS.READ_FAILED)) checksState = "unknown";
  else if (probed.length === 0 || probed.every((record) => record.freshness === PROBE_FRESHNESS.NEVER_RAN)) checksState = "never";
  else if (probed.every((record) => record.freshness === PROBE_FRESHNESS.FRESH)) checksState = "fresh";
  else checksState = "stale";

  let verdict;
  if (monitoringState !== "current" || claimStatus === CLAIM_STATUS.READ_FAILED || claimStatus === CLAIM_STATUS.COVERAGE_UNATTESTED) verdict = "unknown";
  else if (claimStatus === CLAIM_STATUS.CLAIMS) verdict = "attention";
  else if (claimStatus === CLAIM_STATUS.NO_OBSERVATIONS) verdict = "unknown";
  else verdict = "fine";

  return Object.freeze({
    contract: "C6-S2-HEALTH",
    verdict: Object.freeze({ state: verdict, text: HEALTH_SUMMARY_TEXT.verdict[verdict] }),
    monitoring: Object.freeze({
      state: monitoringState,
      reason: monitoringReason,
      lastCheckInAt: Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : null,
      // Only when the last check-in is older than anything the read could see.
      lastCheckInBefore: monitoringState === "stale" && !Number.isFinite(lastMs) ? readHorizonAt : null,
      staleForSeconds: monitoringState === "stale" && Number.isFinite(lastMs) ? Math.round((at.getTime() - lastMs) / 1000) : null,
      text: HEALTH_SUMMARY_TEXT.monitoring[monitoringState],
    }),
    checks: Object.freeze({
      state: checksState,
      newestAt: Number.isFinite(newestProbeMs) ? new Date(newestProbeMs).toISOString() : null,
    }),
    // The few measures a person reads, in the recipe's own words (the labels
    // come from the measure table above), each with its own three-state value.
    signals: Object.freeze((Array.isArray(current) ? current : []).map((measure) => Object.freeze({
      key: measure.key,
      label: measure.label ?? null,
      about: Object.freeze((measure.source?.metricKeys || []).map((metricKey) => signalLabel.get(metricKey)).filter(Boolean)),
      state: measure.envelope?.state ?? null,
      freshness: measure.freshness?.freshness ?? null,
    }))),
    claimStatus: claimStatus ?? null,
    checkedAt: at.toISOString(),
  });
}
