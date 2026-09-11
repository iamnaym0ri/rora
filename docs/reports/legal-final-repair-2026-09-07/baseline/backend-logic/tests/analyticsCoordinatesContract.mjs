#!/usr/bin/env node
// Command Panel V2 — Phase 5c. Analytics coordinates and the `rollups` class.
//
// THE EXIT TEST, AS ASSERTIONS:
//
//   An owner can see a metric sliced by a coordinate that did not exist before,
//   every such row traces to a defined window and retention, a recipe that has
//   no such coordinate declares no surface and no value rather than zero, and a service
//   can pull rollup history reaching further back than ninety days.
//
// THE THIRD CLAUSE IS THE ONE THE BRIEF SAYS IS MOST LIKELY TO BE GOT WRONG
// QUIETLY, so it is asserted from three directions: the declaration, the read,
// and the absence of any source work for a recipe that declares nothing.
//
// FIXTURE DISCIPLINE, inherited from 5a, 5b and Phase 0a. Every registry here is
// the REAL one — the vocabulary comes from `diversityCatalog.cjs` through
// `operationalTelemetryVocabulary`, never from a hand-written list. The
// in-memory store keys rollups by the REAL primary key, coordinate columns
// included; a fixture that omitted them would collapse a slice onto its
// Verse-wide row and pass every assertion below against a store production does
// not have. Shapes only a database can enforce — the extended primary key, the
// coordinate CHECKs, the reserved `all` token — are proven against a real
// PostgreSQL by `analyticsCoordinatesPgProof.mjs` rather than asserted here.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CURRENT_BUCKET_START,
  MAX_COORDINATE_VALUES_PER_METRIC,
  makeOperationalTelemetryService,
} from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import {
  COORDINATE,
  COORDINATE_KEY_PATTERN,
  COORDINATE_KIND_PATTERN,
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
  VERSE_COORDINATE,
  dimensionForHealthSignal,
  dimensionForMetric,
  getRecipeTelemetryVocabulary,
  isDeclaredCoordinate,
  isDeclaredDimension,
  isVerseCoordinate,
  listRecipeMetricDimensions,
  listRecipeTelemetryVocabularies,
  normalizeCoordinate,
} from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import {
  DATA_CLASS,
  DATA_CLASS_DESCRIPTORS,
  DATA_CLASS_KEYS,
  PULL_STATE,
  planAcknowledgement,
  planPull,
} from "../verseArch/serviceOutlet/serviceOutletContract.js";
import {
  CLASS_EVENT_FAMILIES,
  createOutletProducers,
  projectOutletRollup,
  trimToCompleteBucket,
} from "../verseArch/serviceOutlet/serviceOutletProducers.js";
import { CAPABILITY_KEYS } from "../verseArch/authority/verseAuthority.js";
import { stampOperationalCoordinate } from "../verseArch/operationalTelemetry/operationalTelemetryObserver.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };
const NOW = new Date("2026-08-20T12:00:00.000Z");
const INSTANCE = "22222222-2222-4222-8222-222222222222";
const VERSE = 900;

// ─── The in-memory telemetry store ──────────────────────────────────────────
// Keyed by the REAL primary key. See the fixture note in the header.

function memoryModel() {
  const state = { events: [], rollups: new Map(), deletes: [], failRollupRead: false };
  const key = (row) => [
    row.verse_id, row.recipe_instance_id, row.metric_key, row.bucket_kind, row.bucket_start,
    row.coordinate_kind ?? COORDINATE.VERSE_KIND, row.coordinate_key ?? COORDINATE.ALL_KEY,
  ].join("|");
  const store = (row) => {
    const stored = {
      created_at: NOW.toISOString(),
      coordinate_kind: COORDINATE.VERSE_KIND,
      coordinate_key: COORDINATE.ALL_KEY,
      ...row,
    };
    state.rollups.set(key(stored), stored);
    return stored;
  };
  let seq = 0;
  const insertOne = (row) => {
    seq += 1;
    const stored = { id: `event-${seq}`, event_seq: seq, ...row, created_at: row.created_at || NOW.toISOString() };
    state.events.push(stored);
    return stored;
  };
  return {
    state,
    async insertOperationalEvent(row) { return { ok: true, duplicate: false, event: insertOne(row) }; },
    async insertOperationalEvents(rows) { return { ok: true, events: rows.map(insertOne) }; },
    async listOperationalEvents({ verseId, recipeInstanceId, eventName, targetType, targetKey, from, to }) {
      const fromMs = new Date(from).getTime();
      const toMs = new Date(to).getTime();
      return {
        ok: true,
        truncated: false,
        events: state.events.filter((event) => (
          Number(event.verse_id) === Number(verseId)
          && event.recipe_instance_id === recipeInstanceId
          && event.event_name === eventName
          && (!targetType || event.target_type === targetType)
          && (!targetKey || event.target_key === targetKey)
          && new Date(event.created_at).getTime() >= fromMs
          && new Date(event.created_at).getTime() < toMs
        )),
      };
    },
    async upsertOperationalRollup(row) { return { ok: true, rollup: store(row) }; },
    async upsertOperationalRollups(rows) { return { ok: true, rollups: rows.map(store) }; },
    async listOperationalRollups({ verseId, recipeInstanceId, metricFamilies = [] }) {
      if (state.failRollupRead) return { ok: false, code: "FORCED" };
      return {
        ok: true,
        truncated: false,
        rollups: [...state.rollups.values()].filter((row) => (
          Number(row.verse_id) === Number(verseId) && row.recipe_instance_id === recipeInstanceId
          && (metricFamilies.length === 0 || metricFamilies.includes(row.metric_family))
        )),
      };
    },
    async deleteStaleCoordinateRollups({ verseId, recipeInstanceId, metricKey, coordinateKind, keepKeys, bucketKind }) {
      state.deletes.push({ metricKey, coordinateKind, keepKeys: [...keepKeys], bucketKind });
      let deleted = 0;
      for (const [id, row] of [...state.rollups]) {
        if (Number(row.verse_id) !== Number(verseId)) continue;
        if (row.recipe_instance_id !== recipeInstanceId) continue;
        if (row.metric_key !== metricKey) continue;
        if (row.bucket_kind !== bucketKind) continue;
        if (row.coordinate_kind !== coordinateKind) continue;
        if (keepKeys.includes(row.coordinate_key)) continue;
        state.rollups.delete(id);
        deleted += 1;
      }
      return { ok: true, deleted };
    },
    async listClosedRollups({ verseId, from, fromBucketStart, through, limit }) {
      const rows = [...state.rollups.values()]
        .filter((row) => Number(row.verse_id) === Number(verseId)
          && row.bucket_kind !== "current"
          && new Date(row.bucket_start).getTime() < new Date(through).getTime()
          && (!from || new Date(row.bucket_start).getTime() >= new Date(from).getTime())
          && (!fromBucketStart || new Date(row.bucket_start).getTime() > new Date(fromBucketStart).getTime()))
        .sort((a, b) => new Date(a.bucket_start) - new Date(b.bucket_start)
          || a.metric_key.localeCompare(b.metric_key)
          || a.coordinate_kind.localeCompare(b.coordinate_kind)
          || a.coordinate_key.localeCompare(b.coordinate_key));
      return { ok: true, rollups: rows.slice(0, limit), truncated: rows.length > limit };
    },
    async pruneOperationalRetention() { return { ok: true, eventsDeleted: 0, rollupsDeleted: 0 }; },
  };
}

