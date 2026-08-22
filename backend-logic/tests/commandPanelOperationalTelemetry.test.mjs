import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import {
  CURRENT_BUCKET_START,
  foldOperationalEvents,
  makeOperationalTelemetryService,
  observeWithSafeTelemetry,
} from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import {
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
  getRecipeTelemetryVocabulary,
  isRecipeHealthPath,
  listRecipeTelemetryVocabularies,
} from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import { emitCommandResultTelemetry } from "../../rora-frontend/src/commands/operationalTelemetry.js";
import {
  listOperationalRollups,
  pruneOperationalRetention,
} from "../verseArch/operationalTelemetry/operationalTelemetryModel.js";

const FIXED_NOW = new Date("2026-08-19T12:34:56.000Z");
const INSTANCE = "11111111-1111-4111-8111-111111111111";

function memoryModel() {
  const state = {
    events: [],
    rollups: new Map(),
    failRollupRead: false,
    failEventWrite: false,
    throwEventWrite: false,
    prunes: 0,
  };
  // PHASE 5c — the fixture key must be the REAL primary key, coordinate
  // included. Without the two coordinate columns a slice and its Verse-wide row
  // collapse onto the same fixture entry, and every assertion about slicing
  // would pass against a store production does not have. That is Phase 0a's
  // approximated-fixture lesson exactly, and it costs a wrong answer rather than
  // an error.
  const key = (row) => [
    row.verse_id, row.recipe_instance_id, row.metric_key, row.bucket_kind, row.bucket_start,
    row.coordinate_kind ?? "verse", row.coordinate_key ?? "all",
  ].join("|");
  const insertOne = (row) => {
    if (state.throwEventWrite) throw new Error("forced telemetry write throw");
    if (state.failEventWrite) return null;
    const stored = {
      id: `event-${state.events.length + 1}`,
      ...row,
      created_at: row.created_at || FIXED_NOW.toISOString(),
    };
    state.events.push(stored);
    return stored;
  };
  return {
    state,
    async insertOperationalEvent(row) {
      const event = insertOne(row);
      return event ? { ok: true, duplicate: false, event } : { ok: false, code: "FORCED_EVENT_FAILURE" };
    },
    async insertOperationalEvents(rows) {
      if (state.throwEventWrite) throw new Error("forced telemetry batch throw");
      if (state.failEventWrite) return { ok: false, code: "FORCED_EVENT_FAILURE" };
      return { ok: true, events: rows.map(insertOne) };
    },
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
    async upsertOperationalRollup(row) {
      state.rollups.set(key(row), { created_at: FIXED_NOW.toISOString(), ...row });
      return { ok: true, rollup: state.rollups.get(key(row)) };
    },
    async upsertOperationalRollups(rows) {
      for (const row of rows) state.rollups.set(key(row), { created_at: FIXED_NOW.toISOString(), ...row });
      return { ok: true, rollups: rows };
    },
    async listOperationalRollups({ verseId, recipeInstanceId, metricFamilies = [] }) {
      if (state.failRollupRead) return { ok: false, code: "FORCED_ROLLUP_READ_FAILURE" };
      return {
        ok: true,
        rollups: [...state.rollups.values()].filter((row) => (
          Number(row.verse_id) === Number(verseId) && row.recipe_instance_id === recipeInstanceId
          && (metricFamilies.length === 0 || metricFamilies.includes(row.metric_family))
        )),
        truncated: false,
      };
    },
    async pruneOperationalRetention() {
      state.prunes += 1;
      return { ok: true, eventCutoff: "2026-05-21T12:34:56.000Z", eventsDeleted: 0, rollupsDeleted: 0 };
    },
  };
}

function captureLogger() {
  const entries = [];
  return {
    entries,
    error(fields, message) { entries.push({ level: "error", fields, message }); },
    warn(fields, message) { entries.push({ level: "warn", fields, message }); },
    info(fields, message) { entries.push({ level: "info", fields, message }); },
  };
}

function fixtureMetricReader() {
  return Promise.resolve([
    {
      metricKey: "entity.rooms.count",
      family: "entity",
      kind: "gauge",
      label: "Rooms",
      entityKey: "rooms",
      envelope: { state: "ok", value: 0 },
    },
    {
      metricKey: "platform.members.active",
      family: "platform",
      kind: "gauge",
      label: "Active members",
      envelope: { state: "ok", value: 4 },
    },
  ]);
}

function serviceFixture(overrides = {}) {
  const model = overrides.model || memoryModel();
  const logger = overrides.logger || captureLogger();
  const service = makeOperationalTelemetryService({
    model,
    logger,
    sourceReader: overrides.sourceReader || fixtureMetricReader,
    clock: () => FIXED_NOW,
  });
  return { model, logger, service };
}

