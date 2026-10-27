import { logger as defaultLogger } from "../../shared/logger.js";
import {
  VALUE_REASON,
  VALUE_STATE,
  notApplicableValue,
  okValue,
  unavailableValue,
} from "../../roraArch/contracts/valueState.js";
import { operationalTelemetryModel } from "./operationalTelemetryModel.js";
import {
  PLATFORM_METRIC_DEFINITIONS,
  PLATFORM_METRIC_RECIPE_LABELS,
  readCanonicalMetricSnapshots,
} from "./operationalMetricSources.js";
import { buildOperationalHealthDiagnostics, retainedHealthWindow } from "./operationalHealthDiagnostics.js";
import { readHealthCoverage } from "../platformHeartbeat/platformHeartbeatReader.js";
import { readProbeFreshness } from "../platformProbe/platformProbeReader.js";
import {
  COMMAND_RESULT_OUTCOMES,
  CONTENT_KIND_KEYS,
  COORDINATE,
  OPERATIONAL_EVENT_FAMILY,
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
  VERSE_COORDINATE,
  dimensionForMetric,
  getRecipeTelemetryVocabulary,
  isDeclaredCoordinate,
  isDeclaredCountableEntity,
  isDeclaredHealthSignal,
  isKnownOperationalEventName,
  isKnownOperationalOutcome,
  isVerseCoordinate,
  normalizeCoordinate,
  outcomeClassFor,
} from "./operationalTelemetryVocabulary.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const HOURLY_RETENTION_MS = 400 * DAY_MS;
const DAILY_RETENTION_MS = 1095 * DAY_MS;

// PHASE 5c — A SLICE IS RETAINED FOR THE SHORTER OF ITS GRAIN AND 400 DAYS.
//
// The measured reason (5c §B1): a sliced COUNTER partitions the rows the
// unsliced counter already produces — measured at 14 rows where the unsliced one
// costs 15 — but a sliced GAUGE multiplies, because it is snapshotted for every
// coordinate value whether or not anything happened in it, and 92% of live
// channels have never carried a message. Daily gauge slices are therefore the
// largest term in the whole design, and capping them at 400 days removes 63% of
// it while keeping thirteen months of daily growth series and the full
// year-over-year hourly view.
//
// At `hour` grain this changes nothing — 400 is already the hourly retention —
// so the rule reads as one sentence and only bites where it was measured to.
const SLICE_RETENTION_MS = 400 * DAY_MS;

// The number of distinct coordinate values one metric may carry in one write.
// Measured worst case is 11 channels; this is two orders of magnitude above it
// and exists so an unbounded dimension can never be introduced by accident. A
// metric that exceeds it is `unavailable` with a reason, never a partial set of
// slices, which would be the smaller-and-wrong answer Phase 3 refuses everywhere
// else.
export const MAX_COORDINATE_VALUES_PER_METRIC = 500;
export const CURRENT_BUCKET_START = new Date(0).toISOString();

const WINDOW_MS = Object.freeze({
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS,
  all: null,
});

const COMMAND_OUTCOME_SET = new Set(COMMAND_RESULT_OUTCOMES);
const COUNT_FIELDS = new Set([
  "events", "unique_actors", "succeeded", "failed", "degraded", "available", "unavailable",
  "completed", "partially_applied", "cancelled", "accepted", "observed", "current_unavailable",
  // PHASE 7.2 §4 — `duration_samples` is a COUNT and belongs here; the four
  // statistics below it are NOT.
  //
  // The distinction is load-bearing rather than tidy. A field in this set
  // reads back as `ok/0` when it is absent, which is exactly right for "no
  // request in this hour carried a duration" and exactly WRONG for a
  // percentile: a p95 of zero would say every request was instantaneous.
  // `valueForStoredRow` gives a missing non-count field
  // `unavailable/not_computed`, which is the honest answer, and it is also
  // what every rollup written before this phase will report.
  "duration_samples",
]);

/** The latency statistics. Deliberately NOT count fields — see COUNT_FIELDS. */
const DURATION_FIELDS = Object.freeze([
  "duration_total_ms", "duration_p50_ms", "duration_p95_ms", "duration_max_ms",
]);
const TIMESTAMP_FIELDS = new Set(["last_successful_at", "last_failure_at"]);

function nowDate(clock) {
  const value = typeof clock === "function" ? clock() : new Date();
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : new Date();
}

function numericId(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function token(value, max = 160) {
  const clean = String(value || "").trim();
  return clean ? clean.slice(0, max) : null;
}

function clampInteger(value, max = Number.MAX_SAFE_INTEGER) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(Math.max(0, Math.round(number)), max);
}

function safeMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const allow = new Set([
    "reason", "method", "status", "metric_key", "metric_family", "metric_kind", "label", "state",
    // PHASE 5b — the content coordinate. These are a REFERENCE, never a
    // snapshot: an id, a kind, a change verb and two bounded facets. Phase 3
    // states this column never stores command messages or user content, and
    // that discipline is preserved exactly — no title, no body, no filename,
    // no URL rides here. `content_id` is a durable primary key, not content.
    "content_kind", "content_id", "content_change", "has_media", "visibility",
    // PHASE 5c — the coordinate an event was observed at.
    //
    // IT LIVES HERE RATHER THAN IN COLUMNS, AND THAT IS THE POINT. The only
    // consumer of an event-side coordinate is the hourly fold, which already
    // reads the whole affected bucket and groups in memory — so the coordinate
    // never needs to be a filter, an index or a column. Putting it here means
    // the 5c migration touches ONE table, and 5a §I13's standing warning about
    // re-reading `serviceOutletModel.listOutletEvents` and
    // `serviceOutletProducers` whenever this table's shape changes is
    // discharged rather than managed.
    //
    // A channel id is a durable primary key, not user content — the same
    // judgement 5b made for `content_id`, and Phase 3's rule that this column
    // never stores user-authored text is preserved exactly.
    "coordinate_kind", "coordinate_key",
  ]);
  const output = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!allow.has(key)) continue;
    if (typeof value === "string") output[key] = value.slice(0, 240);
    else if (typeof value === "number" && Number.isFinite(value)) output[key] = value;
    else if (typeof value === "boolean") output[key] = value;
  }
  return output;
}

function bucketBounds(at, kind) {
  const time = new Date(at).getTime();
  const width = kind === "day" ? DAY_MS : HOUR_MS;
  const startMs = Math.floor(time / width) * width;
  return {
    start: new Date(startMs),
    end: new Date(startMs + width),
    retainUntil: new Date(startMs + (kind === "day" ? DAILY_RETENTION_MS : HOURLY_RETENTION_MS)),
  };
}

// ─── PHASE 5c — coordinate helpers ──────────────────────────────────────────