/** A metric source that slices, shaped exactly like the real one's output. */
function slicedSourceReader({ messageSlices = null, membersOnly = false } = {}) {
  return async () => {
    const rows = [
      {
        metricKey: "platform.members.active", family: "platform", kind: "gauge",
        label: "Active members", envelope: { state: "ok", value: 4 },
      },
    ];
    if (membersOnly) return rows;
    const messages = {
      metricKey: "entity.messages.count", family: "entity", kind: "gauge",
      label: "Messages", entityKey: "messages", envelope: { state: "ok", value: 42 },
    };
    rows.unshift(messageSlices
      ? { ...messages, sliceDimension: "channel", slices: messageSlices }
      : messages);
    return rows;
  };
}

function serviceFor(model, sourceReader) {
  return makeOperationalTelemetryService({
    model, logger: silentLogger, sourceReader, clock: () => NOW,
  });
}

const CHANNEL_HUB = { verseId: VERSE, recipeKey: "channel_hub", recipeInstanceId: INSTANCE };
const READER = { verseId: VERSE, recipeKey: "reader", recipeInstanceId: INSTANCE };

process.stdout.write("\n");

// ═══ 1. THE DECLARATION ═════════════════════════════════════════════════════

await test("[declaration] the dimension comes from the catalog, and only one recipe declares one", () => {
  const declaring = listRecipeTelemetryVocabularies()
    .filter((vocabulary) => vocabulary.metricDimensions.length > 0)
    .map((vocabulary) => vocabulary.recipeKey);
  assert.deepEqual(declaring, ["channel_hub"],
    "scope is `channel` only; the other six recipes declare nothing and must omit that breakdown");

  const [channel] = listRecipeMetricDimensions("channel_hub");
  assert.equal(channel.key, "channel");
  assert.equal(channel.label, "Channel");
  // Measured in §A5: five of channel_hub's twenty-one metric keys have a source
  // that actually varies by channel.
  assert.deepEqual([...channel.appliesTo], [
    "entity.messages.count",
    "health.message-writes",
    "platform.access_requests.pending",
    "platform.access_requests.total",
    "platform.pins.total",
  ]);
});

await test("[declaration] the metrics that must NOT slice are absent, each for its own reason", () => {
  // A per-channel `entity.channels.count` is the constant 1. A per-channel
  // `health.channel-reads` attributes a service outage to whichever channel a
  // member happened to open. A per-channel `activity.requests` is the closest
  // this design could come to slicing by person, which §0.3 forbids. And every
  // platform/moderation gauge is Verse-scoped by definition — a per-channel
  // `platform.members.active` is the same number written N times.
  for (const metricKey of [
    "entity.channels.count", "entity.rooms.count",
    "health.channel-reads", "health.realtime-dependencies",
    "activity.requests", "command.results",
    "platform.members.active", "platform.posts.total", "platform.rooms.active",
    "platform.activity.last_at", "moderation.reports.open", "moderation.reports.actionable",
  ]) {
    assert.equal(dimensionForMetric("channel_hub", metricKey), null, `${metricKey} must not slice`);
  }
});

await test("[declaration] a recipe with no channels declares no dimension, for every metric", () => {
  for (const recipeKey of ["reader", "showcase_wall", "hearth", "open_hours", "discovery_loop", "collection_atlas"]) {
    assert.equal(isDeclaredDimension(recipeKey, "channel"), false);
    const vocabulary = getRecipeTelemetryVocabulary(recipeKey);
    for (const entity of vocabulary.countableEntities) {
      assert.equal(dimensionForMetric(recipeKey, `entity.${entity.key}.count`), null);
    }
    for (const signal of vocabulary.healthSignals) {
      assert.equal(dimensionForHealthSignal(recipeKey, signal.key), null);
    }
  }
});

await test("[declaration] a malformed or reserved dimension fails at import, not at the first write", () => {
  // The declaration validator runs when the vocabulary is built. Proven through
  // the exported patterns it enforces, because the catalog itself is valid and
  // an invalid one cannot be loaded to be observed.
  assert.equal(COORDINATE_KIND_PATTERN.test("channel"), true);
  assert.equal(COORDINATE_KIND_PATTERN.test("Channel Hub"), false);
  assert.equal(COORDINATE_KIND_PATTERN.test("channel-x"), false, "a hyphen is not a dimension name");
  assert.equal(COORDINATE_KEY_PATTERN.test("35"), true);
  assert.equal(COORDINATE_KEY_PATTERN.test("none"), true);
  assert.equal(COORDINATE_KEY_PATTERN.test("#general"), false, "a channel NAME is not a coordinate key");
  assert.equal(COORDINATE_KEY_PATTERN.test(""), false);
});

// ═══ 2. THE SENTINELS ═══════════════════════════════════════════════════════

