// COMMAND PANEL V2 — Phase 5d. Served rollups → the service's own series.
//
// THIS MODULE IS PURE. No database, no clock of its own. It turns one served
// batch of `rollups` items into the result rows the service persists, and every
// rule in it is a rule about what a rollup row MEANS (5c §H7):
//
//   * THE COORDINATE IS TWO FIELDS, and only the whole-Verse row
//     (`('verse','all')`) is folded. A batch also carries slices —
//     `health.message-writes` by channel, including the reserved `none` — and a
//     fold that summed every row with the metric key would count the whole AND
//     its parts. Slices are ignored here; this phase makes no claim about them.
//   * `unique_actors` IS NEVER READ. It is a count that does not add across
//     hours or slices, and a service that never holds it cannot sum it.
//   * A GAUGE AND A COUNTER ARE DIFFERENT POPULATIONS. Only hourly COUNTERS are
//     folded: `activity.requests` (events) and the declared write-kind health
//     signals (succeeded). Gauge rows are not turned into series at all.
//   * TWO RECIPE GENERATIONS IN ONE HOUR ADD — events are different events —
//     but the DAY is marked `mixed`, and no window that contains a mixed day is
//     ever a baseline.
//   * AN UNAVAILABLE HOUR STAYS UNAVAILABLE. A `source_truncated` rollup
//     becomes an `unavailable` series row with the same reason, never a zero.
//
// The write-kind signals are recognised BY SHAPE from the platform vocabulary
// (every recipe declares exactly one), never by the Verse's recipe, which the
// service is not handed and does not want.

import { VALUE_STATE } from "../../roraArch/contracts/valueState.js";
import { RESULT_BUCKET_KIND } from "../serviceOutlet/serviceOutletContract.js";
import { listRecipeTelemetryVocabularies } from "../operationalTelemetry/operationalTelemetryVocabulary.js";
import {
  GENERATION_TOKEN_PREFIX,
  MIXED_GENERATION_TOKEN,
  SERIES_RESULT,
} from "./interpretationServiceDeclaration.js";

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const ACTIVITY_METRIC_KEY = "activity.requests";
export const WHOLE_VERSE_COORDINATE_KIND = "verse";

/** `health.<key>` for every WRITE-kind signal any recipe declares — the platform's vocabulary, not a recipe's. */
export const WRITE_SIGNAL_METRIC_KEYS = Object.freeze([...new Set(
  listRecipeTelemetryVocabularies()
    .flatMap((vocabulary) => vocabulary.healthSignals
      .filter((signal) => signal.kind === "write")
      .map((signal) => `health.${signal.key}`)),
)].sort());

export function utcDayStart(value) {
  const time = typeof value === "number" ? value : Date.parse(value);
  return new Date(Math.floor(time / DAY_MS) * DAY_MS).toISOString();
}

export function utcHourStart(value) {
  const time = typeof value === "number" ? value : Date.parse(value);
  return new Date(Math.floor(time / HOUR_MS) * HOUR_MS).toISOString();
}

export function addMs(iso, ms) {
  return new Date(Date.parse(iso) + ms).toISOString();
}

/** The day's generation token: one generation, or `mixed`. */
export function generationToken(scopeRefs) {
  const refs = [...new Set([...scopeRefs].filter(Boolean))];
  if (refs.length === 0) return null;
  if (refs.length > 1) return MIXED_GENERATION_TOKEN;
  return `${GENERATION_TOKEN_PREFIX}${refs[0]}`;
}

/** Combine a day's stored generation token with what this batch observed. */
export function mergeGenerationTokens(existing, observed) {
  if (!existing) return observed || null;
  if (!observed) return existing;
  if (existing === observed) return existing;
  return MIXED_GENERATION_TOKEN;
}

function seriesTargetFor(metricKey) {
  if (metricKey === ACTIVITY_METRIC_KEY) return { resultKey: SERIES_RESULT.ACTIVITY_EVENTS, field: "events" };
  if (WRITE_SIGNAL_METRIC_KEYS.includes(metricKey)) return { resultKey: SERIES_RESULT.WRITES_SUCCEEDED, field: "succeeded" };
  return null;
}