/** How long a row of this grain lives. A SLICE never outlives 400 days. */
function retainUntilFor(bucketKind, startMs, sliced) {
  if (bucketKind === "current") return null;
  const grain = bucketKind === "day" ? DAILY_RETENTION_MS : HOURLY_RETENTION_MS;
  return new Date(startMs + (sliced ? Math.min(grain, SLICE_RETENTION_MS) : grain)).toISOString();
}

function coordinateColumns(coordinate) {
  const normalized = normalizeCoordinate(coordinate);
  return {
    coordinate_kind: normalized.coordinateKind,
    coordinate_key: normalized.coordinateKey,
  };
}

function coordinateOfEvent(event) {
  return normalizeCoordinate({
    coordinateKind: event?.metadata?.coordinate_kind,
    coordinateKey: event?.metadata?.coordinate_key,
  });
}

/**
 * Partition an hour's events by the dimension the metric declares.
 *
 * EVERY EVENT IS PLACED, and that is what makes the slices sum. An event
 * carrying no coordinate, or one from a different dimension, lands in `none` —
 * the explicit "in this Verse, not in any channel" bucket. Measured: 60% of live
 * chat messages carry a room and no channel, so without `none` the slices would
 * account for a minority of the total and the arithmetic would visibly fail.
 */
function groupEventsForDimension(events, dimension) {
  const groups = new Map();
  for (const event of events) {
    const coordinate = coordinateOfEvent(event);
    const key = coordinate.coordinateKind === dimension.key
      ? coordinate.coordinateKey
      : COORDINATE.NONE_KEY;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(event);
  }
  return groups;
}

function actorKey(event) {
  if (event?.actor_subaccount_id != null) return `s:${event.actor_subaccount_id}`;
  if (event?.actor_user_id != null) return `u:${event.actor_user_id}`;
  return null;
}

export function foldOperationalEvents(events = []) {
  const sorted = [...events].sort((left, right) => (
    new Date(left?.created_at || 0).getTime() - new Date(right?.created_at || 0).getTime()
  ));
  const aggregate = { events: sorted.length };
  const actors = new Set();
  let lastSuccessfulAt = null;
  let lastFailureAt = null;

  for (const event of sorted) {
    const outcome = token(event?.outcome, 64);
    if (outcome) aggregate[outcome] = Number(aggregate[outcome] || 0) + 1;
    const actor = actorKey(event);
    if (actor) actors.add(actor);
    const at = new Date(event?.created_at || 0).getTime();
    if (Number.isFinite(at)) {
      if (event?.outcome_class === "success") lastSuccessfulAt = Math.max(lastSuccessfulAt || 0, at);
      if (["failure", "degraded", "unavailable"].includes(event?.outcome_class)) {
        lastFailureAt = Math.max(lastFailureAt || 0, at);
      }
    }
  }

  aggregate.unique_actors = actors.size;

  // ─── PHASE 7.2 §4 — LATENCY, FOLDED ───────────────────────────────────────
  //
  // Phase 7 §F1 recorded the gap and Phase 3 created it: "request duration
  // exists on raw events but is not folded into the health aggregate and raw
  // retention is only 90 days." A Verse that works but crawls has been
  // indistinguishable from one that is fine, and after 90 days the evidence
  // that it crawled is gone.
  //
  // WHICH STATISTIC SURVIVES AN HOURLY FOLD HONESTLY, which is the real
  // question:
  //
  //   a MEAN hides the tail, and the tail is what a user experiences. One
  //   request in twenty taking eight seconds is the complaint; the mean moves
  //   by 400ms and nobody sees it.
  //
  //   a PERCENTILE computed here is EXACT, because this fold holds every event
  //   in the bucket in memory — it is not sampled, estimated or merged from
  //   sketches. What it is not is SUMMABLE: 5d was already bitten by exactly
  //   this shape with `unique_actors`, and averaging two hours' p95s is the
  //   same error wearing a different name. So the percentile is stored PER
  //   HOUR and the surface reduces across hours only by MAX — a selection of
  //   one real bucket, never an arithmetic blend of several.
  //
  //   `duration_total_ms` is kept precisely because it IS summable. It is the
  //   only latency quantity a later phase can legitimately combine across
  //   buckets, and having it here means nobody has to reach for the p95 to do
  //   something the p95 cannot do.
  //
  // NEAREST-RANK, no interpolation: an interpolated percentile is a number no
  // request ever experienced, and every value this program reports has to be
  // traceable to something that actually happened.
  //
  // AND THE HONEST LIMIT OF A PERCENTILE, recorded where it is computed rather
  // than discovered later: a p95 needs volume to reach the tail. At twenty
  // samples the 95th percentile IS the nineteenth value, so one eight-second
  // request in twenty does not move it at all. That is arithmetic, not a
  // defect — and it is why `duration_max_ms` is folded beside it and why the
  // measurement carries the same hour's maximum. A single outlier is a MAXIMUM;
  // a percentile is what happens when the outliers stop being outliers.
  const durations = [];
  for (const event of sorted) {
    const ms = Number(event?.duration_ms);
    if (Number.isFinite(ms) && ms >= 0) durations.push(ms);
  }
  aggregate.duration_samples = durations.length;
  if (durations.length > 0) {
    durations.sort((left, right) => left - right);
    const at = (fraction) => durations[Math.min(durations.length - 1,
      Math.max(0, Math.ceil(fraction * durations.length) - 1))];
    aggregate.duration_total_ms = durations.reduce((sum, value) => sum + value, 0);
    aggregate.duration_p50_ms = at(0.50);
    aggregate.duration_p95_ms = at(0.95);
    aggregate.duration_max_ms = durations[durations.length - 1];
  }
  // The statistics are written only when a sample exists. An hour with no
  // measured duration must read `unavailable/not_computed`, never `ok/0`.

  for (const field of COUNT_FIELDS) {
    if (!Object.hasOwn(aggregate, field)) aggregate[field] = 0;
  }
  if (lastSuccessfulAt != null) aggregate.last_successful_at = lastSuccessfulAt;
  if (lastFailureAt != null) aggregate.last_failure_at = lastFailureAt;
  const latest = sorted.at(-1);
  aggregate.current_unavailable = latest?.outcome === "unavailable" ? 1 : 0;
  return aggregate;
}

function metricCoordinatesForEvent(event) {
  if (event.event_name === OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST) {
    return { metricFamily: "activity", metricKey: "activity.requests", metricKind: "counter", targetFilter: false };
  }
  if (event.event_name === OPERATIONAL_EVENT_NAME.COMMAND_RESULT) {
    return { metricFamily: "command", metricKey: "command.results", metricKind: "counter", targetFilter: false };
  }
  if (event.event_family === OPERATIONAL_EVENT_FAMILY.HEALTH) {
    return {
      metricFamily: "health",
      metricKey: `health.${event.target_key}`,
      metricKind: event.event_name === OPERATIONAL_EVENT_NAME.HEALTH_DEPENDENCY ? "state" : "counter",
      targetFilter: true,
    };
  }
  return null;
}