test("Phase 2 is the only recipe telemetry vocabulary source", () => {
  const vocabularies = listRecipeTelemetryVocabularies();
  assert.equal(vocabularies.length, 7);
  assert.equal(vocabularies.reduce((sum, item) => sum + item.countableEntities.length, 0), 19);
  assert.equal(vocabularies.reduce((sum, item) => sum + item.healthSignals.length, 0), 21);
  assert.deepEqual(
    getRecipeTelemetryVocabulary("reader").countableEntities.map((item) => item.key),
    ["works", "topics"],
  );
});

test("health path ownership does not turn unrelated recipe mutations into declared writes", () => {
  assert.equal(isRecipeHealthPath("channel_hub", "write", "/verses/41/channel-hub/messages/send"), true);
  assert.equal(isRecipeHealthPath("channel_hub", "write", "/verses/41/rooms"), false);
  assert.equal(isRecipeHealthPath("reader", "write", "/verses/41/reader/works/8/archive"), true);
  assert.equal(isRecipeHealthPath("reader", "write", "/verses/41/reader/profiles/me"), false);
  assert.equal(isRecipeHealthPath("showcase_wall", "write", "/verses/41/showcase/works/8/discussion"), false);
  assert.equal(isRecipeHealthPath("hearth", "write", "/verses/41/prompts/8/responses"), false);
  assert.equal(isRecipeHealthPath("open_hours", "write", "/verses/41/open-hours/responses/8/feature"), false);
  assert.equal(isRecipeHealthPath("collection_atlas", "read", "/verses/feed"), true);
});

test("hour folding stays boring: counts, unique actors, and timestamps", () => {
  const aggregate = foldOperationalEvents([
    { outcome: "succeeded", outcome_class: "success", actor_user_id: 7, created_at: "2026-08-19T12:01:00Z" },
    { outcome: "failed", outcome_class: "failure", actor_user_id: 7, created_at: "2026-08-19T12:02:00Z" },
    { outcome: "degraded", outcome_class: "degraded", actor_user_id: 8, created_at: "2026-08-19T12:03:00Z" },
  ]);
  assert.equal(aggregate.events, 3);
  assert.equal(aggregate.unique_actors, 2);
  assert.equal(aggregate.succeeded, 1);
  assert.equal(aggregate.failed, 1);
  assert.equal(aggregate.degraded, 1);
  assert.equal(aggregate.current_unavailable, 0);
  assert.equal(aggregate.last_successful_at, Date.parse("2026-08-19T12:01:00Z"));
  assert.equal(aggregate.last_failure_at, Date.parse("2026-08-19T12:03:00Z"));
});

test("a system health event with no viewer is stored and rolled up", async () => {
  const { model, service } = serviceFixture();
  const result = await service.emit({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "message-writes",
    outcome: "succeeded",
  });
  assert.equal(result.recorded, true);
  assert.equal(model.state.events[0].actor_user_id, null);
  assert.equal(model.state.events[0].actor_subaccount_id, null);
  const rollup = [...model.state.rollups.values()].find((row) => row.metric_key === "health.message-writes");
  assert.equal(rollup.aggregate.succeeded, 1);
  assert.equal(rollup.bucket_kind, "hour");
});

test("undeclared health targets fail closed without touching storage", async () => {
  const { model, service } = serviceFixture();
  const result = await service.emit({
    verseId: 41,
    recipeKey: "reader",
    recipeInstanceId: INSTANCE,
    eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
    targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
    targetKey: "invented-writes",
    outcome: "succeeded",
  });
  assert.equal(result.recorded, false);
  assert.equal(result.reason, "undeclared_health_signal");
  assert.equal(model.state.events.length, 0);
});

test("telemetry storage failure is operator-visible but never thrown to the observed operation", async () => {
  const model = memoryModel();
  model.state.throwEventWrite = true;
  const logger = captureLogger();
  const service = makeOperationalTelemetryService({ model, logger, sourceReader: fixtureMetricReader, clock: () => FIXED_NOW });
  const emission = await service.emit({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    eventName: OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST,
    targetType: OPERATIONAL_TARGET_TYPE.VERSE,
    targetKey: "verse",
    outcome: "succeeded",
  });
  assert.equal(emission.recorded, false);
  assert.ok(logger.entries.some((entry) => entry.level === "error"));

  const value = await observeWithSafeTelemetry({
    operation: async () => ({ sent: true }),
    eventForResult: ({ value: result }) => ({ result }),
    emitter: () => { throw new Error("forced detached failure"); },
    logger,
  });
  assert.deepEqual(value, { sent: true });
  await new Promise((resolvePromise) => setImmediate(resolvePromise));
  assert.ok(logger.entries.some((entry) => entry.message === "Detached operational telemetry emission failed"));
});