await test("[sentinel] no coordinate and 'the whole Verse' are the SAME row", () => {
  assert.deepEqual(normalizeCoordinate(undefined), VERSE_COORDINATE);
  assert.deepEqual(normalizeCoordinate({}), VERSE_COORDINATE);
  assert.deepEqual(normalizeCoordinate({ coordinateKind: "verse", coordinateKey: "all" }), VERSE_COORDINATE);
  assert.equal(isVerseCoordinate(VERSE_COORDINATE), true);
  // Storing a separate ('channel','all') would be a second copy of the same
  // number that can disagree with it, and reconciling two totals is a support
  // ticket nobody can answer.
  assert.deepEqual(normalizeCoordinate({ coordinateKind: "channel", coordinateKey: "all" }), VERSE_COORDINATE);
});

await test("[sentinel] a malformed or half-written coordinate degrades to the whole Verse", () => {
  // A WRONG SLICE IS WORSE THAN A MISSING ONE. Everything here keeps the
  // Verse-wide truth, which is what the panel renders today.
  assert.deepEqual(normalizeCoordinate({ coordinateKind: "channel" }), VERSE_COORDINATE);
  assert.deepEqual(normalizeCoordinate({ coordinateKey: "35" }), VERSE_COORDINATE);
  assert.deepEqual(normalizeCoordinate({ coordinateKind: "Channel", coordinateKey: "35" }), VERSE_COORDINATE);
  assert.deepEqual(normalizeCoordinate({ coordinateKind: "channel", coordinateKey: "#general" }), VERSE_COORDINATE);
});

await test("[sentinel] 'none' is a real value of a real dimension, not an error", () => {
  const none = normalizeCoordinate({ coordinateKind: "channel", coordinateKey: COORDINATE.NONE_KEY });
  assert.equal(none.coordinateKind, "channel");
  assert.equal(none.coordinateKey, "none");
  assert.equal(isVerseCoordinate(none), false, "'not in any channel' is not 'the whole Verse'");
  assert.equal(isDeclaredCoordinate("channel_hub", "entity.messages.count", none), true);
});

await test("[sentinel] a coordinate is only declared for the metric that declared it", () => {
  const channel = { coordinateKind: "channel", coordinateKey: "35" };
  assert.equal(isDeclaredCoordinate("channel_hub", "entity.messages.count", channel), true);
  assert.equal(isDeclaredCoordinate("channel_hub", "platform.members.active", channel), false);
  assert.equal(isDeclaredCoordinate("reader", "entity.works.count", channel), false);
  const room = { coordinateKind: "room", coordinateKey: "8" };
  assert.equal(isDeclaredCoordinate("channel_hub", "entity.messages.count", room), false,
    "an undeclared dimension is refused even on a metric that slices");
});

// ═══ 3. THE COUNTER — IT PARTITIONS ═════════════════════════════════════════

await test("[counter] a sliced hourly counter partitions the hour it already read", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader());
  const emit = (channelId) => service.emit({
    ...CHANNEL_HUB,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "message-writes",
    outcome: "succeeded",
    actorUserId: 41,
    metadata: channelId == null ? {} : { coordinate_kind: "channel", coordinate_key: String(channelId) },
  });

  await emit(35);
  await emit(35);
  await emit(70);
  await emit(null); // a send with no resolved channel

  const rows = [...model.state.rollups.values()].filter((row) => row.metric_key === "health.message-writes");
  const whole = rows.find((row) => row.coordinate_kind === "verse");
  const byChannel = new Map(rows.filter((row) => row.coordinate_kind === "channel")
    .map((row) => [row.coordinate_key, row]));

  assert.equal(whole.aggregate.events, 4, "the Verse-wide total counts everything");
  assert.equal(byChannel.get("35").aggregate.events, 2);
  assert.equal(byChannel.get("70").aggregate.events, 1);
  assert.equal(byChannel.get("none").aggregate.events, 1, "the unassigned send is NAMED, not dropped");

  // THE SLICES SUM TO THE WHOLE. Measured: 60% of live chat messages carry a
  // room and no channel, so without `none` this arithmetic visibly fails.
  const summed = [...byChannel.values()].reduce((total, row) => total + row.aggregate.events, 0);
  assert.equal(summed, whole.aggregate.events);

  // AND IT DID NOT MULTIPLY. One unsliced row plus one row per channel WITH
  // TRAFFIC — three, not one per channel that exists.
  assert.equal(rows.length, 4);
});

await test("[counter] unique actors are per hour and per slice, and are still not summable", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader());
  const emit = (channelId, actorUserId) => service.emit({
    ...CHANNEL_HUB,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "message-writes",
    outcome: "succeeded",
    actorUserId,
    metadata: { coordinate_kind: "channel", coordinate_key: String(channelId) },
  });
  await emit(35, 41);
  await emit(70, 41); // the SAME person, in a second channel
  await emit(70, 42);

  const rows = [...model.state.rollups.values()].filter((row) => row.metric_key === "health.message-writes");
  const whole = rows.find((row) => row.coordinate_kind === "verse");
  const c35 = rows.find((row) => row.coordinate_key === "35");
  const c70 = rows.find((row) => row.coordinate_key === "70");

  assert.equal(whole.aggregate.unique_actors, 2, "two distinct people in the Verse this hour");
  assert.equal(c35.aggregate.unique_actors, 1);
  assert.equal(c70.aggregate.unique_actors, 2);
  // 1 + 2 = 3 ≠ 2. Distinct actors do not add across slices any more than they
  // add across hours, and Phase 3's constraint is unchanged by a finer grain.
  assert.notEqual(c35.aggregate.unique_actors + c70.aggregate.unique_actors, whole.aggregate.unique_actors);
});

await test("[counter] an undeclared coordinate is dropped and the observation still lands", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader());
  // `channel-reads` deliberately declares no dimension: a degraded read is a
  // property of the service, not of the channel that was being read.
  const result = await service.emit({
    ...CHANNEL_HUB,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_READ,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "channel-reads",
    outcome: "succeeded",
    metadata: { coordinate_kind: "channel", coordinate_key: "35" },
  });
  assert.equal(result.recorded, true, "the health observation is NOT rejected over a slicing detail");
  const event = model.state.events.at(-1);
  assert.equal(event.metadata.coordinate_kind, undefined, "the coordinate was dropped before storage");
  const rows = [...model.state.rollups.values()].filter((row) => row.metric_key === "health.channel-reads");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].coordinate_kind, "verse");
});

// ═══ 4. THE GAUGE — IT MULTIPLIES, AND IT IS BOUNDED ════════════════════════