function validateEvent(input) {
  const verseId = numericId(input?.verseId);
  const recipeKey = token(input?.recipeKey, 64);
  const recipeInstanceId = token(input?.recipeInstanceId, 80);
  const eventName = token(input?.eventName, 100);
  const outcome = token(input?.outcome, 64);
  const targetType = token(input?.targetType, 40);
  const targetKey = token(input?.targetKey, 160);
  if (!verseId || !recipeKey || !recipeInstanceId || !eventName || !outcome || !targetType || !targetKey) {
    return { ok: false, reason: "invalid_operational_event" };
  }
  if (!getRecipeTelemetryVocabulary(recipeKey)) return { ok: false, reason: "unknown_recipe" };
  if (!isKnownOperationalEventName(eventName) || !isKnownOperationalOutcome(outcome)) {
    return { ok: false, reason: "unknown_operational_vocabulary" };
  }
  const outcomeClass = outcomeClassFor(outcome);
  if (!outcomeClass) return { ok: false, reason: "unknown_outcome_class" };
  const expectedFamily = eventFamilyForName(eventName);
  if (token(input.eventFamily, 20) !== expectedFamily) return { ok: false, reason: "event_family_mismatch" };
  if (eventName === OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST
      && targetType !== OPERATIONAL_TARGET_TYPE.VERSE) {
    return { ok: false, reason: "activity_target_mismatch" };
  }
  if (eventName === OPERATIONAL_EVENT_NAME.COMMAND_RESULT
      && targetType !== OPERATIONAL_TARGET_TYPE.COMMAND) {
    return { ok: false, reason: "command_target_mismatch" };
  }
  if (eventName.startsWith("health.") && targetType !== OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL) {
    return { ok: false, reason: "health_target_mismatch" };
  }
  // PHASE 5b — a content event is an observation ABOUT THIS VERSE whose subject
  // is one durable item.
  //
  // `target_type` stays `verse` because Phase 3's target-type CHECK is closed
  // and widening it would be a SECOND reviewed migration this phase is not
  // authorized to make. `countable_entity` was the other candidate and is
  // rejected deliberately: its target keys are validated against the recipe's
  // Phase 2 declaration, and a content KIND is not a declared countable, so
  // reusing it would either break that invariant or silently disable it.
  //
  // `target_key` therefore carries the kind — bounded, and exactly the column
  // Phase 3's fold index is keyed by — and the item's identity rides in
  // metadata as `content_id`.
  if (expectedFamily === OPERATIONAL_EVENT_FAMILY.CONTENT) {
    if (targetType !== OPERATIONAL_TARGET_TYPE.VERSE) {
      return { ok: false, reason: "content_target_mismatch" };
    }
    if (!CONTENT_KIND_KEYS.includes(targetKey)) {
      return { ok: false, reason: "undeclared_content_kind" };
    }
    const contentId = token(input?.metadata?.content_id, 160);
    if (!contentId) return { ok: false, reason: "content_id_required" };
  }
  if (targetType === OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL) {
    const kind = eventName === OPERATIONAL_EVENT_NAME.HEALTH_WRITE
      ? "write"
      : eventName === OPERATIONAL_EVENT_NAME.HEALTH_READ
        ? "read"
        : "dependency";
    if (!isDeclaredHealthSignal(recipeKey, targetKey, kind)) return { ok: false, reason: "undeclared_health_signal" };
  }
  if (targetType === OPERATIONAL_TARGET_TYPE.COUNTABLE_ENTITY
      && !isDeclaredCountableEntity(recipeKey, targetKey)) {
    return { ok: false, reason: "undeclared_countable_entity" };
  }
  if (eventName === OPERATIONAL_EVENT_NAME.COMMAND_RESULT && !COMMAND_OUTCOME_SET.has(outcome)) {
    return { ok: false, reason: "invalid_command_result" };
  }

  // PHASE 5c — THE COORDINATE DEGRADES; IT DOES NOT REJECT.
  //
  // Every other undeclared thing in this validator fails the whole event closed,
  // and that is right for a target key or an outcome, because a health
  // observation about an undeclared signal is meaningless. A coordinate is
  // different: it is a FINER GRAIN of an observation that is already correct.
  // Rejecting the event would lose the Verse-wide truth — which is what Phase 4
  // renders today — because of a slicing detail. Dropping the coordinate loses
  // only the grain.
  //
  // A WRONG SLICE IS WORSE THAN A MISSING ONE, so this fails toward the whole.
  const metadata = safeMetadata(input.metadata);
  const requested = normalizeCoordinate({
    coordinateKind: metadata.coordinate_kind,
    coordinateKey: metadata.coordinate_key,
  });
  let coordinateDropped = null;
  if (!isVerseCoordinate(requested)) {
    const metricKey = eventName.startsWith("health.") ? `health.${targetKey}` : null;
    if (!metricKey || !isDeclaredCoordinate(recipeKey, metricKey, requested)) {
      coordinateDropped = requested.coordinateKind;
      delete metadata.coordinate_kind;
      delete metadata.coordinate_key;
    }
  }

  return {
    ok: true,
    coordinateDropped,
    row: {
      verse_id: verseId,
      recipe_key: recipeKey,
      recipe_instance_id: recipeInstanceId,
      event_family: expectedFamily,
      event_name: eventName,
      target_type: targetType,
      target_key: targetKey,
      outcome_class: outcomeClass,
      outcome,
      actor_user_id: numericId(input.actorUserId),
      actor_subaccount_id: numericId(input.actorSubaccountId),
      correlation_id: token(input.correlationId, 160),
      duration_ms: clampInteger(input.durationMs, 24 * HOUR_MS),
      event_value: clampInteger(input.eventValue),
      metadata,
      created_at: input.createdAt ? new Date(input.createdAt).toISOString() : undefined,
    },
  };
}

function eventFamilyForName(eventName) {
  if (eventName.startsWith("activity.")) return OPERATIONAL_EVENT_FAMILY.ACTIVITY;
  if (eventName.startsWith("entity.")) return OPERATIONAL_EVENT_FAMILY.ENTITY;
  if (eventName.startsWith("health.")) return OPERATIONAL_EVENT_FAMILY.HEALTH;
  if (eventName.startsWith("content.")) return OPERATIONAL_EVENT_FAMILY.CONTENT;
  return OPERATIONAL_EVENT_FAMILY.COMMAND;
}

function stateEnvelopeFromMetric(metric) {
  const envelope = metric?.envelope;
  if (envelope?.state === VALUE_STATE.OK) return okValue(envelope.value);
  if (envelope?.state === VALUE_STATE.NOT_APPLICABLE) return notApplicableValue(envelope.reason);
  return unavailableValue(envelope?.reason || VALUE_REASON.READ_FAILED);
}

