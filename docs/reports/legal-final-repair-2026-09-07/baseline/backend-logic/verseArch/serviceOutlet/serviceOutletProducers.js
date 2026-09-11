// COMMAND PANEL V2 — Phase 5a. What sits behind each data class.
//
// A producer answers one question: given a Verse, a time range and a limit,
// what does this class contain? Both classes that ship today read Phase 3's
// `verse_operational_events`, and that is the answer to "is Phase 3's stream a
// tap or THE tap": it is the PRODUCER behind two classes. It is not the hydrant.
// The hydrant is the boundary — class typing, per-class authorization, the
// cursor, honest gaps, the return path and rate — and none of those is a
// property of a table.
//
// TWO THINGS ARE STRIPPED HERE, AND BOTH ARE THE POINT.
//
// 1. RECIPE IDENTITY, always, from every class. "The service does not know what
//    recipe it is drawing from" is the owner's framing and this is where it
//    becomes structural: `recipe_key` and `recipe_instance_id` are not even
//    SELECTed by `listOutletEvents`, so a service cannot branch on recipe even
//    if it wanted to, and Phase 2's isolation property extends to consumers
//    without the consumer having to cooperate.
//
// 2. ACTOR IDENTITY, from any class whose descriptor says
//    `carriesActorIdentity: false`. A service granted `operations` cannot obtain
//    actor coordinates by asking differently, because the projection for that
//    class never emits them.

import { createHash } from "node:crypto";
import {
  DATA_CLASS,
  dataClassDescriptor,
} from "./serviceOutletContract.js";
import { serviceOutletModel } from "./serviceOutletModel.js";
import { operationalTelemetryModel } from "../operationalTelemetry/operationalTelemetryModel.js";

// Phase 3's closed families, split by what they say. `content` (Phase 5b) is
// its own family and its own class: an item's lifecycle is neither a system
// observation about the Verse nor a per-request trace of a member, and a
// service that needs one of the three has no business holding the other two.
export const CLASS_EVENT_FAMILIES = Object.freeze({
  [DATA_CLASS.OPERATIONS]: Object.freeze(["entity", "health"]),
  [DATA_CLASS.ACTIVITY]: Object.freeze(["activity", "command"]),
  [DATA_CLASS.CONTENT]: Object.freeze(["content"]),
});

// PHASE 5c — `rollups` DOES NOT READ THE EVENT STORE.
//
// It is the first class whose producer is a different table, which is what makes
// it the real test of 5a's claim that a class is a registration: the three event
// classes could all have been one query with a different family filter.
//
// A DAY OF SETTLING, AND WHY. A bucket is servable once it is CLOSED, and an
// `hour` bucket closes an hour after it starts while a `day` bucket closes
// twenty-four hours after it starts. One cursor over both grains must therefore
// wait for the widest one — otherwise a service could acknowledge past an hour
// bucket from this afternoon and silently skip the day bucket that began this
// morning and is still open. This class is HISTORY, not a live feed; the panel
// route is the live surface. A day of settling is the price of one cursor over
// two grains, and it is stated rather than discovered.
//
// PHASE 5d — the value is DECLARED on the class descriptor (`settleMs`) and read
// from there, so a consumer deriving "the last complete day" and this producer
// can never disagree about it.
const CLOSED_BUCKET_SETTLE_MS = dataClassDescriptor(DATA_CLASS.ROLLUPS).settleMs;

/**
 * A stable, opaque token for a recipe generation.
 *
 * WHY IT EXISTS. Verse 208 is live proof: it holds two recipe instances
 * (`reader:archived` → `showcase_wall:active`). A `day` bucket spanning a
 * migration holds two rows with the same `metric_key` and `bucket_start` from
 * different instances — and `platform.members.active` exists in BOTH. A consumer
 * summing them double-counts a gauge.
 *
 * WHY IT IS A HASH. The instance id itself is recipe identity, and 5a §G2 made
 * "the service does not know what recipe it is drawing from" structural. A
 * one-way digest distinguishes generations without handing over the coordinate,
 * so a consumer can separate two series and still cannot look either of them up.
 */
function scopeRef(recipeInstanceId) {
  return createHash("sha256").update(String(recipeInstanceId || "")).digest("hex").slice(0, 12);
}