await test("[gauge] a sliced gauge writes the whole and every value, including silent ones", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader({
    messageSlices: [
      { coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } },
      { coordinateKey: "70", label: "random", envelope: { state: "ok", value: 0 } },
      { coordinateKey: "none", label: "Not in a channel", envelope: { state: "ok", value: 26 } },
    ],
  }));
  await service.refreshCurrentMetrics(CHANNEL_HUB);

  const current = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current");
  assert.equal(current.length, 4, "the Verse-wide row plus one per coordinate value");
  const byKey = new Map(current.map((row) => [row.coordinate_key, row]));
  assert.equal(byKey.get("all").aggregate.value, 42);
  assert.equal(byKey.get("70").aggregate.value, 0,
    "a real, empty channel is a SUCCESSFUL ZERO — the absence of a row would mean something else");
  // 16 + 0 + 26 = 42.
  assert.equal(
    ["35", "70", "none"].reduce((sum, key) => sum + byKey.get(key).aggregate.value, 0),
    byKey.get("all").aggregate.value,
  );

  // A metric that declares no dimension gets exactly one row, as before.
  const members = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "platform.members.active" && row.bucket_kind === "current");
  assert.equal(members.length, 1);
  assert.equal(members[0].coordinate_kind, "verse");
});

await test("[gauge] NO per-slice evidence event is written", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader({
    messageSlices: [
      { coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } },
      { coordinateKey: "70", label: "random", envelope: { state: "ok", value: 0 } },
    ],
  }));
  await service.refreshCurrentMetrics(CHANNEL_HUB);
  const snapshots = model.state.events.filter((event) => event.event_name === OPERATIONAL_EVENT_NAME.ENTITY_SNAPSHOT);
  // One per METRIC, not one per slice. A snapshot fires on every analytics read
  // and five seconds after every mutation; per-slice evidence would make
  // never-folded rows the dominant term in the EVENT table.
  assert.equal(snapshots.length, 2);
});

await test("[gauge] the snapshot writes a SET: a coordinate that disappears is removed", async () => {
  const model = memoryModel();
  const two = [
    { coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } },
    { coordinateKey: "70", label: "random", envelope: { state: "ok", value: 4 } },
  ];
  await serviceFor(model, slicedSourceReader({ messageSlices: two })).refreshCurrentMetrics(CHANNEL_HUB);
  assert.equal([...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current").length, 3);

  // Channel 70 is archived, so the next read no longer sees it.
  await serviceFor(model, slicedSourceReader({ messageSlices: [two[0]] })).refreshCurrentMetrics(CHANNEL_HUB);
  const current = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current");
  assert.deepEqual(current.map((row) => row.coordinate_key).sort(), ["35", "all"]);

  // THE RETENTION HOLE THIS CLOSES: a `current` row is CHECK-bound to
  // `retain_until IS NULL`, so no prune could ever have removed it. Phase 3 was
  // safe because its current rows are a fixed declared vocabulary; a
  // coordinate's values are live data.
  assert.equal(model.state.deletes.at(-1).bucketKind, "current");
  assert.deepEqual(model.state.deletes.at(-1).keepKeys, ["35"]);
});

await test("[gauge] the LAST coordinate disappearing removes its row too", async () => {
  // The hole one level in from the one §F3 closes. A Verse that archives its
  // last channel produces an EMPTY slice set, and treating that as "nothing to
  // do" would leave the departed channel's `current` row on screen forever —
  // which is the same defect the replace-set exists to prevent, reached by a
  // different path.
  const model = memoryModel();
  await serviceFor(model, slicedSourceReader({
    messageSlices: [{ coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } }],
  })).refreshCurrentMetrics(CHANNEL_HUB);
  assert.equal([...model.state.rollups.values()]
    .filter((row) => row.bucket_kind === "current" && row.coordinate_kind === "channel").length, 1);

  // Every channel is gone, so the source offers no slices at all.
  await serviceFor(model, slicedSourceReader()).refreshCurrentMetrics(CHANNEL_HUB);
  assert.equal([...model.state.rollups.values()]
    .filter((row) => row.bucket_kind === "current" && row.coordinate_kind === "channel").length, 0);
  assert.deepEqual(model.state.deletes.at(-1).keepKeys, [],
    "an empty keep-set means 'this dimension has no values', not 'skip the cleanup'");

  // …and the Verse-wide row is untouched by any of it.
  const whole = [...model.state.rollups.values()]
    .find((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current"
      && row.coordinate_kind === "verse");
  assert.equal(whole.aggregate.value, 42);
});

await test("[gauge] a metric whose own read FAILED keeps its slices rather than guessing", async () => {
  // Deleting the breakdown of a number nobody could read is a guess in the
  // destructive direction. The slices go stale, visibly, next to a total that
  // says `unavailable`.
  const model = memoryModel();
  await serviceFor(model, slicedSourceReader({
    messageSlices: [{ coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } }],
  })).refreshCurrentMetrics(CHANNEL_HUB);

  await serviceFor(model, async () => [{
    metricKey: "entity.messages.count", family: "entity", kind: "gauge", label: "Messages",
    entityKey: "messages", envelope: { state: "unavailable", reason: "read_failed" },
  }]).refreshCurrentMetrics(CHANNEL_HUB);

  assert.equal([...model.state.rollups.values()]
    .filter((row) => row.bucket_kind === "current" && row.coordinate_kind === "channel").length, 1,
    "the slice survives a failed read of its own metric");
  assert.equal(model.state.deletes.length, 1, "no replace-set ran on the failed read");
});

await test("[gauge] slices are refused when the source and the declaration disagree", async () => {
  const model = memoryModel();
  const service = serviceFor(model, async () => [{
    metricKey: "entity.messages.count", family: "entity", kind: "gauge", label: "Messages",
    entityKey: "messages", envelope: { state: "ok", value: 42 },
    sliceDimension: "room", // the source grouped by ROOM; the catalog declares CHANNEL
    slices: [{ coordinateKey: "8", envelope: { state: "ok", value: 42 } }],
  }]);
  await service.refreshCurrentMetrics(CHANNEL_HUB);
  const rows = [...model.state.rollups.values()].filter((row) => row.bucket_kind === "current");
  assert.equal(rows.length, 1, "only the Verse-wide row");
  assert.equal(rows[0].coordinate_kind, "verse",
    "real numbers must never be stored under a coordinate they are not a breakdown of");
});