function snapshotTarget(metric) {
  return metric.family === "entity"
    ? { type: OPERATIONAL_TARGET_TYPE.COUNTABLE_ENTITY, key: metric.entityKey || metric.metricKey.split(".")[1] }
    : { type: OPERATIONAL_TARGET_TYPE.PLATFORM_METRIC, key: metric.metricKey };
}

function rollupRowForSnapshot({ scope, metric, envelope, eventAt, bucketKind, coordinate = VERSE_COORDINATE }) {
  const nowIso = new Date(eventAt).toISOString();
  const bounds = bucketKind === "current" ? null : bucketBounds(eventAt, "day");
  const state = envelope.state;
  const sliced = !isVerseCoordinate(coordinate);
  return {
    ...coordinateColumns(coordinate),
    verse_id: scope.verseId,
    recipe_key: scope.recipeKey,
    recipe_instance_id: scope.recipeInstanceId,
    metric_family: metric.family,
    metric_key: metric.metricKey,
    metric_kind: metric.kind,
    bucket_kind: bucketKind,
    bucket_start: bucketKind === "current" ? CURRENT_BUCKET_START : bounds.start.toISOString(),
    value_state: state,
    reason: state === VALUE_STATE.OK ? null : envelope.reason,
    aggregate: state === VALUE_STATE.OK ? { value: Number(envelope.value) } : {},
    sample_count: 1,
    first_event_at: nowIso,
    last_event_at: nowIso,
    recomputed_at: nowIso,
    retain_until: retainUntilFor(bucketKind, bounds ? bounds.start.getTime() : 0, sliced),
    updated_at: nowIso,
  };
}

function expectedValueFields(metricFamily, metricKind) {
  if (["entity", "platform", "moderation"].includes(metricFamily) || ["gauge", "timestamp"].includes(metricKind)) {
    return ["value"];
  }
  if (metricFamily === "command") return [
    "events", "unique_actors", "completed", "partially_applied", "failed", "unavailable", "cancelled", "accepted",
    "last_successful_at", "last_failure_at",
  ];
  if (metricFamily === "health") return [
    "events", "unique_actors", "succeeded", "failed", "degraded", "available", "unavailable",
    "current_unavailable", "last_successful_at", "last_failure_at",
    // PHASE 7.2 §4. On a row written before this phase every one of these is
    // absent, so `duration_samples` reads `ok/0` and the four statistics read
    // `unavailable/not_computed` — which is the truth about those rows rather
    // than a backfilled zero.
    "duration_samples", ...DURATION_FIELDS,
  ];
  return ["events", "unique_actors", "succeeded", "failed", "degraded", "unavailable",
    "last_successful_at", "last_failure_at"];
}

function valueForStoredRow(row, field) {
  if (row.value_state === VALUE_STATE.NOT_APPLICABLE) return notApplicableValue(row.reason);
  if (row.value_state !== VALUE_STATE.OK) return unavailableValue(row.reason || VALUE_REASON.READ_FAILED);
  const value = Number(row.aggregate?.[field]);
  if (Number.isFinite(value)) return okValue(value);
  if (COUNT_FIELDS.has(field)) return okValue(0);
  return unavailableValue(VALUE_REASON.NOT_COMPUTED);
}

function labelForMetric(vocabulary, metricKey) {
  if (metricKey.startsWith("entity.")) {
    const entityKey = metricKey.split(".")[1];
    return vocabulary?.countableEntities.find((item) => item.key === entityKey)?.pluralLabel || metricKey;
  }
  if (metricKey.startsWith("health.")) {
    const signalKey = metricKey.slice("health.".length);
    return vocabulary?.healthSignals.find((item) => item.key === signalKey)?.label || metricKey;
  }
  const platform = PLATFORM_METRIC_DEFINITIONS.find((item) => item.metricKey === metricKey);
  if (platform) return PLATFORM_METRIC_RECIPE_LABELS[vocabulary?.recipeKey]?.[metricKey] || platform.label;
  if (metricKey === "activity.requests") return "Recorded activity";
  if (metricKey === "command.results") return "Commands you've run";
  return metricKey;
}

function serializeRollup(row, vocabulary) {
  const fields = new Set(expectedValueFields(row.metric_family, row.metric_kind));
  if (row.value_state === VALUE_STATE.OK) {
    for (const [key, value] of Object.entries(row.aggregate || {})) {
      if (Number.isFinite(Number(value))) fields.add(key);
    }
  }
  const values = {};
  for (const field of fields) values[field] = valueForStoredRow(row, field);
  const coordinate = normalizeCoordinate({
    coordinateKind: row.coordinate_kind,
    coordinateKey: row.coordinate_key,
  });
  return {
    metricKey: row.metric_key,
    label: labelForMetric(vocabulary, row.metric_key),
    family: row.metric_family,
    kind: row.metric_kind,
    bucket: { kind: row.bucket_kind, start: row.bucket_start },
    // PHASE 5c — the coordinate travels as TWO FIELDS, never a packed string.
    // A renderer that had to split on a separator to get the value it renders
    // would be deriving what it displays, which is the rule Phase 4 exists to
    // enforce. `sliced` is the boolean a surface actually branches on.
    coordinate: Object.freeze({ kind: coordinate.coordinateKind, key: coordinate.coordinateKey }),
    sliced: !isVerseCoordinate(coordinate),
    values,
    sampleCount: row.value_state === VALUE_STATE.OK
      ? okValue(row.sample_count || 0)
      : row.value_state === VALUE_STATE.NOT_APPLICABLE
        ? notApplicableValue(row.reason)
        : unavailableValue(row.reason || VALUE_REASON.READ_FAILED),
    firstEventAt: row.first_event_at || null,
    lastEventAt: row.last_event_at || null,
    recomputedAt: row.recomputed_at || null,
    retainUntil: row.retain_until || null,
  };
}

function unavailableStoredRow({ scope, metricFamily, metricKey, metricKind, reason, bucketKind, at, coordinate = VERSE_COORDINATE }) {
  return {
    ...coordinateColumns(coordinate),
    verse_id: scope.verseId,
    recipe_key: scope.recipeKey,
    recipe_instance_id: scope.recipeInstanceId,
    metric_family: metricFamily,
    metric_key: metricKey,
    metric_kind: metricKind,
    bucket_kind: bucketKind,
    bucket_start: bucketKind === "current" ? CURRENT_BUCKET_START : bucketBounds(at, "hour").start.toISOString(),
    value_state: VALUE_STATE.UNAVAILABLE,
    reason,
    aggregate: {},
    sample_count: 0,
    first_event_at: null,
    last_event_at: null,
    recomputed_at: new Date(at).toISOString(),
    retain_until: bucketKind === "current" ? null : bucketBounds(at, "hour").retainUntil.toISOString(),
  };
}