test("canonical zero is ok, current/day rows are durable, and history starts at observation", async () => {
  const { service } = serviceFixture();
  const output = await service.read({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    scope: "analytics",
    window: "7d",
  });
  const current = output.rows.find((row) => row.metricKey === "entity.rooms.count" && row.bucket.kind === "current");
  const daily = output.rows.find((row) => row.metricKey === "entity.rooms.count" && row.bucket.kind === "day");
  assert.deepEqual(current.values.value, { state: "ok", value: 0 });
  assert.deepEqual(current.sampleCount, { state: "ok", value: 1 });
  assert.equal(current.bucket.start, CURRENT_BUCKET_START);
  assert.deepEqual(daily.values.value, { state: "ok", value: 0 });
  assert.equal(output.historyStartsAt, FIXED_NOW.toISOString());
  // PHASE 5c — one deliberate diff, additive. `slicedDays` joins the retention
  // envelope because a slice does NOT inherit its grain's retention: it is kept
  // for the shorter of that grain and 400 days. A surface that renders "retained
  // 1,095 days" beside a per-channel row would be stating a retention that row
  // does not have, so the number the panel needs travels with the others.
  // Phase 3's own three values are unchanged.
  assert.deepEqual(output.retention, { eventsDays: 90, hourlyDays: 400, dailyDays: 1095, slicedDays: 400 });
});

test("a forced rollup read failure returns unavailable envelopes with no value field", async () => {
  const { model, service } = serviceFixture();
  model.state.failRollupRead = true;
  const output = await service.read({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    scope: "analytics",
    window: "7d",
  });
  assert.equal(output.available, false);
  assert.equal(output.reason, "read_failed");
  assert.ok(output.rows.length > 0);
  for (const row of output.rows) {
    assert.equal(row.sampleCount.state, "unavailable");
    assert.equal(Object.hasOwn(row.sampleCount, "value"), false);
    for (const envelope of Object.values(row.values)) {
      assert.equal(envelope.state, "unavailable");
      assert.equal(envelope.reason, "read_failed");
      assert.equal(Object.hasOwn(envelope, "value"), false);
    }
  }
});

test("rollup storage reads paginate with a stable scope and family filter", async () => {
  const rows = Array.from({ length: 1005 }, (_, index) => ({
    verse_id: 41,
    recipe_instance_id: INSTANCE,
    metric_family: "activity",
    metric_key: `activity.test-${String(index).padStart(4, "0")}`,
    bucket_kind: "hour",
    bucket_start: FIXED_NOW.toISOString(),
  }));
  const ranges = [];
  const familyFilters = [];
  const db = {
    from() {
      const query = {
        select() { return query; },
        eq() { return query; },
        in(column, values) { familyFilters.push([column, values]); return query; },
        order() { return query; },
        range(from, to) {
          ranges.push([from, to]);
          return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
        },
      };
      return query;
    },
  };
  const output = await listOperationalRollups({
    verseId: 41,
    recipeInstanceId: INSTANCE,
    metricFamilies: ["activity"],
  }, db);
  assert.equal(output.ok, true);
  assert.equal(output.truncated, false);
  assert.equal(output.rollups.length, 1005);
  assert.deepEqual(ranges, [[0, 999], [1000, 1999]]);
  assert.deepEqual(familyFilters, [
    ["metric_family", ["activity"]],
    ["metric_family", ["activity"]],
  ]);
});

test("canonical last activity retains messages from archived Verse rooms", () => {
  const source = readFileSync(resolve("verseArch/operationalTelemetry/operationalMetricSources.js"), "utf8");
  assert.match(source, /const roomIds = rooms\.map\(\(row\) => row\.id\)\.filter\(Boolean\)/);
  assert.doesNotMatch(source, /const roomIds = rooms\.filter\(\(row\) => row\?\.status === "active"\)/);
});