await test("[gauge] an unbounded dimension cannot be introduced by accident", async () => {
  const model = memoryModel();
  const slices = Array.from({ length: MAX_COORDINATE_VALUES_PER_METRIC + 1 }, (_, index) => ({
    coordinateKey: String(index + 1), envelope: { state: "ok", value: 1 },
  }));
  await serviceFor(model, slicedSourceReader({ messageSlices: slices })).refreshCurrentMetrics(CHANNEL_HUB);
  const rows = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current");
  // No partial set. The Verse-wide answer survives; only the grain is refused.
  assert.equal(rows.length, 1);
  assert.equal(rows[0].coordinate_kind, "verse");
});

// ═══ 5. RETENTION ══════════════════════════════════════════════════════════

await test("[retention] a slice is retained for the shorter of its grain and 400 days", async () => {
  const model = memoryModel();
  await serviceFor(model, slicedSourceReader({
    messageSlices: [{ coordinateKey: "35", envelope: { state: "ok", value: 16 } }],
  })).refreshCurrentMetrics(CHANNEL_HUB);

  const day = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "day");
  const whole = day.find((row) => row.coordinate_kind === "verse");
  const slice = day.find((row) => row.coordinate_key === "35");
  const days = (row) => Math.round(
    (Date.parse(row.retain_until) - Date.parse(row.bucket_start)) / 86_400_000,
  );
  assert.equal(days(whole), 1095, "the Verse-wide daily row is unchanged");
  assert.equal(days(slice), 400, "the slice is capped, which removes 63% of the largest term in the design");

  // A `current` row of either kind has no expiry, exactly as Phase 3 requires.
  const current = [...model.state.rollups.values()]
    .filter((row) => row.metric_key === "entity.messages.count" && row.bucket_kind === "current");
  for (const row of current) assert.equal(row.retain_until, null);
});

await test("[retention] at hour grain the rule changes nothing, because 400 is already the hourly number", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader());
  await service.emit({
    ...CHANNEL_HUB,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "message-writes",
    outcome: "succeeded",
    metadata: { coordinate_kind: "channel", coordinate_key: "35" },
  });
  const rows = [...model.state.rollups.values()].filter((row) => row.metric_key === "health.message-writes");
  const days = (row) => Math.round((Date.parse(row.retain_until) - Date.parse(row.bucket_start)) / 86_400_000);
  for (const row of rows) assert.equal(days(row), 400);
});

// ═══ 6. THE READ, AND UNDECLARED DIMENSIONS ════════════════════════════════

await test("[read] a recipe with no channels reports NO dimension — the exit test's third clause", async () => {
  const model = memoryModel();
  const output = await serviceFor(model, slicedSourceReader({ membersOnly: true })).read({
    ...READER, scope: "analytics", window: "7d",
  });
  assert.equal(output.available, true);
  assert.deepEqual(output.dimensions, [],
    "an empty dimension list tells a shared renderer not to create a channel surface");
  // AND NOT ZERO. There is no per-channel row of any kind for it to render as 0.
  assert.equal(output.rows.some((row) => row.sliced === true), false);
});

await test("[read] a recipe WITH channels reports the dimension, its label, and its value labels", async () => {
  const model = memoryModel();
  const output = await serviceFor(model, slicedSourceReader({
    messageSlices: [
      { coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } },
      { coordinateKey: "none", label: "Not in a channel", envelope: { state: "ok", value: 26 } },
    ],
  })).read({ ...CHANNEL_HUB, scope: "analytics", window: "7d" });

  assert.equal(output.dimensions.length, 1);
  const [dimension] = output.dimensions;
  assert.equal(dimension.key, "channel");
  assert.equal(dimension.label, "Channel");
  // THE LABEL TRAVELS AS DATA. A panel resolving "35" to "general" itself would
  // be a recipe lookup inside a shared surface.
  assert.equal(dimension.values["35"], "general");
  assert.equal(dimension.values.none, "Not in a channel");
});

await test("[read] every sliced row traces to a coordinate, a window and a retention", async () => {
  const model = memoryModel();
  const output = await serviceFor(model, slicedSourceReader({
    messageSlices: [{ coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } }],
  })).read({ ...CHANNEL_HUB, scope: "analytics", window: "7d" });

  assert.deepEqual(output.retention, { eventsDays: 90, hourlyDays: 400, dailyDays: 1095, slicedDays: 400 });
  for (const row of output.rows) {
    assert.ok(row.coordinate, "every row carries a coordinate, sliced or not");
    assert.equal(typeof row.coordinate.kind, "string");
    assert.equal(typeof row.coordinate.key, "string");
    assert.equal(row.sliced, row.coordinate.kind !== "verse");
    assert.ok(row.bucket.kind);
  }
  const slice = output.rows.find((row) => row.sliced === true && row.bucket.kind === "day");
  assert.ok(slice, "the sliced daily row is present");
  assert.ok(slice.retainUntil, "…and it names its own retention, which is shorter than the whole's");
});

await test("[read] a slice never satisfies the expectation for its metric's Verse-wide row", async () => {
  // `expectedMetrics` enumerates the DECLARED vocabulary so a missing row is
  // `unavailable`/`not_computed` rather than absent. A slice is not part of that
  // vocabulary — which channels exist is live data — so letting one satisfy the
  // expectation would hide a genuinely uncomputed Verse-wide value.
  const model = memoryModel();
  model.state.rollups.set("x", {
    verse_id: VERSE, recipe_key: "channel_hub", recipe_instance_id: INSTANCE,
    metric_family: "moderation", metric_key: "moderation.reports.open", metric_kind: "gauge",
    bucket_kind: "current", bucket_start: CURRENT_BUCKET_START,
    value_state: "ok", reason: null, aggregate: { value: 3 }, sample_count: 1,
    retain_until: null, coordinate_kind: "channel", coordinate_key: "35",
  });
  const output = await serviceFor(model, slicedSourceReader({ membersOnly: true })).read({
    ...CHANNEL_HUB, scope: "analytics", window: "7d",
  });
  const whole = output.rows.find((row) => row.metricKey === "moderation.reports.open"
    && row.bucket.kind === "current" && row.sliced !== true);
  assert.ok(whole);
  assert.equal(whole.values.value.state, "unavailable");
  assert.equal(whole.values.value.value, undefined, "no plausible zero, and no borrowed slice value");
});