/** One served rollup. Same envelope discipline as everything else: a value is legal only in `ok`. */
export function projectOutletRollup(row) {
  const bucketStart = row.bucket_start;
  return Object.freeze({
    // The position, as milliseconds. A bucket is served WHOLE, so this is the
    // only number an acknowledgement needs and it rides the existing
    // `cursor_seq` column with no change to `planAcknowledgement`.
    seq: new Date(bucketStart).getTime(),
    id: `${bucketStart}:${row.metric_key}:${row.coordinate_kind}:${row.coordinate_key}`,
    class: DATA_CLASS.ROLLUPS,
    occurredAt: bucketStart,
    scopeRef: scopeRef(row.recipe_instance_id),
    metricKey: row.metric_key,
    metricFamily: row.metric_family,
    metricKind: row.metric_kind,
    bucketKind: row.bucket_kind,
    bucketStart,
    // Two fields, never a packed string — a consumer that had to split on a
    // separator would be deriving the coordinate it reasons about.
    coordinateKind: row.coordinate_kind,
    coordinateKey: row.coordinate_key,
    valueState: row.value_state,
    reason: row.value_state === "ok" ? null : (row.reason || "not_computed"),
    aggregate: row.value_state === "ok" ? (row.aggregate || {}) : {},
    sampleCount: Number(row.sample_count || 0),
    firstEventAt: row.first_event_at || null,
    lastEventAt: row.last_event_at || null,
    retainUntil: row.retain_until || null,
  });
}

/**
 * Trim a batch to its last COMPLETE bucket.
 *
 * A position that pointed into a bucket would need a composite cursor with
 * nowhere to live, so a bucket is all-or-nothing. If the FIRST bucket alone
 * exceeds the batch it is served whole and the batch overshoots — bounded by
 * (metric keys × coordinate values) for one bucket, measured at ~250 worst case,
 * and the alternative is a tap that can never advance past a busy hour.
 */
export function trimToCompleteBucket(items, truncated) {
  if (!truncated || items.length === 0) return items;
  const lastStart = items.at(-1).bucketStart;
  const trimmed = items.filter((item) => item.bucketStart !== lastStart);
  return trimmed.length > 0 ? trimmed : items;
}

function safeMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const output = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (typeof value === "string") output[key] = value.slice(0, 240);
    else if (typeof value === "number" && Number.isFinite(value)) output[key] = value;
    else if (typeof value === "boolean") output[key] = value;
  }
  return output;
}

/** One served item. The same shape for every class, so a consumer needs one reader. */
export function projectOutletEvent(row, classKey) {
  const descriptor = dataClassDescriptor(classKey);
  const item = {
    id: String(row.id),
    // PHASE 5b — the position. This is what an acknowledgement names, and it is
    // the producer's own monotonic sequence rather than anything the consumer
    // computes: a service cannot invent a position it was not served.
    seq: row.event_seq == null ? null : Number(row.event_seq),
    class: descriptor.key,
    occurredAt: row.created_at,
    family: row.event_family,
    name: row.event_name,
    targetType: row.target_type,
    targetKey: row.target_key,
    outcome: row.outcome,
    outcomeClass: row.outcome_class,
    value: row.event_value == null ? null : Number(row.event_value),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    metadata: safeMetadata(row.metadata),
  };
  if (descriptor.carriesActorIdentity === true) {
    item.actor = Object.freeze({
      userId: row.actor_user_id == null ? null : Number(row.actor_user_id),
      subaccountId: row.actor_subaccount_id == null ? null : Number(row.actor_subaccount_id),
    });
  }
  return Object.freeze(item);
}

export function createOutletProducers({
  model = serviceOutletModel,
  telemetryModel = operationalTelemetryModel,
} = {}) {
  async function readEvents({ classKey, verseId, from, fromSeq, through, limit }) {
    const families = CLASS_EVENT_FAMILIES[String(classKey)];
    const result = await model.listOutletEvents({
      verseId, families, from, fromSeq, through, limit,
    });
    if (!result.ok) return result;
    return {
      ok: true,
      items: result.events.map((row) => projectOutletEvent(row, classKey)),
      truncated: result.truncated === true,
    };
  }

  async function readRollups({ verseId, from, fromSeq, through, limit }) {
    // `fromSeq` is a bucket's epoch milliseconds, written by the same
    // acknowledgement path every other class uses. Zero is not a position — a
    // tap that has never pulled starts at the replay-window floor, and a coerced
    // zero would mean "replay everything".
    const fromBucketStart = Number.isFinite(Number(fromSeq)) && Number(fromSeq) > 0
      ? new Date(Number(fromSeq)).toISOString()
      : null;
    const settled = new Date(Date.parse(through) - CLOSED_BUCKET_SETTLE_MS).toISOString();
    const result = await telemetryModel.listClosedRollups({
      verseId, from, fromBucketStart, through: settled, limit,
    });
    if (!result.ok) return result;
    const items = result.rollups.map((row) => projectOutletRollup(row));
    return {
      ok: true,
      items: trimToCompleteBucket(items, result.truncated === true),
      truncated: result.truncated === true,
    };
  }

  async function read(params) {
    const classKey = String(params.classKey);
    if (classKey === DATA_CLASS.ROLLUPS) return readRollups(params);
    if (!CLASS_EVENT_FAMILIES[classKey]) return { ok: false, code: "unknown_class" };
    return readEvents(params);
  }

  return Object.freeze({
    read,
    classKeys: Object.freeze([...Object.keys(CLASS_EVENT_FAMILIES), DATA_CLASS.ROLLUPS].sort()),
  });
}

export const outletProducers = createOutletProducers();