test("retention hard-deletes only expired operational events and historical rollups", async () => {
  const calls = [];
  const db = {
    from(table) {
      const operation = { table };
      const query = {
        delete(options) { operation.delete = options; return query; },
        not(column, operator, value) { operation.not = [column, operator, value]; return query; },
        lt(column, value) {
          calls.push({ ...operation, lt: [column, value] });
          return Promise.resolve({ error: null, count: table.endsWith("events") ? 3 : 4 });
        },
      };
      return query;
    },
  };
  const output = await pruneOperationalRetention({ now: FIXED_NOW }, db);
  assert.equal(output.ok, true);
  assert.equal(output.eventCutoff, "2026-05-21T12:34:56.000Z");
  assert.equal(output.eventsDeleted, 3);
  assert.equal(output.rollupsDeleted, 4);
  assert.deepEqual(calls, [
    {
      table: "verse_operational_events",
      delete: { count: "exact" },
      lt: ["created_at", "2026-05-21T12:34:56.000Z"],
    },
    {
      table: "verse_operational_rollups",
      delete: { count: "exact" },
      not: ["retain_until", "is", null],
      lt: ["retain_until", FIXED_NOW.toISOString()],
    },
  ]);
});

test("a countable absent from the recipe is not_applicable, not zero", () => {
  const { service } = serviceFixture();
  assert.deepEqual(
    service.resolveEntityValue({ recipeKey: "reader", entityKey: "channels", rows: [] }),
    { state: "not_applicable", reason: "recipe_declares_no_such_entity" },
  );
});

test("typed command results roll up by exact Phase 0 state", async () => {
  const { model, service } = serviceFixture();
  await service.emit({
    verseId: 41,
    recipeKey: "channel_hub",
    recipeInstanceId: INSTANCE,
    eventName: OPERATIONAL_EVENT_NAME.COMMAND_RESULT,
    targetType: OPERATIONAL_TARGET_TYPE.COMMAND,
    targetKey: "owner:create-room",
    outcome: "partially_applied",
    correlationId: "cmd-test-1",
    actorUserId: 7,
  });
  const rollup = [...model.state.rollups.values()].find((row) => row.metric_key === "command.results");
  assert.equal(rollup.aggregate.partially_applied, 1);
  assert.equal(rollup.aggregate.unique_actors, 1);
});

test("client command emission is best-effort for rejected and synchronous transports", async () => {
  const result = { commandId: "x", intent: "X", correlationId: "cmd-x", state: "completed", reason: null };
  const rejected = await emitCommandResultTelemetry({
    transport: { post: () => Promise.reject(new Error("offline")) }, verseId: 41, result,
  });
  assert.equal(rejected, null);
  const thrown = await emitCommandResultTelemetry({
    transport: { post: () => { throw new Error("offline"); } }, verseId: 41, result,
  });
  assert.equal(thrown, null);
});

test("DDL creates exactly two isolated RLS tables and permits viewerless events", () => {
  const sql = readFileSync(resolve("scripts/sql/2026-08-19_command_panel_operational_telemetry.sql"), "utf8");
  assert.equal((sql.match(/create table if not exists/gi) || []).length, 2);
  assert.match(sql, /create table if not exists public\.verse_operational_events/);
  assert.match(sql, /create table if not exists public\.verse_operational_rollups/);
  assert.doesNotMatch(sql, /alter table public\.self_verse_signal|drop table|delete from|insert into/i);
  assert.match(sql, /actor_user_id bigint,/);
  assert.match(sql, /actor_subaccount_id bigint,/);
  assert.doesNotMatch(sql, /actor_(?:user|subaccount)_id bigint not null/i);
  assert.equal((sql.match(/enable row level security/gi) || []).length, 2);
  assert.match(sql, /grant select, insert, delete\s+on table public\.verse_operational_events\s+to service_role/i);
  assert.match(sql, /grant select, insert, update, delete\s+on table public\.verse_operational_rollups\s+to service_role/i);
  assert.doesNotMatch(sql, /to (?:anon|authenticated)/i);
});

test("read route uses the shared analytics/diagnostics capabilities", () => {
  const routes = readFileSync(resolve("verseArch/operationalTelemetry/operationalTelemetryRoutes.js"), "utf8");
  assert.match(routes, /VERSE_CAPABILITY\.ANALYTICS_VIEW/);
  assert.match(routes, /VERSE_CAPABILITY\.DIAGNOSTICS_VIEW/);
  assert.match(routes, /can\(access\.actor, capability\)/);
});

test("count source selection is registry-driven, not a runtime recipe branch", () => {
  const source = readFileSync(resolve("verseArch/operationalTelemetry/operationalMetricSources.js"), "utf8");
  assert.match(source, /COUNTABLE_SOURCE_READERS = new Map/);
  assert.doesNotMatch(source, /if\s*\(\s*recipeKey\s*===/);
  assert.doesNotMatch(source, /switch\s*\(\s*recipeKey\s*\)/);
});