await test("[read] a caller asking for an entity count is never handed one channel's share", async () => {
  const model = memoryModel();
  const service = serviceFor(model, slicedSourceReader({
    messageSlices: [{ coordinateKey: "35", label: "general", envelope: { state: "ok", value: 16 } }],
  }));
  const output = await service.read({ ...CHANNEL_HUB, scope: "analytics", window: "7d" });
  const value = service.resolveEntityValue({
    recipeKey: "channel_hub", entityKey: "messages", rows: output.rows,
  });
  assert.deepEqual(value, { state: "ok", value: 42 }, "the Verse-wide total, not the slice that sorts first");

  // …and a recipe that does not declare the entity is still not_applicable.
  assert.equal(
    service.resolveEntityValue({ recipeKey: "reader", entityKey: "messages", rows: output.rows }).state,
    "not_applicable",
  );
});

// ═══ 7. THE EMITTER STAMP ══════════════════════════════════════════════════

await test("[emitter] the coordinate is stamped by the route, never read from the request", () => {
  const req = {};
  stampOperationalCoordinate(req, { coordinateKind: "channel", coordinateKey: "35" });
  assert.deepEqual(req.operationalCoordinate, { coordinateKind: "channel", coordinateKey: "35" });

  // The unsliced coordinate is what an unstamped request already means, so
  // stamping it would only create a second way to say nothing.
  const plain = {};
  stampOperationalCoordinate(plain, VERSE_COORDINATE);
  assert.equal(plain.operationalCoordinate, undefined);

  // Never throws, on anything.
  assert.doesNotThrow(() => stampOperationalCoordinate(null, { coordinateKind: "channel", coordinateKey: "1" }));
  assert.doesNotThrow(() => stampOperationalCoordinate(Object.freeze({}), { coordinateKind: "channel", coordinateKey: "1" }));
});

await test("[emitter] the Channel Hub writer stamps the RESOLVED channel, not the requested one", () => {
  const source = readFileSync(resolve(ROOT, "backend-logic/verseArch/verseService.js"), "utf8");
  assert.ok(source.includes("stampOperationalCoordinate(req, { coordinateKind: \"channel\", coordinateKey: String(resolvedChannelId) })"),
    "the stamp must name resolvedChannelId");
  assert.ok(!source.includes("coordinateKey: String(channelKey)"),
    "the REQUESTED key must never be stamped — `routing` returns requested and resolved separately because they can differ");

  // And the observer must not reach into the request body for one.
  const observer = readFileSync(
    resolve(ROOT, "backend-logic/verseArch/operationalTelemetry/operationalTelemetryObserver.js"), "utf8");
  assert.ok(!/req\.body\??\.\s*channel/i.test(observer),
    "a response observer never sees the row that was written");
});

// ═══ 8. THE `rollups` CLASS ════════════════════════════════════════════════

await test("[class] rollups is a registration with NO migration and NO event family", () => {
  const descriptor = DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS];
  assert.ok(descriptor);
  assert.deepEqual(DATA_CLASS_KEYS, ["activity", "content", "operations", "rollups"]);
  assert.ok(!Object.hasOwn(CLASS_EVENT_FAMILIES, DATA_CLASS.ROLLUPS),
    "its producer is a different TABLE — the first real test of 5a's claim that a class is a registration");
});

await test("[class] it reaches further back than ninety days — the exit test's fourth clause", () => {
  const rollups = DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS];
  const events = DATA_CLASS_DESCRIPTORS[DATA_CLASS.OPERATIONS];
  assert.ok(rollups.replayWindowMs > events.replayWindowMs);
  assert.equal(rollups.replayWindowMs / 86_400_000, 400);
  assert.equal(events.replayWindowMs / 86_400_000, 90);
  // A class may never promise more than its producer retains. This one serves
  // both `hour` (400 days) and `day` (1,095), so it may promise only the shorter.
  assert.equal(rollups.replayWindowMs / 86_400_000, 400);
});

await test("[class] a rollup carries NO actor, because an aggregate has none to strip", () => {
  assert.equal(DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS].carriesActorIdentity, false);
  const item = projectOutletRollup({
    verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "health.message-writes",
    metric_family: "health", metric_kind: "counter", bucket_kind: "hour",
    bucket_start: "2026-08-19T10:00:00.000Z", value_state: "ok", reason: null,
    aggregate: { events: 3, unique_actors: 2 }, sample_count: 3,
    coordinate_kind: "channel", coordinate_key: "35",
  });
  assert.equal(Object.hasOwn(item, "actor"), false, "not a null — the property is ABSENT");
  // `unique_actors` is a COUNT. It says how many distinct people, never which.
  assert.equal(item.aggregate.unique_actors, 2);
});

await test("[class] a served rollup carries no recipe identity, only an opaque generation", () => {
  const item = projectOutletRollup({
    verse_id: VERSE, recipe_key: "channel_hub", recipe_instance_id: INSTANCE,
    metric_key: "entity.messages.count", metric_family: "entity", metric_kind: "gauge",
    bucket_kind: "day", bucket_start: "2026-08-19T00:00:00.000Z",
    value_state: "ok", reason: null, aggregate: { value: 42 }, sample_count: 1,
    coordinate_kind: "verse", coordinate_key: "all",
  });
  const serialized = JSON.stringify(item);
  assert.ok(!serialized.includes("channel_hub"), "no recipe key");
  assert.ok(!serialized.includes(INSTANCE), "no recipe instance id");
  assert.equal(item.scopeRef.length, 12);
  assert.match(item.scopeRef, /^[0-9a-f]{12}$/);

  // Verse 208 is live proof this is needed: two instances, and a day bucket
  // spanning the migration holds two rows with the same metric_key.
  const other = projectOutletRollup({
    verse_id: VERSE, recipe_instance_id: "33333333-3333-4333-8333-333333333333",
    metric_key: "entity.messages.count", metric_family: "entity", metric_kind: "gauge",
    bucket_kind: "day", bucket_start: "2026-08-19T00:00:00.000Z",
    value_state: "ok", reason: null, aggregate: { value: 7 }, sample_count: 1,
    coordinate_kind: "verse", coordinate_key: "all",
  });
  assert.notEqual(item.scopeRef, other.scopeRef, "two generations are distinguishable");
});