function expectedMetrics(scopeName, vocabulary) {
  if (scopeName === "diagnostics") {
    return [
      ...vocabulary.healthSignals.map((signal) => ({
        metricFamily: "health",
        metricKey: `health.${signal.key}`,
        metricKind: signal.kind === "dependency" ? "state" : "counter",
        bucketKind: "hour",
      })),
      { metricFamily: "command", metricKey: "command.results", metricKind: "counter", bucketKind: "hour" },
    ];
  }
  return [
    ...vocabulary.countableEntities.map((entity) => ({
      metricFamily: "entity", metricKey: `entity.${entity.key}.count`, metricKind: "gauge", bucketKind: "current",
    })),
    ...PLATFORM_METRIC_DEFINITIONS.map((metric) => ({
      metricFamily: metric.family, metricKey: metric.metricKey, metricKind: metric.kind, bucketKind: "current",
    })),
    { metricFamily: "activity", metricKey: "activity.requests", metricKind: "counter", bucketKind: "hour" },
  ];
}

export function makeOperationalTelemetryService({
  model = operationalTelemetryModel,
  sourceReader = readCanonicalMetricSnapshots,
  logger = defaultLogger,
  clock = () => new Date(),
  // PHASE 7.1 — injected for the same reason `model` is. A contract test drives
  // the diagnostics read with fixture rollups and no database; without this seam
  // the heartbeat read would be the ONE live network call left in a suite that
  // otherwise has none, and every diagnostics test would pay a connect timeout
  // to arrive at the answer it was going to assert anyway.
  coverageReader = readHealthCoverage,
  // PHASE 7.2 — injected for the same reason `coverageReader` is: a contract
  // test drives the diagnostics read with fixture rollups and no database, and
  // without this seam the probe read would be a second live network call in a
  // suite that has none.
  probeReader = readProbeFreshness,
} = {}) {
  let nextPruneAt = 0;

  async function pruneNow() {
    try {
      const result = await model.pruneOperationalRetention({ now: nowDate(clock) });
      if (!result?.ok) logger.warn({ code: result?.code }, "Operational telemetry retention pass failed");
      return result;
    } catch (error) {
      logger.warn({ err: error }, "Operational telemetry retention pass threw");
      return { ok: false, code: "OPERATIONAL_RETENTION_THROW" };
    }
  }

  function maybePrune() {
    const now = nowDate(clock).getTime();
    if (now < nextPruneAt) return;
    nextPruneAt = now + DAY_MS;
    void pruneNow();
  }

  async function recomputeEventBucket(event) {
    const coordinates = metricCoordinatesForEvent(event);
    if (!coordinates) return { ok: true, skipped: true };
    const bounds = bucketBounds(event.created_at, "hour");
    const eventsResult = await model.listOperationalEvents({
      verseId: event.verse_id,
      recipeInstanceId: event.recipe_instance_id,
      eventName: event.event_name,
      targetType: coordinates.targetFilter ? event.target_type : null,
      targetKey: coordinates.targetFilter ? event.target_key : null,
      from: bounds.start,
      to: bounds.end,
    });
    if (!eventsResult?.ok) return eventsResult;
    if (eventsResult.events.length === 0) return { ok: true, skipped: true };
    const at = nowDate(clock).toISOString();
    const startMs = bounds.start.getTime();

    const rowFor = (coordinate, rows) => {
      const sorted = [...rows].sort((left, right) => (
        new Date(left?.created_at || 0).getTime() - new Date(right?.created_at || 0).getTime()
      ));
      return {
        verse_id: event.verse_id,
        recipe_key: event.recipe_key,
        recipe_instance_id: event.recipe_instance_id,
        metric_family: coordinates.metricFamily,
        metric_key: coordinates.metricKey,
        metric_kind: coordinates.metricKind,
        bucket_kind: "hour",
        bucket_start: bounds.start.toISOString(),
        value_state: eventsResult.truncated ? VALUE_STATE.UNAVAILABLE : VALUE_STATE.OK,
        reason: eventsResult.truncated ? "source_truncated" : null,
        aggregate: eventsResult.truncated ? {} : foldOperationalEvents(sorted),
        sample_count: sorted.length,
        first_event_at: sorted[0]?.created_at || event.created_at,
        last_event_at: sorted.at(-1)?.created_at || event.created_at,
        recomputed_at: at,
        retain_until: retainUntilFor("hour", startMs, !isVerseCoordinate(coordinate)),
        updated_at: at,
        ...coordinateColumns(coordinate),
      };
    };

    const rows = [rowFor(VERSE_COORDINATE, eventsResult.events)];

    // A SLICED COUNTER PARTITIONS THE HOUR IT ALREADY READ. No second query, no
    // new index — the bucket is in memory, so grouping it costs nothing. This is
    // the cheap half of a coordinate, measured: the channel-sliced counter costs
    // 14 rows where the unsliced one costs 15, because one message in the whole
    // history has neither a room nor a channel.
    const dimension = eventsResult.truncated
      ? null
      : dimensionForMetric(event.recipe_key, coordinates.metricKey);
    if (dimension) {
      const groups = groupEventsForDimension(eventsResult.events, dimension);
      if (groups.size > MAX_COORDINATE_VALUES_PER_METRIC) {
        // No partial set. The unsliced row above is still exactly right, so the
        // Verse-wide answer survives; only the grain is refused, and loudly.
        logger.error({
          verseId: event.verse_id, metricKey: coordinates.metricKey,
          dimension: dimension.key, values: groups.size,
        }, "Operational coordinate cardinality exceeded; hour slices not written");
      } else {
        for (const [coordinateKey, group] of groups) {
          rows.push(rowFor({ coordinateKind: dimension.key, coordinateKey }, group));
        }
      }
    }

    return model.upsertOperationalRollups(rows);
  }

  async function emit(input) {
    try {
      const eventName = token(input?.eventName, 100);
      const validated = validateEvent({
        ...input,
        eventName,
        eventFamily: eventFamilyForName(eventName || "command.result"),
      });
      if (!validated.ok) {
        logger.warn({ reason: validated.reason, eventName }, "Operational telemetry event rejected before storage");
        return { recorded: false, reason: validated.reason };
      }
      const row = Object.fromEntries(Object.entries(validated.row).filter(([, value]) => value !== undefined));
      const inserted = await model.insertOperationalEvent(row);
      if (!inserted?.ok) {
        logger.error({ code: inserted?.code, eventName, verseId: row.verse_id }, "Operational telemetry event write failed");
        return { recorded: false, reason: inserted?.code || "event_write_failed" };
      }
      if (!inserted.duplicate && inserted.event) {
        const rollup = await recomputeEventBucket(inserted.event);
        if (!rollup?.ok) {
          logger.error({ code: rollup?.code, eventName, verseId: row.verse_id }, "Operational telemetry rollup write failed");
        }
      }
      maybePrune();
      return { recorded: true, duplicate: inserted.duplicate === true };
    } catch (error) {
      logger.error({ err: error, eventName: input?.eventName, verseId: input?.verseId }, "Operational telemetry emission threw");
      return { recorded: false, reason: "telemetry_emission_threw" };
    }
  }

  async function refreshCurrentMetrics(scope) {
    let metrics;
    try {
      metrics = await sourceReader({ ...scope, now: nowDate(clock) });
    } catch (error) {
      logger.error({ err: error, verseId: scope.verseId }, "Canonical operational metric snapshot failed");
      const vocabulary = getRecipeTelemetryVocabulary(scope.recipeKey);
      metrics = [
        ...vocabulary.countableEntities.map((entity) => ({
          metricKey: `entity.${entity.key}.count`, family: "entity", kind: "gauge",
          label: entity.pluralLabel, entityKey: entity.key, envelope: unavailableValue(VALUE_REASON.READ_FAILED),
        })),
        ...PLATFORM_METRIC_DEFINITIONS.map((metric) => ({ ...metric, envelope: unavailableValue(VALUE_REASON.READ_FAILED) })),
      ];
    }

    const at = nowDate(clock).toISOString();
    const eventRows = metrics.map((metric) => {
      const envelope = stateEnvelopeFromMetric(metric);
      const target = snapshotTarget(metric);
      const outcome = envelope.state === VALUE_STATE.OK
        ? "succeeded"
        : envelope.state === VALUE_STATE.NOT_APPLICABLE ? "observed" : "unavailable";
      return {
        verse_id: scope.verseId,
        recipe_key: scope.recipeKey,
        recipe_instance_id: scope.recipeInstanceId,
        event_family: OPERATIONAL_EVENT_FAMILY.ENTITY,
        event_name: OPERATIONAL_EVENT_NAME.ENTITY_SNAPSHOT,
        target_type: target.type,
        target_key: target.key,
        outcome_class: outcomeClassFor(outcome),
        outcome,
        actor_user_id: null,
        actor_subaccount_id: null,
        correlation_id: null,
        duration_ms: null,
        event_value: envelope.state === VALUE_STATE.OK ? Number(envelope.value) : null,
        metadata: safeMetadata({
          reason: envelope.reason,
          metric_key: metric.metricKey,
          metric_family: metric.family,
          metric_kind: metric.kind,
          label: metric.label,
          state: envelope.state,
        }),
        created_at: at,
      };
    });
    const inserted = await model.insertOperationalEvents(eventRows);
    if (!inserted?.ok) {
      logger.error({ code: inserted?.code, verseId: scope.verseId }, "Operational metric snapshot event batch failed");
      return { metrics, persisted: false, reason: inserted?.code || "event_write_failed" };
    }
    // PHASE 5c — SLICED GAUGES CARRY NO PER-SLICE EVIDENCE EVENT, and the reason
    // is a number. A snapshot fires on every analytics read and five seconds
    // after every successful mutation; four sliced metrics across seven channels
    // would be 28 extra events per snapshot, ~280/day/Verse at ten panel reads,
    // 25,200 over the 90-day event retention — which would make evidence for
    // rows that are never folded the dominant term in the EVENT table. The
    // unsliced `entity.snapshot` event above is the evidence that the metric was
    // read; a slice is the same read at a finer grain.
    const rollupRows = [];
    const sliceSets = [];
    const coordinateLabels = {};
    for (const metric of metrics) {
      const envelope = stateEnvelopeFromMetric(metric);
      rollupRows.push(
        rollupRowForSnapshot({ scope, metric, envelope, eventAt: at, bucketKind: "current" }),
        rollupRowForSnapshot({ scope, metric, envelope, eventAt: at, bucketKind: "day" }),
      );

      const dimension = dimensionForMetric(scope.recipeKey, metric.metricKey);
      const slices = Array.isArray(metric.slices) ? metric.slices : [];
      if (!dimension) continue;
      // AN EMPTY SLICE SET IS NOT "NOTHING TO DO" — it is "this dimension now
      // has no values", and it must remove the rows it used to have. Skipping
      // the replace-set here would leave a Verse that archived its last channel
      // showing that channel's `current` row forever, which is the exact hole
      // this mechanism exists to close, one level further in. It is only skipped
      // when the metric's own value could not be read: deleting a breakdown of a
      // number nobody could read is a guess in the destructive direction.
      // The SOURCE says what it grouped by; the DECLARATION says what the metric
      // carries. A disagreement means a catalog entry pairs a source with the
      // wrong dimension, and storing the breakdown under the declared name would
      // label real numbers with a coordinate they are not a breakdown of.
      if (metric.sliceDimension && metric.sliceDimension !== dimension.key) {
        logger.error({
          verseId: scope.verseId, metricKey: metric.metricKey,
          declared: dimension.key, produced: metric.sliceDimension,
        }, "Declared metric dimension disagrees with its source; slices not written");
        continue;
      }
      if (slices.length > MAX_COORDINATE_VALUES_PER_METRIC) {
        logger.error({
          verseId: scope.verseId, metricKey: metric.metricKey,
          dimension: dimension.key, values: slices.length,
        }, "Operational coordinate cardinality exceeded; gauge slices not written");
        continue;
      }
      for (const slice of slices) {
        const coordinate = { coordinateKind: dimension.key, coordinateKey: slice.coordinateKey };
        rollupRows.push(
          rollupRowForSnapshot({ scope, metric, envelope: slice.envelope, eventAt: at, bucketKind: "current", coordinate }),
          rollupRowForSnapshot({ scope, metric, envelope: slice.envelope, eventAt: at, bucketKind: "day", coordinate }),
        );
      }
      if (envelope.state === VALUE_STATE.OK) {
        sliceSets.push({
          metricKey: metric.metricKey,
          coordinateKind: dimension.key,
          keepKeys: slices.map((slice) => String(slice.coordinateKey)),
        });
      }
      // The label a surface renders beside a slice. It is collected here, at the
      // read that produced the slice, because the stored row carries only a key
      // — and the alternative, a panel resolving "35" to "#general" itself, is a
      // recipe lookup inside a shared component.
      const bucket = coordinateLabels[dimension.key] || (coordinateLabels[dimension.key] = {});
      for (const slice of slices) {
        if (slice.label) bucket[String(slice.coordinateKey)] = String(slice.label);
      }
    }

    const upserted = await model.upsertOperationalRollups(rollupRows);
    if (!upserted?.ok) {
      logger.error({ code: upserted?.code, verseId: scope.verseId }, "Operational metric snapshot rollup batch failed");
      return { metrics, persisted: false, reason: upserted?.code || "rollup_write_failed" };
    }

    // THE SNAPSHOT WRITES A SET, NOT AN UPSERT. A `current` row is CHECK-bound to
    // `retain_until IS NULL`, so no retention pass can ever delete one — Phase 3
    // was safe relying on that because its current rows are a fixed declared
    // vocabulary, and a coordinate's values are live data. Archive a channel and
    // its current row would otherwise sit in the panel forever, indistinguishable
    // from a live one. Only the pass that just read the canonical source knows
    // which values still exist, so it is the pass that removes the ones that do
    // not. Best-effort: a failed cleanup leaves a stale slice, never a missing
    // live one, and it is logged rather than failing the snapshot.
    for (const set of sliceSets) {
      const removed = await model.deleteStaleCoordinateRollups({
        verseId: scope.verseId,
        recipeInstanceId: scope.recipeInstanceId,
        metricKey: set.metricKey,
        coordinateKind: set.coordinateKind,
        keepKeys: set.keepKeys,
        bucketKind: "current",
      });
      if (!removed?.ok) {
        logger.warn({ code: removed?.code, verseId: scope.verseId, metricKey: set.metricKey },
          "Stale operational coordinate rows were not removed");
      }
    }

    maybePrune();
    return { metrics, persisted: true, coordinateLabels };
  }

  async function recomputeOpenBuckets(scope, scopeName) {
    const vocabulary = getRecipeTelemetryVocabulary(scope.recipeKey);
    const at = nowDate(clock).toISOString();
    const seeds = [];
    if (scopeName === "analytics") {
      seeds.push({
        verse_id: scope.verseId, recipe_key: scope.recipeKey, recipe_instance_id: scope.recipeInstanceId,
        event_name: OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST, event_family: OPERATIONAL_EVENT_FAMILY.ACTIVITY,
        target_type: OPERATIONAL_TARGET_TYPE.VERSE, target_key: "verse", created_at: at,
      });
    } else {
      for (const signal of vocabulary.healthSignals) {
        seeds.push({
          verse_id: scope.verseId, recipe_key: scope.recipeKey, recipe_instance_id: scope.recipeInstanceId,
          event_name: signal.kind === "write" ? OPERATIONAL_EVENT_NAME.HEALTH_WRITE
            : signal.kind === "read" ? OPERATIONAL_EVENT_NAME.HEALTH_READ
              : OPERATIONAL_EVENT_NAME.HEALTH_DEPENDENCY,
          event_family: OPERATIONAL_EVENT_FAMILY.HEALTH,
          target_type: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
          target_key: signal.key,
          created_at: at,
        });
      }
      seeds.push({
        verse_id: scope.verseId, recipe_key: scope.recipeKey, recipe_instance_id: scope.recipeInstanceId,
        event_name: OPERATIONAL_EVENT_NAME.COMMAND_RESULT, event_family: OPERATIONAL_EVENT_FAMILY.COMMAND,
        target_type: OPERATIONAL_TARGET_TYPE.COMMAND, target_key: "any", created_at: at,
      });
    }
    const results = await Promise.all(seeds.map(async (seed) => {
      try {
        return await recomputeEventBucket(seed);
      } catch (error) {
        logger.warn({ err: error, metricTarget: seed.target_key }, "Open operational bucket recompute threw");
        return { ok: false };
      }
    }));
    return results.every((result) => result?.ok !== false);
  }

  async function read({
    verseId,
    recipeKey,
    recipeInstanceId,
    scope: scopeName = "analytics",
    window = "7d",
  }) {
    const scope = {
      verseId: numericId(verseId),
      recipeKey: token(recipeKey, 64),
      recipeInstanceId: token(recipeInstanceId, 80),
    };
    const vocabulary = getRecipeTelemetryVocabulary(scope.recipeKey);
    const resolvedScope = scopeName === "diagnostics" ? "diagnostics" : "analytics";
    const resolvedWindow = Object.hasOwn(WINDOW_MS, window) ? window : "7d";
    const at = nowDate(clock);
    if (!scope.verseId || !scope.recipeInstanceId || !vocabulary) {
      return { available: false, reason: "invalid_telemetry_scope", rows: [] };
    }

    let refresh = { persisted: true };
    if (resolvedScope === "analytics") refresh = await refreshCurrentMetrics(scope);
    await recomputeOpenBuckets(scope, resolvedScope);

    const allowedFamilies = resolvedScope === "diagnostics"
      ? new Set(["health", "command"])
      : new Set(["entity", "platform", "moderation", "activity"]);
    let listed;
    try {
      listed = await model.listOperationalRollups({
        ...scope,
        metricFamilies: [...allowedFamilies],
      });
    } catch (error) {
      logger.error({ err: error, verseId: scope.verseId }, "Operational rollup read threw");
      listed = { ok: false, code: "OPERATIONAL_ROLLUP_READ_THROW" };
    }

    const expected = expectedMetrics(resolvedScope, vocabulary);
    if (!listed?.ok || listed.truncated) {
      logger.error({ code: listed?.code, verseId: scope.verseId }, "Operational rollup read failed");
      const rows = expected.map((metric) => serializeRollup(unavailableStoredRow({
        scope,
        ...metric,
        reason: VALUE_REASON.READ_FAILED,
        at,
      }), vocabulary));
      return {
        available: false,
        reason: VALUE_REASON.READ_FAILED,
        scope: resolvedScope,
        window: resolvedWindow,
        historyStartsAt: null,
        rows,
        ...(resolvedScope === "diagnostics" ? {
          // No heartbeat read on this path. The rollup read already failed, so
          // every measurement is `unavailable/read_failed` and there is nothing
          // for coverage to qualify — spending a second round trip to decorate
          // four unavailable values would be work that cannot change an answer.
          health: buildOperationalHealthDiagnostics({
            vocabulary,
            window: resolvedWindow,
            now: at,
            readReason: VALUE_REASON.READ_FAILED,
          }),
          // No probe read on this path either, for the reason the comment above
          // gives about the heartbeat: every measurement is already
          // `unavailable/read_failed`, and a freshness qualifier on a value that
          // does not exist cannot change an answer.
        } : {}),
      };
    }

    const startMs = WINDOW_MS[resolvedWindow] == null ? null : at.getTime() - WINDOW_MS[resolvedWindow];
    let storedRows = listed.rollups.filter((row) => {
      if (!allowedFamilies.has(row.metric_family)) return false;
      if (row.bucket_kind === "current") return true;
      return startMs == null || new Date(row.bucket_start).getTime() >= startMs;
    });

    // If the canonical snapshot could not be persisted, an older current gauge
    // must not masquerade as this read's result. Replace current rows with an
    // explicit unavailable state while retaining honest historical rows.
    if (resolvedScope === "analytics" && refresh.persisted === false) {
      const currentKeys = new Set(expected.filter((item) => item.bucketKind === "current").map((item) => item.metricKey));
      // Slices of a dropped current gauge go with it. Leaving seven stale
      // per-channel numbers on screen while their own total was withheld as
      // untrustworthy would be worse than showing neither.
      storedRows = storedRows.filter((row) => !(row.bucket_kind === "current" && currentKeys.has(row.metric_key)));
    }

    // Only UNSLICED rows satisfy an expectation. `expectedMetrics` enumerates the
    // declared vocabulary so a missing row can be `unavailable`/`not_computed`
    // rather than absent — and a slice is not part of that vocabulary: which
    // channels exist is live data, so a channel with no row simply has no row.
    // Keying this set on sliced rows too would let one channel's presence
    // satisfy the expectation for the whole metric and hide a genuinely
    // uncomputed Verse-wide value.
    const present = new Set(storedRows
      .filter((row) => String(row.coordinate_kind || COORDINATE.VERSE_KIND) === COORDINATE.VERSE_KIND)
      .map((row) => `${row.metric_key}:${row.bucket_kind === "current" ? "current" : "history"}`));
    for (const metric of expected) {
      const coordinate = `${metric.metricKey}:${metric.bucketKind === "current" ? "current" : "history"}`;
      if (!present.has(coordinate)) {
        storedRows.push(unavailableStoredRow({
          scope,
          ...metric,
          reason: resolvedScope === "analytics" && refresh.persisted === false
            ? VALUE_REASON.READ_FAILED
            : VALUE_REASON.NOT_COMPUTED,
          at,
        }));
      }
    }

    // PHASE 7.1 — one heartbeat read, four coverage answers, before the
    // envelope is built. It is deliberately NOT inside
    // `buildOperationalHealthDiagnostics`: that projection is pure and a
    // contract test drives it with fixtures, which is the only reason Phase 7's
    // three-state guarantees are checkable without a database.
    //
    // A heartbeat failure NEVER fails the diagnostics read. Coverage is a
    // QUALIFIER on the four facts; losing it must degrade the qualifier to
    // `unattested` and withdraw the coverage-dependent rules, not withhold the
    // facts themselves. `readHealthCoverage` never throws and returns exactly
    // that shape on failure.
    const healthCoverage = resolvedScope === "diagnostics"
      ? await coverageReader({
        selectedWindow: {
          key: resolvedWindow,
          from: startMs == null ? null : new Date(startMs).toISOString(),
          to: at.toISOString(),
        },
        // The SAME bounds the projection will attach the answer to, derived
        // once. See `retainedHealthWindow`.
        retainedWindow: retainedHealthWindow(listed.rollups, at),
        now: at,
      })
      : null;

    // PHASE 7.2 — one probe read per diagnostics request, and it is bounded by
    // the DECLARATION rather than by the fleet: four `limit 1` lookups, the
    // same four for every Verse, however many Verses exist. §2.4's multiplier is
    // the thing this shape exists to avoid.
    //
    // Like the heartbeat read, a probe failure NEVER fails the diagnostics
    // read. Freshness is a QUALIFIER; losing it degrades the qualifier to
    // `read_failed` and withdraws the rule that depends on it. `readProbeFreshness`
    // never throws and returns exactly that shape on failure.
    const healthProbes = resolvedScope === "diagnostics"
      ? await probeReader({ vocabulary, recipeKey: scope.recipeKey, now: at })
      : null;

    const historical = storedRows.filter((row) => row.bucket_kind !== "current" && Number(row.sample_count || 0) > 0);
    const historyStartsAt = historical.length
      ? historical.reduce((earliest, row) => {
        const candidate = row.first_event_at || row.bucket_start;
        return !earliest || new Date(candidate) < new Date(earliest) ? candidate : earliest;
      }, null)
      : null;
    return {
      available: true,
      scope: resolvedScope,
      window: resolvedWindow,
      historyStartsAt,
      retention: { eventsDays: 90, hourlyDays: 400, dailyDays: 1095, slicedDays: 400 },
      // PHASE 5c — WHAT MAKES `not_applicable` FALL OUT INSTEAD OF BEING
      // SPECIAL-CASED. A recipe that declares no dimension sends an empty array,
      // and a surface that asks "can this Verse be sliced by anything" gets a
      // truthful no rather than an empty result set it has to interpret. A
      // shared renderer creates breakdown surfaces from this declaration list,
      // so a recipe without a dimension never exposes that concept at all.
      dimensions: vocabulary.metricDimensions.map((dimension) => ({
        key: dimension.key,
        label: dimension.label,
        appliesTo: [...dimension.appliesTo],
        // Coordinate labels, carried as DATA from the source that produced the
        // slices. A key with no label here renders as itself — honest, and never
        // a lookup the renderer performs. Diagnostics reads take no snapshot, so
        // this is empty there and health slices show their key.
        values: refresh.coordinateLabels?.[dimension.key] || {},
      })),
      rows: storedRows
        .sort((left, right) => left.metric_key.localeCompare(right.metric_key)
          || new Date(left.bucket_start).getTime() - new Date(right.bucket_start).getTime()
          // A metric's own total sorts before its slices, then slices sort
          // deterministically, so the panel's order does not depend on what the
          // database happened to return.
          || String(left.coordinate_kind || COORDINATE.VERSE_KIND)
            .localeCompare(String(right.coordinate_kind || COORDINATE.VERSE_KIND))
          || String(left.coordinate_key || COORDINATE.ALL_KEY)
            .localeCompare(String(right.coordinate_key || COORDINATE.ALL_KEY), undefined, { numeric: true }))
        .map((row) => serializeRollup(row, vocabulary)),
      ...(resolvedScope === "diagnostics" ? {
        health: buildOperationalHealthDiagnostics({
          rollups: listed.rollups,
          vocabulary,
          window: resolvedWindow,
          now: at,
          coverage: healthCoverage,
          probes: healthProbes,
        }),
      } : {}),
    };
  }

  function resolveEntityValue({ recipeKey, entityKey, rows = [] }) {
    if (!isDeclaredCountableEntity(recipeKey, entityKey)) return notApplicableValue(VALUE_REASON.NO_SUCH_ENTITY);
    const row = rows.find((item) => item?.metricKey === `entity.${entityKey}.count`
      && item?.bucket?.kind === "current"
      // The Verse-wide row, never a slice. A caller asking "how many messages"
      // must not receive one channel's share because it happened to sort first.
      && item?.sliced !== true);
    return row?.values?.value || unavailableValue(VALUE_REASON.NOT_COMPUTED);
  }

  return Object.freeze({ emit, read, refreshCurrentMetrics, pruneNow, resolveEntityValue });
}

export const operationalTelemetryService = makeOperationalTelemetryService();

// Execute the observed operation first. Telemetry runs in a detached microtask,
// so a synchronous throw, rejected promise, or storage failure from the emitter
// cannot replace the operation's return value or original error.
export async function observeWithSafeTelemetry({ operation, eventForResult, emitter, logger = defaultLogger }) {
  let value;
  let operationError = null;
  try {
    value = await operation();
  } catch (error) {
    operationError = error;
  }
  const event = eventForResult({ value, error: operationError });
  void Promise.resolve()
    .then(() => emitter(event))
    .catch((error) => logger.error({ err: error }, "Detached operational telemetry emission failed"));
  if (operationError) throw operationError;
  return value;
}