/**
 * Fold one served batch.
 *
 * Returns the `publishResults` inputs for the hourly series rows, plus what the
 * batch says about each UTC day it touched: which days were served at all
 * (coverage) and which recipe generation(s) each carried. The caller merges the
 * generation tokens with any it already stored for those days, because a day's
 * twenty-four hour buckets may arrive across several batches.
 */
export function foldRollupItems(items, { runAt }) {
  const computedAt = new Date(runAt).toISOString();
  const hourly = new Map();
  const generationsByDay = new Map();

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.coordinateKind !== WHOLE_VERSE_COORDINATE_KIND) continue;
    const day = utcDayStart(item.bucketStart);
    if (!generationsByDay.has(day)) generationsByDay.set(day, new Set());
    if (item.scopeRef) generationsByDay.get(day).add(String(item.scopeRef));

    if (item.bucketKind !== RESULT_BUCKET_KIND.HOUR) continue;
    const target = seriesTargetFor(item.metricKey);
    if (!target) continue;

    const bucketStart = utcHourStart(item.bucketStart);
    const id = `${target.resultKey}|${bucketStart}`;
    const entry = hourly.get(id) || {
      resultKey: target.resultKey, bucketStart, value: 0, unavailable: false, reason: null,
    };
    if (item.valueState !== VALUE_STATE.OK) {
      entry.unavailable = true;
      entry.reason = entry.reason || item.reason || "not_computed";
    } else {
      const n = Number(item.aggregate?.[target.field]);
      entry.value += Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
    }
    hourly.set(id, entry);
  }

  const rows = [];
  for (const entry of hourly.values()) {
    const coversFrom = entry.bucketStart;
    const coversTo = addMs(entry.bucketStart, HOUR_MS);
    if (entry.unavailable) {
      rows.push({
        resultKey: entry.resultKey, bucketKind: RESULT_BUCKET_KIND.HOUR, bucketStart: entry.bucketStart,
        valueState: VALUE_STATE.UNAVAILABLE, reason: entry.reason, computedAt, coversFrom, coversTo,
      });
    } else {
      rows.push({
        resultKey: entry.resultKey, bucketKind: RESULT_BUCKET_KIND.HOUR, bucketStart: entry.bucketStart,
        valueState: VALUE_STATE.OK, value: entry.value, computedAt, coversFrom, coversTo,
      });
    }
  }

  // COVERAGE. A day is attested when the service ran on it (the process — and
  // the observer in the same process — was up) OR when any served bucket fell
  // on it. The second clause is what lets pre-attach history count at all.
  const runDay = utcDayStart(runAt);
  const coverageDays = new Set([...generationsByDay.keys(), runDay]);
  for (const day of [...coverageDays].sort()) {
    rows.push({
      resultKey: SERIES_RESULT.COVERAGE, bucketKind: RESULT_BUCKET_KIND.DAY, bucketStart: day,
      valueState: VALUE_STATE.OK, value: 1, computedAt, coversFrom: day, coversTo: addMs(day, DAY_MS),
    });
  }

  const generationByDay = new Map();
  for (const [day, refs] of generationsByDay) {
    const token = generationToken(refs);
    if (token) generationByDay.set(day, token);
  }

  return Object.freeze({
    rows,
    coverageDays: Object.freeze([...coverageDays].sort()),
    generationByDay,
    hourlyRows: hourly.size,
  });
}

/** The `publishResults` input for one day's generation token. */
export function generationRow({ day, token, computedAt }) {
  return {
    resultKey: SERIES_RESULT.GENERATION, bucketKind: RESULT_BUCKET_KIND.DAY, bucketStart: day,
    valueState: VALUE_STATE.OK, value: token, computedAt, coversFrom: day, coversTo: addMs(day, DAY_MS),
  };
}