await test("[class] a served rollup carries its coordinate as two fields", () => {
  const item = projectOutletRollup({
    verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "entity.messages.count",
    metric_family: "entity", metric_kind: "gauge", bucket_kind: "day",
    bucket_start: "2026-08-19T00:00:00.000Z", value_state: "ok", reason: null,
    aggregate: { value: 16 }, sample_count: 1,
    coordinate_kind: "channel", coordinate_key: "35",
  });
  assert.equal(item.coordinateKind, "channel");
  assert.equal(item.coordinateKey, "35");
  assert.ok(!item.id.startsWith("channel:35"), "the id is not the coordinate");
});

await test("[class] a non-ok rollup is served with a reason and NO value", () => {
  const item = projectOutletRollup({
    verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "entity.messages.count",
    metric_family: "entity", metric_kind: "gauge", bucket_kind: "day",
    bucket_start: "2026-08-19T00:00:00.000Z", value_state: "unavailable", reason: "read_failed",
    aggregate: {}, sample_count: 0, coordinate_kind: "verse", coordinate_key: "all",
  });
  assert.equal(item.valueState, "unavailable");
  assert.equal(item.reason, "read_failed");
  assert.deepEqual(item.aggregate, {}, "no plausible value survives a failed read");
});

await test("[class] only CLOSED buckets are served, and never a `current` row", async () => {
  const model = memoryModel();
  const add = (bucketKind, bucketStart) => model.state.rollups.set(`${bucketKind}${bucketStart}`, {
    verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "entity.messages.count",
    metric_family: "entity", metric_kind: "gauge", bucket_kind: bucketKind, bucket_start: bucketStart,
    value_state: "ok", reason: null, aggregate: { value: 1 }, sample_count: 1,
    coordinate_kind: "verse", coordinate_key: "all",
  });
  add("current", CURRENT_BUCKET_START);
  add("hour", "2026-08-15T10:00:00.000Z");
  add("day", "2026-08-15T00:00:00.000Z");
  add("hour", NOW.toISOString()); // the open hour

  const producers = createOutletProducers({ telemetryModel: model });
  const result = await producers.read({
    classKey: DATA_CLASS.ROLLUPS,
    verseId: VERSE,
    from: new Date(NOW.getTime() - 400 * 86_400_000).toISOString(),
    fromSeq: null,
    through: NOW.toISOString(),
    limit: 100,
  });
  assert.equal(result.ok, true);
  const kinds = result.items.map((item) => item.bucketKind);
  assert.ok(!kinds.includes("current"), "a current row is never final, so it is never served");
  assert.equal(result.items.length, 2, "the open hour is held back by the settling delay too");
  assert.deepEqual(result.items.map((item) => item.bucketStart).sort(),
    ["2026-08-15T00:00:00.000Z", "2026-08-15T10:00:00.000Z"]);
});

await test("[class] the position is a bucket, and it rides the existing cursor unchanged", async () => {
  const descriptor = DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS];
  assert.equal(descriptor.positionKind, "bucket");

  const item = projectOutletRollup({
    verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "entity.messages.count",
    metric_family: "entity", metric_kind: "gauge", bucket_kind: "day",
    bucket_start: "2026-08-15T00:00:00.000Z", value_state: "ok", reason: null,
    aggregate: { value: 1 }, sample_count: 1, coordinate_kind: "verse", coordinate_key: "all",
  });
  assert.equal(item.seq, Date.parse("2026-08-15T00:00:00.000Z"));

  // The existing acknowledgement path accepts it with no change: a monotonic
  // non-negative integer plus the timestamp of the same item.
  const plan = planAcknowledgement({
    tap: { servedThroughSeq: item.seq, cursorSeq: null },
    position: { seq: item.seq, at: item.occurredAt },
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.cursorSeq, item.seq);
});

await test("[class] a batch never stops in the middle of a bucket", () => {
  const bucket = (start, key) => ({ bucketStart: start, coordinateKey: key });
  const items = [
    bucket("2026-08-15T00:00:00.000Z", "a"),
    bucket("2026-08-16T00:00:00.000Z", "a"),
    bucket("2026-08-16T00:00:00.000Z", "b"),
  ];
  // A position that pointed INTO a bucket would need a composite cursor with
  // nowhere to live: the tap has a timestamptz, a uuid and a bigint, and none of
  // them holds a tuple.
  assert.deepEqual(trimToCompleteBucket(items, true).map((item) => item.bucketStart),
    ["2026-08-15T00:00:00.000Z"]);
  assert.equal(trimToCompleteBucket(items, false).length, 3, "a complete batch is not trimmed");
  // If the FIRST bucket alone exceeds the batch it is served whole, because the
  // alternative is a tap that can never advance past a busy hour.
  const oneBucket = [bucket("2026-08-16T00:00:00.000Z", "a"), bucket("2026-08-16T00:00:00.000Z", "b")];
  assert.equal(trimToCompleteBucket(oneBucket, true).length, 2);
});

await test("[class] a cursor advances by bucket and is not re-served", async () => {
  const model = memoryModel();
  for (const start of ["2026-08-10T00:00:00.000Z", "2026-08-11T00:00:00.000Z", "2026-08-12T00:00:00.000Z"]) {
    model.state.rollups.set(start, {
      verse_id: VERSE, recipe_instance_id: INSTANCE, metric_key: "entity.messages.count",
      metric_family: "entity", metric_kind: "gauge", bucket_kind: "day", bucket_start: start,
      value_state: "ok", reason: null, aggregate: { value: 1 }, sample_count: 1,
      coordinate_kind: "verse", coordinate_key: "all",
    });
  }
  const producers = createOutletProducers({ telemetryModel: model });
  const params = {
    classKey: DATA_CLASS.ROLLUPS, verseId: VERSE,
    from: new Date(NOW.getTime() - 400 * 86_400_000).toISOString(),
    through: NOW.toISOString(), limit: 100,
  };
  const first = await producers.read({ ...params, fromSeq: null });
  assert.equal(first.items.length, 3);

  const acknowledged = first.items[1].seq; // through 2026-08-11
  const second = await producers.read({ ...params, fromSeq: acknowledged });
  assert.deepEqual(second.items.map((item) => item.bucketStart), ["2026-08-12T00:00:00.000Z"]);

  // Zero is not a position. A tap that has never pulled starts at the window
  // floor, and a coerced zero would mean "replay everything".
  const never = await producers.read({ ...params, fromSeq: 0 });
  assert.equal(never.items.length, 3);
});

await test("[class] the class key set and the actor-capability key set stay disjoint", () => {
  // Phase 1's finding, still holding with a fourth class: these differ by
  // SUBJECT, and a later phase that merges them has to delete this deliberately.
  for (const classKey of DATA_CLASS_KEYS) {
    assert.ok(!CAPABILITY_KEYS.includes(classKey), `${classKey} is also a capability key`);
  }
});

await test("[class] a pull for rollups is planned by the same pure contract as every other class", () => {
  const declaration = {
    serviceKey: "deep_analytics", attachmentMode: "owner",
    requiredClasses: [DATA_CLASS.ROLLUPS], declaredClasses: [DATA_CLASS.ROLLUPS],
    results: [], outletSchemaVersion: 1,
  };
  const binding = {
    state: "active", outletSchemaVersion: 1, grantedClasses: [DATA_CLASS.ROLLUPS],
  };
  const plan = planPull({
    declaration, binding, tap: null, classKey: DATA_CLASS.ROLLUPS, now: () => NOW,
  });
  assert.equal(plan.state, PULL_STATE.READY);
  assert.equal(plan.carriesActorIdentity, false);
  // The replay-window floor stays a timestamp, because retention is time-based
  // and a tap that has never pulled has no bucket to start from.
  assert.equal(
    Math.round((NOW.getTime() - Date.parse(plan.from)) / 86_400_000), 400,
  );
});

// ═══ 9. ISOLATION ══════════════════════════════════════════════════════════

await test("[isolation] no panel or compiler code names a dimension", () => {
  // A CHANNEL COORDINATE MUST NOT BECOME A CHANNEL HUB BRANCH. The panel knows
  // `coordinate.kind` and a label from the response; only the catalog and the
  // recipe's own route know the word.
  const forbidden = ["metricDimensions", "dimensionForMetric", "isDeclaredDimension"];
  for (const relativePath of [
    "backend-logic/verseArch/templateCompiler/compiler.cjs",
    "rora-frontend/src/blocks/features/commandPanelBlock.jsx",
    "rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx",
    "rora-frontend/src/blocks/features/commandPanelOperationalSections.jsx",
    "rora-frontend/src/blocks/features/commandPanelTelemetry.jsx",
  ]) {
    const source = readFileSync(resolve(ROOT, relativePath), "utf8");
    for (const token of forbidden) {
      assert.ok(!source.includes(token), `${relativePath} names ${token}`);
    }
  }
});

await test("[isolation] the telemetry runtime names no dimension of its own", () => {
  // Same property Phase 3 established for countables and health signals: the
  // vocabulary is DATA from the catalog. A literal "channel" in the service or
  // the vocabulary module would mean the mechanism had grown a special case.
  for (const relativePath of [
    "backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js",
    "backend-logic/verseArch/operationalTelemetry/operationalTelemetryVocabulary.js",
  ]) {
    const source = readFileSync(resolve(ROOT, relativePath), "utf8")
      .split("\n")
      .filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*"))
      .join("\n");
    assert.ok(!/["']channel["']/.test(source), `${relativePath} names a dimension in code`);
  }
});

await test("[artifact] the SQL artifact matches the shape the model and contract assume", () => {
  const sql = readFileSync(
    resolve(ROOT, "backend-logic/scripts/sql/2026-08-20_command_panel_analytics_coordinates.sql"), "utf8");
  assert.ok(sql.includes("coordinate_kind text not null default 'verse'"));
  assert.ok(sql.includes("coordinate_key text not null default 'all'"));
  assert.ok(sql.includes("(coordinate_kind = 'verse') = (coordinate_key = 'all')"),
    "the reserved token is enforced in BOTH directions");
  assert.ok(/primary key \(\s*verse_id,\s*recipe_instance_id,\s*metric_key,\s*bucket_kind,\s*bucket_start,\s*coordinate_kind,\s*coordinate_key\s*\)/.test(sql),
    "the coordinate is part of the row's identity");
  assert.ok(sql.includes("notify pgrst, 'reload schema'"),
    "PostgREST caches a schema without a new column, and every rollup write names these two in an onConflict target");

  // ONE TABLE. `verse_operational_events` is not altered, which discharges
  // 5a §I13's standing warning rather than managing it.
  assert.ok(!/alter table public\.verse_operational_events/.test(sql));
  // And nothing here touches the Discovery Loop ranker or Design Studio.
  for (const forbidden of ["self_verse_signal_events", "self_verse_target_signal_stats",
    "self_verse_interest_profiles", "design_studio", "verse_recipe_instances"]) {
    assert.ok(!sql.includes(forbidden), `the artifact touches ${forbidden}`);
  }
});

await test("[artifact] the model's conflict target names the primary key exactly", () => {
  const source = readFileSync(
    resolve(ROOT, "backend-logic/verseArch/operationalTelemetry/operationalTelemetryModel.js"), "utf8");
  // A stale target would not degrade: it fails every rollup write with 42P10,
  // or collapses a slice onto its Verse-wide row. One constant, two call sites.
  assert.ok(source.includes(
    '"verse_id,recipe_instance_id,metric_key,bucket_kind,bucket_start,coordinate_kind,coordinate_key"'));
  assert.equal((source.match(/onConflict: ROLLUP_CONFLICT_TARGET/g) || []).length, 2);
  assert.ok(!/onConflict: "verse_id,recipe_instance_id,metric_key,bucket_kind,bucket_start"/.test(source),
    "no call site may still carry the pre-5c target");
});

process.stdout.write(`\nAnalytics coordinates (Phase 5c) — ${passed}/${passed + failed} passed\n`);
if (failed > 0) {
  process.stderr.write(`\nFailures:\n${failures.map((name) => `  - ${name}`).join("\n")}\n`);
  process.exit(1);
}
