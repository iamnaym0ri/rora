#!/usr/bin/env node
// Command Panel V2 — Phase 5d. The interpretation layer.
//
// THE EXIT TEST, AS ASSERTIONS:
//
//   A Verse with enough history produces a small number of statements, each
//   traceable to the rows that produced it; a Verse with insufficient history
//   produces none and says why; and a Verse behaving normally produces none at
//   all.
//
// THE THIRD CLAUSE IS THE ONE THE BRIEF SAYS IS MOST LIKELY TO BE GOT WRONG, so
// silence is demonstrated as deliberately as a statement: a steady Verse is run
// end to end and every statement row comes back `not_applicable` with the
// reason `nothing_unusual`, while the status rows say exactly that.
//
// FIXTURE DISCIPLINE, inherited from 0a, 5a, 5b and 5c. The history is NOT
// hand-written rollup rows. Every hourly rollup here is produced by the REAL
// fold — `makeOperationalTelemetryService().emit()` over 5c's in-memory
// telemetry model, keyed by the real primary key, coordinate columns included
// — and served by the REAL `rollups` producer through the REAL outlet over 5a's
// in-memory outlet store. The runner under test is the production runner with
// its clock injected. Shapes only a database can enforce (the result CHECKs)
// are proven by 5a's pg proof; this suite asserts against the same contract
// that refuses them before a row is written.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ATTACHMENT_MODE,
  DATA_CLASS,
  DATA_CLASS_DESCRIPTORS,
  OUTLET_REFUSAL,
  PULL_STATE,
  RESULT_BUCKET_KIND,
  RESULT_KIND,
  STATEMENT_CATEGORY_KEYS,
  declaredStatementFor,
  normalizeServiceDeclaration,
} from "../verseArch/serviceOutlet/serviceOutletContract.js";
import { PRODUCTION_SERVICE_REGISTRY } from "../verseArch/serviceOutlet/serviceRegistry.js";
import { createOutletProducers } from "../verseArch/serviceOutlet/serviceOutletProducers.js";
import { createServiceOutlet } from "../verseArch/serviceOutlet/serviceOutletService.js";
import { makeOperationalTelemetryService } from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import {
  COORDINATE,
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
  listRecipeTelemetryVocabularies,
} from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import { ATTACHMENT_MODES, getSupportServiceDefinition } from "../verseArch/controlPlane/roraSupportCatalog.js";
import {
  CONFIDENCE_TOKEN,
  INTERPRETATION_RESULT,
  INTERPRETATION_SERVICE_DECLARATION,
  INTERPRETATION_SERVICE_KEY,
  MIXED_GENERATION_TOKEN,
  NOT_STANDING_REASON,
  SERIES_RESULT,
  STATEMENT_EVIDENCE,
  STATEMENT_RESULT,
  STATEMENT_RESULT_KEYS,
  STATEMENT_TOKEN,
  STATUS_TOKEN,
} from "../verseArch/interpretationService/interpretationServiceDeclaration.js";
import {
  WRITE_SIGNAL_METRIC_KEYS,
  foldRollupItems,
  generationToken,
  mergeGenerationTokens,
} from "../verseArch/interpretationService/interpretationFold.js";
import {
  BASELINE_WINDOWS,
  LOOKBACK_DAYS,
  MIN_BASELINE_MEDIAN,
  WINDOW_DAYS,
  interpret,
  lastCompleteDay,
} from "../verseArch/interpretationService/interpretationBaselines.js";
import {
  RUN_STATE,
  createInterpretationServiceRunner,
} from "../verseArch/interpretationService/interpretationServiceRunner.js";
import { createInterpretationScheduler } from "../verseArch/interpretationService/interpretationScheduler.js";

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

// ─── Time ───────────────────────────────────────────────────────────────────
// The run happens at NOW. The producer serves buckets older than a day plus
// the safety lag, so the last COMPLETE day is 2026-08-18: the current window is
// Aug 12–18 and the four baseline windows run back to Jul 15.

const NOW = new Date("2026-08-20T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const THROUGH = "2026-08-18T00:00:00.000Z";
const dayIso = (value) => new Date(Math.floor(Date.parse(value) / DAY) * DAY).toISOString();
const daysBefore = (iso, n) => new Date(Date.parse(iso) - n * DAY).toISOString();
const plus = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
/** Every UTC day start from `fromIso` to `toIso` inclusive. */
function eachDay(fromIso, toIso) {
  const out = [];
  for (let t = Date.parse(dayIso(fromIso)); t <= Date.parse(dayIso(toIso)); t += DAY) out.push(new Date(t).toISOString());
  return out;
}

const VERSE = 900;
const INSTANCE = "22222222-2222-4222-8222-222222222222";
const INSTANCE_B = "33333333-3333-4333-8333-333333333333";
const SCOPE = { verseId: VERSE, recipeKey: "channel_hub", recipeInstanceId: INSTANCE };
const KEY = INTERPRETATION_SERVICE_KEY;
const E = STATEMENT_EVIDENCE;

// ─── The in-memory telemetry store (5c's, keyed by the REAL primary key) ────

function memoryTelemetryModel({ truncatedHours = new Set() } = {}) {
  const state = { events: [], rollups: new Map() };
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
      const events = state.events.filter((event) => (
        Number(event.verse_id) === Number(verseId)
        && event.recipe_instance_id === recipeInstanceId
        && event.event_name === eventName
        && (!targetType || event.target_type === targetType)
        && (!targetKey || event.target_key === targetKey)
        && new Date(event.created_at).getTime() >= fromMs
        && new Date(event.created_at).getTime() < toMs
      ));
      // An hour the real fold must mark `source_truncated`, so the suite can
      // prove an unavailable hour is never read as zero.
      return { ok: true, truncated: truncatedHours.has(new Date(from).toISOString()), events };
    },
    async upsertOperationalRollup(row) { return { ok: true, rollup: store(row) }; },
    async upsertOperationalRollups(rows) { return { ok: true, rollups: rows.map(store) }; },
    async listOperationalRollups({ verseId, recipeInstanceId, metricFamilies = [] }) {
      return {
        ok: true,
        truncated: false,
        rollups: [...state.rollups.values()].filter((row) => (
          Number(row.verse_id) === Number(verseId) && row.recipe_instance_id === recipeInstanceId
          && (metricFamilies.length === 0 || metricFamilies.includes(row.metric_family))
        )),
      };
    },
    async deleteStaleCoordinateRollups() { return { ok: true, deleted: 0 }; },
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
      // Served as PostgREST serves a timestamptz (see `postgrestTimestamp`).
      return {
        ok: true,
        rollups: rows.slice(0, limit).map((row) => ({
          ...row,
          bucket_start: postgrestTimestamp(row.bucket_start),
          first_event_at: postgrestTimestamp(row.first_event_at),
          last_event_at: postgrestTimestamp(row.last_event_at),
        })),
        truncated: rows.length > limit,
      };
    },
    async pruneOperationalRetention() { return { ok: true, eventsDeleted: 0, rollupsDeleted: 0 }; },
  };
}

// ─── The in-memory outlet store (5a's, with 5d's result filters) ────────────

/** A timestamptz exactly as PostgREST serialises it: second precision, `+00:00`, no `Z`. */
function postgrestTimestamp(value) {
  if (value == null) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return value;
  return new Date(time).toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

function createOutletStore({ failOnce = new Set() } = {}) {
  const bindings = new Map();
  const taps = new Map();
  const results = new Map();
  const bindingKey = (v, s) => `${v} ${s}`;
  const tapKey = (v, s, c) => `${v} ${s} ${c}`;
  const failIf = (op) => {
    if (!failOnce.has(op)) return null;
    failOnce.delete(op);
    return { ok: false, code: "FORCED_FAILURE", error: new Error(op) };
  };
  return {
    __bindings: bindings, __taps: taps, __results: results,
    async readBinding({ verseId, serviceKey }) {
      return { ok: true, binding: bindings.get(bindingKey(verseId, serviceKey)) || null };
    },
    async listBindings({ verseId }) {
      return { ok: true, bindings: [...bindings.values()].filter((r) => Number(r.verse_id) === Number(verseId)) };
    },
    async applyBindingLifecycle(params) {
      const key = bindingKey(params.verseId, params.serviceKey);
      const current = bindings.get(key) || null;
      if (params.expectedState != null && String(current?.state) !== String(params.expectedState)) {
        return { ok: false, code: "VSB03" };
      }
      const row = {
        ...(current || {}),
        verse_id: Number(params.verseId),
        service_key: String(params.serviceKey),
        service_version: params.serviceVersion ?? current?.service_version ?? "1.0.0",
        outlet_schema_version: params.outletSchemaVersion ?? current?.outlet_schema_version ?? 1,
        attachment_mode: params.attachmentMode ?? current?.attachment_mode ?? ATTACHMENT_MODE.OWNER,
        state: String(params.nextState),
        granted_classes: params.grantedClasses ?? current?.granted_classes ?? [],
        attached_at: current?.attached_at ?? NOW.toISOString(),
        state_changed_at: NOW.toISOString(),
      };
      bindings.set(key, row);
      if (params.action === "detach") {
        for (const k of [...taps.keys()]) if (k.startsWith(`${params.verseId} ${params.serviceKey} `)) taps.delete(k);
      }
      return { ok: true, result: { state: row.state, replayed: false } };
    },
    async recordBindingOutcome({ verseId, serviceKey, ...patch }) {
      const current = bindings.get(bindingKey(verseId, serviceKey));
      if (!current) return { ok: true };
      if (patch.lastOutcome != null) current.last_outcome = patch.lastOutcome;
      if (patch.lastServedAt != null) current.last_served_at = patch.lastServedAt;
      if (patch.lastResultAt != null) current.last_result_at = patch.lastResultAt;
      if (patch.lastResultOutcome != null) current.last_result_outcome = patch.lastResultOutcome;
      return { ok: true };
    },
    async readTap({ verseId, serviceKey, classKey }) {
      return { ok: true, tap: taps.get(tapKey(verseId, serviceKey, classKey)) || null };
    },
    async listTaps({ verseId, serviceKey = null }) {
      return {
        ok: true,
        taps: [...taps.values()].filter((r) => Number(r.verse_id) === Number(verseId)
          && (serviceKey == null || r.service_key === serviceKey)),
      };
    },
    async upsertTap(row) {
      const key = tapKey(row.verse_id, row.service_key, row.class_key);
      const merged = { ...(taps.get(key) || {}), ...row };
      taps.set(key, merged);
      return { ok: true, tap: merged };
    },
    async upsertResults(rows) {
      const failure = failIf("upsertResults");
      if (failure) return failure;
      for (const row of rows) {
        // Keyed by the INSTANT, not the string: the database upserts on a
        // timestamptz, so two spellings of one instant are one row.
        results.set(`${row.verse_id} ${row.service_key} ${row.result_key} ${row.bucket_kind} ${Date.parse(row.bucket_start)}`,
          { ...row });
      }
      return { ok: true, results: rows };
    },
    async listResults({ verseId, serviceKey = null, resultKeys = null, bucketKinds = null, from = null, to = null }) {
      const failure = failIf("listResults");
      if (failure) return failure;
      const fromMs = from ? Date.parse(from) : null;
      const toMs = to ? Date.parse(to) : null;
      return {
        ok: true,
        truncated: false,
        // THE STORE RETURNS WHAT POSTGREST RETURNS, not what was written. A
        // timestamptz comes back as `2026-08-10T10:00:00+00:00`, never as the
        // `…T10:00:00.000Z` the service wrote. The first live run of this
        // service read back 364 series rows and matched none of them against
        // its own keys, after an in-memory store that echoed the written string
        // had passed every test — Phase 0a's approximated-fixture lesson, in a
        // new costume. This suite now fails without the canonicalisation.
        results: [...results.values()].filter((r) => Number(r.verse_id) === Number(verseId)
          && (serviceKey == null || r.service_key === serviceKey)
          && (!Array.isArray(resultKeys) || resultKeys.length === 0 || resultKeys.includes(r.result_key))
          && (!Array.isArray(bucketKinds) || bucketKinds.length === 0 || bucketKinds.includes(r.bucket_kind))
          && (fromMs == null || Date.parse(r.bucket_start) >= fromMs)
          && (toMs == null || Date.parse(r.bucket_start) < toMs))
          .map((r) => ({
            ...r,
            bucket_start: postgrestTimestamp(r.bucket_start),
            computed_at: postgrestTimestamp(r.computed_at),
            covers_from: postgrestTimestamp(r.covers_from),
            covers_to: postgrestTimestamp(r.covers_to),
          })),
      };
    },
    async listOutletEvents() { return { ok: true, events: [], truncated: false }; },
  };
}

// ─── The harness: real producer, real outlet, real runner, injected clock ───

function harness({ truncatedHours, failOnce } = {}) {
  const telemetry = memoryTelemetryModel({ truncatedHours });
  const producer = makeOperationalTelemetryService({
    model: telemetry, logger: silentLogger, sourceReader: async () => [], clock: () => NOW,
  });
  const store = createOutletStore({ failOnce });
  let nowMs = NOW.getTime();
  const clock = () => new Date(nowMs);
  const outlet = createServiceOutlet({
    model: store,
    registry: PRODUCTION_SERVICE_REGISTRY,
    producers: createOutletProducers({ model: store, telemetryModel: telemetry }),
    logger: silentLogger,
    clock,
  });
  const runner = createInterpretationServiceRunner({ outlet, logger: silentLogger, clock });

  /** One observed request, through the REAL emitter and the REAL fold. */
  async function request(at, { actorUserId = 41, recipeInstanceId = INSTANCE } = {}) {
    const result = await producer.emit({
      ...SCOPE, recipeInstanceId,
      eventName: OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST,
      targetType: OPERATIONAL_TARGET_TYPE.VERSE,
      targetKey: "verse",
      outcome: "succeeded",
      actorUserId,
      createdAt: at,
    });
    assert.equal(result.recorded, true, `fixture emit rejected: ${result.reason}`);
  }

  /** One successful message write, through the REAL emitter (a write-kind health signal). */
  async function write(at, { channelId = null, actorUserId = 41, recipeInstanceId = INSTANCE } = {}) {
    const result = await producer.emit({
      ...SCOPE, recipeInstanceId,
      eventName: OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
      targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
      targetKey: "message-writes",
      outcome: "succeeded",
      actorUserId,
      createdAt: at,
      metadata: channelId == null ? {} : { coordinate_kind: "channel", coordinate_key: String(channelId) },
    });
    assert.equal(result.recorded, true, `fixture write rejected: ${result.reason}`);
  }

  /** `perHour` requests in each of `hours`, for every day from `fromIso` to `toIso` inclusive. */
  async function steady({ fromIso, toIso, perHour = 3, hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], recipeInstanceId = INSTANCE, kind = "request" }) {
    for (const day of eachDay(fromIso, toIso)) {
      for (const hour of hours) {
        for (let i = 0; i < perHour; i += 1) {
          const at = plus(day, hour * HOUR + i * 60_000);
          if (kind === "request") await request(at, { recipeInstanceId });
          else await write(at, { recipeInstanceId });
        }
      }
    }
  }

  async function attach() {
    return outlet.attach({
      verseId: VERSE, serviceKey: KEY, grantedClasses: null, initiator: "owner", actor: "user:7", actorUserId: 7,
    });
  }

  /** Simulate the daily sweep having run on each of these days: the coverage attestation, through the real publish path. */
  async function attest(days) {
    const rows = days.map((day) => ({
      resultKey: SERIES_RESULT.COVERAGE, bucketKind: RESULT_BUCKET_KIND.DAY, bucketStart: day,
      valueState: "ok", value: 1, computedAt: NOW.toISOString(), coversFrom: day, coversTo: plus(day, DAY),
    }));
    const published = await outlet.publishResults({ verseId: VERSE, serviceKey: KEY, results: rows });
    assert.equal(published.ok, true, `attestation refused: ${published.reason}`);
  }

  /** Run the runner until it is caught up, stepping the clock past the hydrant's throttle. */
  async function drain(max = 60) {
    let last = null;
    for (let i = 0; i < max; i += 1) {
      last = await runner.runOnce({ verseId: VERSE });
      if (!last.ok) return last;
      if (last.state === RUN_STATE.THROTTLED) { nowMs += (last.retryAfterMs || 10_000) + 1; continue; }
      if (last.state === RUN_STATE.CATCHING_UP) { nowMs += 10_001; continue; }
      return last;
    }
    return last;
  }

  const resultRow = (resultKey, bucketKind = "current") => [...store.__results.values()]
    .find((r) => r.result_key === resultKey && r.bucket_kind === bucketKind);
  const envelopeOf = (resultKey) => {
    const row = resultRow(resultKey);
    if (!row) return null;
    if (row.value_state !== "ok") return { state: row.value_state, reason: row.reason };
    return { state: "ok", value: row.value_state_token ?? row.value_numeric };
  };
  const tap = () => [...store.__taps.values()].find((t) => t.class_key === DATA_CLASS.ROLLUPS) || null;

  /** What the REAL fold wrote: sum of `activity.requests.events` on whole-Verse hour rows inside [from, to). */
  function rollupEvents(fromIso, toIso) {
    const fromMs = Date.parse(fromIso);
    const toMs = Date.parse(toIso);
    return [...telemetry.state.rollups.values()]
      .filter((r) => r.metric_key === "activity.requests" && r.bucket_kind === "hour"
        && r.coordinate_kind === COORDINATE.VERSE_KIND
        && Date.parse(r.bucket_start) >= fromMs && Date.parse(r.bucket_start) < toMs)
      .reduce((sum, r) => sum + Number(r.aggregate?.events || 0), 0);
  }

  return {
    telemetry, producer, store, outlet, runner, clock,
    request, write, steady, attach, attest, drain, resultRow, envelopeOf, tap, rollupEvents,
    advance: (ms) => { nowMs += ms; },
  };
}

const W = (k) => ({ from: daysBefore(THROUGH, (k + 1) * WINDOW_DAYS - 1), to: daysBefore(THROUGH, k * WINDOW_DAYS) }); // inclusive day bounds of window k
const CURRENT = W(0);      // Aug 12–18
const BASELINE_FROM = W(BASELINE_WINDOWS).from; // Jul 15
const BASELINE_TO = W(1).to;                    // Aug 11

process.stdout.write("\n");

// ═══ §1 — the declaration ═══════════════════════════════════════════════════

await test("[declaration] valid, under the catalog's own name, owner-attached because the catalog says opt_in", () => {
  const normalized = normalizeServiceDeclaration(INTERPRETATION_SERVICE_DECLARATION);
  assert.equal(normalized.ok, true, normalized.reason);
  const catalog = getSupportServiceDefinition(KEY);
  assert.ok(catalog, "the platform catalog must already name this service");
  assert.equal(catalog.mode, ATTACHMENT_MODES.OPT_IN, "opt_in is what makes the attachment mode owner");
  assert.equal(normalized.declaration.attachmentMode, ATTACHMENT_MODE.OWNER);
  assert.equal(normalized.declaration.panelSection, "analytics");
  assert.deepEqual(PRODUCTION_SERVICE_REGISTRY.keys(), ["analytics_insights", "moderation_pipeline"]);
});

await test("[declaration] it asks for rollups and NOTHING else — a class that carries no actor", () => {
  const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(KEY);
  assert.deepEqual([...declaration.requiredClasses], [DATA_CLASS.ROLLUPS]);
  assert.deepEqual([...declaration.optionalClasses], []);
  assert.equal(DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS].carriesActorIdentity, false);
  assert.ok(!declaration.declaredClasses.includes(DATA_CLASS.ACTIVITY), "activity carries actor identity and is never asked for");
});

await test("[declaration] every sentence the service can ever say is authored in the declaration, with declared evidence", () => {
  const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(KEY);
  assert.equal(declaration.statements.length, 8);
  const resultKeys = new Set(declaration.results.map((r) => r.resultKey));
  const stateKeys = new Set(declaration.results.filter((r) => r.kind === RESULT_KIND.STATE).map((r) => r.resultKey));
  for (const statement of declaration.statements) {
    assert.ok(STATEMENT_RESULT_KEYS.includes(statement.resultKey), statement.resultKey);
    assert.ok(stateKeys.has(statement.resultKey), "a statement is chosen by a state token");
    assert.ok(STATEMENT_CATEGORY_KEYS.includes(statement.category));
    assert.ok(statement.text.length > 20 && statement.text.length <= 240);
    assert.ok(statement.evidence.length >= 4, "every statement names the rows it rests on");
    for (const key of statement.evidence) assert.ok(resultKeys.has(key), `${key} is not a declared result`);
    assert.deepEqual([...statement.evidence].sort(), Object.values(E[statement.resultKey]).sort());
    // Reconstructibility, in data: every statement says which metric, which
    // field, which coordinate and which grain it is about.
    assert.ok(statement.about?.metricKey && statement.about?.field);
    assert.equal(statement.about.coordinateKind, "verse");
    assert.equal(statement.about.coordinateKey, "all");
    assert.equal(statement.about.grain, "hour", "v1 statements rest on hourly COUNTERS only");
    assert.ok(!/^(entity|platform|moderation)\./.test(statement.about.metricKey),
      "a statement never rests on a gauge — gauge and counter populations are not reconciled");
  }
  // Every token the baselines can emit has a sentence.
  for (const token of Object.values(STATEMENT_TOKEN)) {
    assert.ok(declaration.statements.some((s) => s.token === token), `${token} has no declared sentence`);
  }
});

await test("[declaration] a statement cannot hang off a number, carry prose in its token, or cite evidence that does not exist", () => {
  const base = INTERPRETATION_SERVICE_DECLARATION;
  const cases = [
    [{ resultKey: INTERPRETATION_RESULT.STATEMENTS, token: "x", category: "deviation", text: "t" }, "statement_result_not_declared_state"],
    [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: "Much Quieter", category: "deviation", text: "t" }, "invalid_statement_token"],
    [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: "x", category: "vibe", text: "t" }, "invalid_statement_category"],
    [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: "x", category: "deviation", text: "" }, "invalid_statement_text"],
    [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: "x", category: "deviation", text: "t", evidence: ["nope.key"] }, "statement_evidence_not_declared"],
    [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: STATEMENT_TOKEN.QUIETER, category: "deviation", text: "again" }, "duplicate_statement"],
  ];
  for (const [entry, reason] of cases) {
    const result = normalizeServiceDeclaration({ ...base, statements: [...base.statements, entry] });
    assert.equal(result.ok, false, `${reason} should have been refused`);
    assert.equal(result.reason, reason);
  }
});

await test("[declaration] the rollups class declares its settle, and the producer reads it from the contract", () => {
  assert.equal(DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS].settleMs, DAY);
  const producers = readFileSync(resolve(ROOT, "backend-logic/verseArch/serviceOutlet/serviceOutletProducers.js"), "utf8");
  assert.match(producers, /dataClassDescriptor\(DATA_CLASS\.ROLLUPS\)\.settleMs/);
});

// ═══ §2 — the fold ══════════════════════════════════════════════════════════

const whole = (over) => ({
  coordinateKind: "verse", coordinateKey: "all", bucketKind: "hour", bucketStart: "2026-08-10T10:00:00.000Z",
  metricKey: "activity.requests", valueState: "ok", reason: null, aggregate: { events: 4, unique_actors: 2 },
  scopeRef: "aaaaaaaaaaaa", ...over,
});

await test("[fold] only the whole-Verse row is folded; slices — including the reserved 'none' — never add to it", () => {
  const folded = foldRollupItems([
    whole({ metricKey: "health.message-writes", aggregate: { succeeded: 4 } }),
    whole({ metricKey: "health.message-writes", aggregate: { succeeded: 2 }, coordinateKind: "channel", coordinateKey: "35" }),
    whole({ metricKey: "health.message-writes", aggregate: { succeeded: 1 }, coordinateKind: "channel", coordinateKey: "70" }),
    whole({ metricKey: "health.message-writes", aggregate: { succeeded: 1 }, coordinateKind: "channel", coordinateKey: COORDINATE.NONE_KEY }),
  ], { runAt: NOW });
  const writes = folded.rows.filter((r) => r.resultKey === SERIES_RESULT.WRITES_SUCCEEDED);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].value, 4, "4, not 4 + 2 + 1 + 1 — the whole and its parts are one population");
});

await test("[fold] unique_actors is never read, and a gauge never becomes a series", () => {
  const folded = foldRollupItems([
    whole({ aggregate: { events: 3, unique_actors: 99 } }),
    whole({ bucketKind: "day", bucketStart: "2026-08-10T00:00:00.000Z", metricKey: "platform.members.active", aggregate: { value: 50 } }),
    whole({ metricKey: "entity.messages.count", aggregate: { value: 500 } }),
  ], { runAt: NOW });
  const series = folded.rows.filter((r) => r.bucketKind === "hour");
  assert.equal(series.length, 1);
  assert.equal(series[0].resultKey, SERIES_RESULT.ACTIVITY_EVENTS);
  assert.equal(series[0].value, 3);
  for (const file of ["interpretationFold.js", "interpretationBaselines.js", "interpretationServiceRunner.js", "interpretationScheduler.js", "interpretationServiceDeclaration.js"]) {
    const source = readFileSync(resolve(ROOT, "backend-logic/verseArch/interpretationService", file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").map((l) => (l.indexOf("//") === -1 ? l : l.slice(0, l.indexOf("//")))).join("\n");
    assert.ok(!/unique_actors/.test(source), `${file} reads unique_actors`);
    assert.ok(!/actor_user_id|actorUserId|actor_subaccount_id/.test(source), `${file} touches actor identity`);
  }
});

await test("[fold] two generations in one hour add, and the day is marked mixed; one generation is marked by token", () => {
  const folded = foldRollupItems([
    whole({ aggregate: { events: 3 }, scopeRef: "aaaaaaaaaaaa" }),
    whole({ aggregate: { events: 2 }, scopeRef: "bbbbbbbbbbbb" }),
    whole({ bucketStart: "2026-08-11T10:00:00.000Z", aggregate: { events: 7 }, scopeRef: "bbbbbbbbbbbb" }),
  ], { runAt: NOW });
  const byStart = new Map(folded.rows.filter((r) => r.resultKey === SERIES_RESULT.ACTIVITY_EVENTS).map((r) => [r.bucketStart, r.value]));
  assert.equal(byStart.get("2026-08-10T10:00:00.000Z"), 5, "events are different events across generations, so they add");
  assert.equal(folded.generationByDay.get("2026-08-10T00:00:00.000Z"), MIXED_GENERATION_TOKEN);
  assert.equal(folded.generationByDay.get("2026-08-11T00:00:00.000Z"), "g_bbbbbbbbbbbb");
  assert.equal(generationToken(new Set()), null);
  assert.equal(mergeGenerationTokens("g_aaaaaaaaaaaa", "g_bbbbbbbbbbbb"), MIXED_GENERATION_TOKEN, "a day seen under one generation and then another is mixed");
  assert.equal(mergeGenerationTokens("g_aaaaaaaaaaaa", "g_aaaaaaaaaaaa"), "g_aaaaaaaaaaaa");
  assert.equal(mergeGenerationTokens(null, "g_aaaaaaaaaaaa"), "g_aaaaaaaaaaaa");
});

await test("[fold] an unavailable hour stays unavailable with its reason, never a zero", () => {
  const folded = foldRollupItems([
    whole({ valueState: "unavailable", reason: "source_truncated", aggregate: {} }),
  ], { runAt: NOW });
  const row = folded.rows.find((r) => r.resultKey === SERIES_RESULT.ACTIVITY_EVENTS);
  assert.equal(row.valueState, "unavailable");
  assert.equal(row.reason, "source_truncated");
  assert.equal(row.value, undefined, "no plausible zero");
});

await test("[fold] write-kind signals are recognised from the platform vocabulary, one per recipe, never by the Verse's recipe", () => {
  const expected = [...new Set(listRecipeTelemetryVocabularies()
    .flatMap((v) => v.healthSignals.filter((s) => s.kind === "write").map((s) => `health.${s.key}`)))].sort();
  assert.deepEqual([...WRITE_SIGNAL_METRIC_KEYS], expected);
  assert.ok(expected.length >= 6, "every recipe declares exactly one write signal; two share a name");
  for (const v of listRecipeTelemetryVocabularies()) {
    for (const s of v.healthSignals.filter((x) => x.kind !== "write")) {
      assert.ok(!WRITE_SIGNAL_METRIC_KEYS.includes(`health.${s.key}`), `${s.key} is a ${s.kind} signal, not a write`);
    }
  }
  // The day's coverage row and the run day's are written even for an empty batch.
  const empty = foldRollupItems([], { runAt: NOW });
  assert.deepEqual(empty.rows.map((r) => [r.resultKey, r.bucketStart]), [[SERIES_RESULT.COVERAGE, dayIso(NOW.toISOString())]]);
});

// ═══ §3 — windows, in the pure module ═══════════════════════════════════════

await test("[baseline] the last complete day is derived from the pull's horizon and the declared settle, never the wall clock", () => {
  assert.equal(lastCompleteDay({ servedThrough: "2026-08-20T11:59:55.000Z", settleMs: DAY }), "2026-08-18T00:00:00.000Z");
  // Exactly at a boundary the day whose last hour bucket is NOT yet strictly below the horizon is not complete.
  assert.equal(lastCompleteDay({ servedThrough: "2026-08-21T00:00:00.000Z", settleMs: DAY }), "2026-08-19T00:00:00.000Z");
  assert.equal(lastCompleteDay({ servedThrough: "2026-08-21T00:00:00.001Z", settleMs: DAY }), "2026-08-19T00:00:00.000Z");
  // Day D completes the instant its last hour bucket (D + 23h) falls strictly below the settled horizon.
  assert.equal(lastCompleteDay({ servedThrough: "2026-08-22T23:00:00.000Z", settleMs: DAY }), "2026-08-20T00:00:00.000Z");
  assert.equal(lastCompleteDay({ servedThrough: "2026-08-22T23:00:00.001Z", settleMs: DAY }), "2026-08-21T00:00:00.000Z");
  assert.equal(lastCompleteDay({ servedThrough: "garbage", settleMs: DAY }), null);
  assert.equal(LOOKBACK_DAYS, 91);
  assert.equal(BASELINE_WINDOWS, 4);
});

await test("[baseline] a missing hour on a COVERED day is zero; an UNCOVERED day is unknown, not zero", () => {
  const activity = new Map();
  const coverage = new Set();
  for (const day of eachDay(BASELINE_FROM, CURRENT.to)) {
    coverage.add(day);
    for (const hour of [10, 14, 18]) activity.set(plus(day, hour * HOUR), { state: "ok", value: 12 });
  }
  const quietDay = daysBefore(THROUGH, 3); // inside the current window, no hourly rows at all
  for (const hour of [10, 14, 18]) activity.delete(plus(quietDay, hour * HOUR));
  const withZero = interpret({ hourly: { activity, writes: new Map() }, coverage, generation: new Map(), computedThrough: THROUGH });
  // Covered and empty → the day counts as 0 and the window is still usable.
  assert.equal(withZero.context.currentWindow.events, 6 * 36);
  assert.equal(withZero.notStanding[STATEMENT_RESULT.ACTIVITY_LEVEL], NOT_STANDING_REASON.NOTHING_UNUSUAL,
    "one quiet day in a week is not a statement");
  // Uncovered → the window cannot be used and nothing is compared.
  coverage.delete(quietDay);
  const withHole = interpret({ hourly: { activity, writes: new Map() }, coverage, generation: new Map(), computedThrough: THROUGH });
  assert.equal(withHole.status, STATUS_TOKEN.HISTORY_GAP);
  assert.equal(withHole.notStanding[STATEMENT_RESULT.ACTIVITY_LEVEL], NOT_STANDING_REASON.HISTORY_GAP);
  assert.equal(withHole.statements.length, 0);
});

// ═══ §4 — the exit test, end to end through the real producer ═══════════════

await test("[exit] a Verse with enough history and a quiet week produces ONE statement, traceable to the rollup rows the real fold wrote", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });                // 252 requests a week, four weeks
  await h.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 1, hours: [9, 10, 11, 12] }); // 28 this week
  assert.equal((await h.attach()).ok, true);

  const run = await h.drain();
  assert.equal(run.ok, true, run.reason);
  assert.equal(run.state, RUN_STATE.INTERPRETED);
  assert.equal(run.computedThrough, THROUGH, "the last complete day comes from the pull's horizon");
  assert.deepEqual(run.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: STATEMENT_TOKEN.MUCH_QUIETER }]);
  assert.equal(run.status, STATUS_TOKEN.STATEMENTS);

  // TRACEABILITY: every number on the statement is recomputed from the rollup
  // rows the REAL fold wrote into the telemetry store.
  const current = h.rollupEvents(CURRENT.from, plus(CURRENT.to, DAY));
  const weekly = [1, 2, 3, 4].map((k) => h.rollupEvents(W(k).from, plus(W(k).to, DAY))).sort((a, b) => a - b);
  const median = (weekly[1] + weekly[2]) / 2;
  assert.equal(current, 28);
  assert.deepEqual(weekly, [252, 252, 252, 252]);
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].CURRENT), { state: "ok", value: current });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE), { state: "ok", value: Math.round(median) });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_LOW), { state: "ok", value: weekly[0] });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_HIGH), { state: "ok", value: weekly[3] });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_WEEKS), { state: "ok", value: 4 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].CONFIDENCE), { state: "ok", value: CONFIDENCE_TOKEN.HIGH });
  // The statement row names the window it is about.
  const row = h.resultRow(STATEMENT_RESULT.ACTIVITY_LEVEL);
  assert.equal(row.value_state_token, STATEMENT_TOKEN.MUCH_QUIETER);
  assert.equal(row.covers_from, CURRENT.from);
  assert.equal(row.covers_to, plus(CURRENT.to, DAY));
  // …and the baseline rows name theirs.
  assert.equal(h.resultRow(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE).covers_from, BASELINE_FROM);
  assert.equal(h.resultRow(E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE).covers_to, plus(BASELINE_TO, DAY));
  // The persisted series IS the fold's output, row for row.
  const seriesRows = [...h.store.__results.values()].filter((r) => r.result_key === SERIES_RESULT.ACTIVITY_EVENTS);
  assert.equal(seriesRows.length, 5 * 7 * 12 - 0 - (7 * 8), "one series row per hour the real fold wrote");
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATEMENTS), { state: "ok", value: 1 });
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATUS), { state: "ok", value: STATUS_TOKEN.STATEMENTS });
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 35 });
  // "Observed history since" is the first OBSERVED DAY, at day grain.
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_SINCE), { state: "ok", value: Date.parse(BASELINE_FROM) });
  // The other kinds are withdrawn with a reason, never absent.
  assert.deepEqual(h.envelopeOf(STATEMENT_RESULT.WRITES_TREND), { state: "not_applicable", reason: NOT_STANDING_REASON.NOTHING_TO_COMPARE });
  assert.deepEqual(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_SILENCE), { state: "not_applicable", reason: NOT_STANDING_REASON.NOTHING_UNUSUAL });
  assert.deepEqual(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_HOURS), { state: "not_applicable", reason: NOT_STANDING_REASON.NOTHING_UNUSUAL });
});

await test("[exit] a Verse with three days of history produces NO statements and says why", async () => {
  const h = harness();
  await h.steady({ fromIso: daysBefore(THROUGH, 2), toIso: THROUGH });
  assert.equal((await h.attach()).ok, true);
  const run = await h.drain();
  assert.equal(run.state, RUN_STATE.INTERPRETED);
  assert.equal(run.status, STATUS_TOKEN.INSUFFICIENT_HISTORY);
  assert.deepEqual(run.statements, []);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATUS), { state: "ok", value: STATUS_TOKEN.INSUFFICIENT_HISTORY });
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATEMENTS), { state: "ok", value: 0 });
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 3 });
  for (const key of [STATEMENT_RESULT.ACTIVITY_LEVEL, STATEMENT_RESULT.ACTIVITY_SILENCE, STATEMENT_RESULT.WRITES_TREND]) {
    assert.deepEqual(h.envelopeOf(key), { state: "not_applicable", reason: NOT_STANDING_REASON.INSUFFICIENT_HISTORY }, key);
    for (const evidenceKey of Object.values(E[key])) {
      assert.deepEqual(h.envelopeOf(evidenceKey), { state: "not_applicable", reason: NOT_STANDING_REASON.INSUFFICIENT_HISTORY }, evidenceKey);
    }
  }
  // Three days of activity is not enough for a profile either.
  assert.equal(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_HOURS).state, "not_applicable");
});

await test("[exit] a Verse behaving normally produces NOTHING — silence is the intended output, not a bug", async () => {
  const h = harness();
  await h.steady({ fromIso: daysBefore(THROUGH, 9 * 7 - 1), toIso: THROUGH }); // nine identical weeks
  assert.equal((await h.attach()).ok, true);
  const run = await h.drain();
  assert.equal(run.state, RUN_STATE.INTERPRETED);
  assert.equal(run.status, STATUS_TOKEN.NOTHING_UNUSUAL);
  assert.deepEqual(run.statements, []);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATEMENTS), { state: "ok", value: 0 });
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 63 });
  for (const key of STATEMENT_RESULT_KEYS) {
    const envelope = h.envelopeOf(key);
    assert.equal(envelope.state, "not_applicable", `${key} must be withdrawn, not absent and not a token`);
    assert.ok(
      [NOT_STANDING_REASON.NOTHING_UNUSUAL, NOT_STANDING_REASON.NOTHING_TO_COMPARE].includes(envelope.reason),
      `${key}: ${envelope.reason}`,
    );
  }
  assert.equal(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_LEVEL).reason, NOT_STANDING_REASON.NOTHING_UNUSUAL);
  // The panel read shows the silence AND the reason for it.
  const view = await h.outlet.readServices({ verseId: VERSE });
  const service = view.attached.find((s) => s.serviceKey === KEY);
  const standing = service.results.filter((r) => r.statement != null);
  assert.equal(standing.length, 0, "no sentence is offered to the owner");
  const status = service.results.find((r) => r.resultKey === INTERPRETATION_RESULT.STATUS);
  assert.deepEqual(status.envelope, { state: "ok", value: STATUS_TOKEN.NOTHING_UNUSUAL });
});

await test("[exit] a busier week says busier; a merely different week says nothing", async () => {
  const busy = harness();
  await busy.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });
  await busy.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 7 }); // 588 vs a median of 252
  await busy.attach();
  const busyRun = await busy.drain();
  assert.deepEqual(busyRun.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: STATEMENT_TOKEN.BUSIER }]);
  assert.deepEqual(busy.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].CURRENT), { state: "ok", value: 588 });

  const ordinary = harness();
  await ordinary.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });
  await ordinary.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 4 }); // 336: above every week, but not double
  await ordinary.attach();
  const ordinaryRun = await ordinary.drain();
  assert.deepEqual(ordinaryRun.statements, []);
  assert.equal(ordinaryRun.status, STATUS_TOKEN.NOTHING_UNUSUAL);
});

// ═══ §5 — the distinctions that produce false statements ═══════════════════

await test("[distinction] quiet-because-new and quiet-because-dead are opposite statements from similar numbers", async () => {
  // NEW: a Verse three days old with a little activity → no baseline, no claim.
  const fresh = harness();
  await fresh.steady({ fromIso: daysBefore(THROUGH, 2), toIso: THROUGH, perHour: 1, hours: [20] });
  await fresh.attach();
  const freshRun = await fresh.drain();
  assert.equal(freshRun.status, STATUS_TOKEN.INSUFFICIENT_HISTORY);
  assert.equal(fresh.envelopeOf(STATEMENT_RESULT.ACTIVITY_SILENCE).reason, NOT_STANDING_REASON.INSUFFICIENT_HISTORY);

  // DEAD: four steady weeks, then two weeks of nothing — on days the service
  // kept running (the daily sweep attested them).
  const dead = harness();
  await dead.steady({ fromIso: W(5).from, toIso: W(2).to });
  await dead.attach();
  await dead.attest(eachDay(W(1).from, W(0).to));
  const deadRun = await dead.drain();
  assert.equal(deadRun.state, RUN_STATE.INTERPRETED);
  assert.deepEqual(deadRun.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_SILENCE, token: STATEMENT_TOKEN.WENT_SILENT }]);
  assert.deepEqual(dead.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_SILENCE].WEEKS), { state: "ok", value: 2 });
  assert.deepEqual(dead.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_SILENCE].BASELINE), { state: "ok", value: 252 });
  assert.deepEqual(dead.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_SILENCE].CONFIDENCE), { state: "ok", value: CONFIDENCE_TOKEN.HIGH });
  // "Since" is the end of the last hour that had activity: Aug 4, 20:xx → 21:00Z.
  assert.deepEqual(dead.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_SILENCE].SINCE), { state: "ok", value: Date.parse(plus(W(2).to, 21 * HOUR)) });
  // A silent week is also "much quieter"; saying both would say one thing twice.
  assert.deepEqual(dead.envelopeOf(STATEMENT_RESULT.ACTIVITY_LEVEL), { state: "not_applicable", reason: NOT_STANDING_REASON.SUPERSEDED });
});

await test("[distinction] absent is not zero: an unattested silent fortnight is a GAP, an attested one is zero", async () => {
  const h = harness();
  await h.steady({ fromIso: W(5).from, toIso: W(2).to });
  await h.attach();
  // Nothing attests Aug 5–18: no served bucket fell on those days and the
  // service did not run on them.
  const run = await h.drain();
  assert.equal(run.status, STATUS_TOKEN.HISTORY_GAP);
  assert.deepEqual(run.statements, []);
  assert.deepEqual(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_SILENCE), { state: "not_applicable", reason: NOT_STANDING_REASON.HISTORY_GAP });
  // Now the sweeps that would have run are attested, and the silence becomes a claim.
  await h.attest(eachDay(W(1).from, W(0).to));
  h.advance(10_001);
  const again = await h.drain();
  assert.deepEqual(again.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_SILENCE, token: STATEMENT_TOKEN.WENT_SILENT }]);
});

await test("[distinction] a hole in the baseline blocks every comparison until the hole is covered", async () => {
  const h = harness();
  const hole = plus(W(3).from, 3 * DAY); // Jul 25: no events, no attestation
  for (const day of eachDay(BASELINE_FROM, CURRENT.to)) {
    if (day === hole) continue;
    await h.steady({ fromIso: day, toIso: day });
  }
  await h.attach();
  const run = await h.drain();
  assert.equal(run.status, STATUS_TOKEN.HISTORY_GAP);
  assert.equal(run.notStanding[STATEMENT_RESULT.ACTIVITY_LEVEL], NOT_STANDING_REASON.HISTORY_GAP);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 34 });
  // The sweep that ran on Jul 25 is attested after all → the day is a covered zero and the week compares again.
  await h.attest([hole]);
  h.advance(10_001);
  const again = await h.drain();
  assert.equal(again.status, STATUS_TOKEN.NOTHING_UNUSUAL);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 35 });
});

await test("[distinction] two recipe generations are two Verses wearing one name — no trend crosses the boundary", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: daysBefore(BASELINE_TO, 1), recipeInstanceId: INSTANCE });
  // The migration day carries both generations…
  await h.steady({ fromIso: BASELINE_TO, toIso: BASELINE_TO, recipeInstanceId: INSTANCE, hours: [9, 10, 11] });
  await h.steady({ fromIso: BASELINE_TO, toIso: BASELINE_TO, recipeInstanceId: INSTANCE_B, hours: [12, 13, 14] });
  // …and the current week is the new generation, a quarter as busy.
  await h.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, recipeInstanceId: INSTANCE_B, perHour: 1, hours: [9, 10, 11, 12, 13, 14] });
  await h.attach();
  const run = await h.drain();
  assert.equal(run.status, STATUS_TOKEN.GENERATION_CHANGED);
  assert.deepEqual(run.statements, [], "a quarter of a different Verse's activity is not 'much quieter'");
  assert.equal(run.notStanding[STATEMENT_RESULT.ACTIVITY_LEVEL], NOT_STANDING_REASON.GENERATION_CHANGED);
  const generationRows = [...h.store.__results.values()].filter((r) => r.result_key === SERIES_RESULT.GENERATION);
  const onMigrationDay = generationRows.find((r) => r.bucket_start === BASELINE_TO);
  assert.equal(onMigrationDay.value_state_token, MIXED_GENERATION_TOKEN);
  const tokens = new Set(generationRows.map((r) => r.value_state_token));
  assert.equal(tokens.size, 3, "old generation, new generation, and the mixed day");
});

await test("[distinction] slices do not sum: the writes series equals the whole with message writes sliced by channel", async () => {
  const h = harness();
  const at = plus(CURRENT.from, 10 * HOUR);
  await h.write(at, { channelId: 35 });
  await h.write(plus(at, 60_000), { channelId: 35 });
  await h.write(plus(at, 120_000), { channelId: 70 });
  await h.write(plus(at, 180_000)); // lands in the reserved `none`
  // The REAL fold wrote the whole row plus three slices for this hour.
  const rows = [...h.telemetry.state.rollups.values()].filter((r) => r.metric_key === "health.message-writes");
  assert.equal(rows.length, 4);
  await h.attach();
  await h.drain();
  const series = [...h.store.__results.values()].filter((r) => r.result_key === SERIES_RESULT.WRITES_SUCCEEDED);
  assert.equal(series.length, 1);
  assert.equal(series[0].value_numeric, 4, "4, not 4 + 2 + 1 + 1");
});

await test("[distinction] an unavailable (source_truncated) hour makes its window unusable — never a zero", async () => {
  const truncatedHour = plus(daysBefore(THROUGH, 4), 10 * HOUR);
  const h = harness({ truncatedHours: new Set([truncatedHour]) });
  await h.steady({ fromIso: BASELINE_FROM, toIso: CURRENT.to });
  const truncated = [...h.telemetry.state.rollups.values()].find((r) => r.metric_key === "activity.requests" && r.bucket_start === truncatedHour);
  assert.equal(truncated.value_state, "unavailable", "the REAL fold marked the hour");
  assert.equal(truncated.reason, "source_truncated");
  await h.attach();
  const run = await h.drain();
  assert.equal(run.status, STATUS_TOKEN.HISTORY_GAP);
  assert.equal(run.notStanding[STATEMENT_RESULT.ACTIVITY_LEVEL], NOT_STANDING_REASON.SOURCE_UNAVAILABLE);
  const seriesRow = h.resultRow(SERIES_RESULT.ACTIVITY_EVENTS, "hour") && [...h.store.__results.values()]
    .find((r) => r.result_key === SERIES_RESULT.ACTIVITY_EVENTS && r.bucket_start === truncatedHour);
  assert.equal(seriesRow.value_state, "unavailable");
  assert.equal(seriesRow.reason, "source_truncated");
});

// ═══ §6 — trend and profile ═════════════════════════════════════════════════

await test("[trend] writes falling week over week to a quarter says slowing, with high confidence", async () => {
  const h = harness();
  // Oldest → newest: 84, 63, 42, 21 successful writes a week.
  for (const [k, perHour] of [[3, 4], [2, 3], [1, 2], [0, 1]]) {
    await h.steady({ fromIso: W(k).from, toIso: W(k).to, kind: "write", perHour, hours: [10, 14, 18] });
  }
  await h.attach();
  const run = await h.drain();
  assert.deepEqual(run.statements, [{ resultKey: STATEMENT_RESULT.WRITES_TREND, token: STATEMENT_TOKEN.SLOWING }]);
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.WRITES_TREND].FIRST), { state: "ok", value: 84 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.WRITES_TREND].LAST), { state: "ok", value: 21 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.WRITES_TREND].WEEKS), { state: "ok", value: 4 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.WRITES_TREND].CONFIDENCE), { state: "ok", value: CONFIDENCE_TOKEN.HIGH });
  // A trend needs four windows; a deviation needs five. Four weeks of history
  // is enough for the one and honestly not enough for the other.
  assert.equal(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_LEVEL).reason, NOT_STANDING_REASON.INSUFFICIENT_HISTORY);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_DAYS), { state: "ok", value: 28 });
});

await test("[profile] activity concentrated in four evening hours is described, with the window start as a timestamp", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: CURRENT.to, perHour: 9, hours: [20, 21, 22, 23] });
  await h.attach();
  const run = await h.drain();
  assert.deepEqual(run.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_HOURS, token: STATEMENT_TOKEN.CONCENTRATED }]);
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_HOURS].WINDOW_START), { state: "ok", value: Date.parse(plus(THROUGH, 20 * HOUR)) });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_HOURS].WINDOW_HOURS), { state: "ok", value: 4 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_HOURS].SHARE_PERCENT), { state: "ok", value: 100 });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_HOURS].EVENTS), { state: "ok", value: 35 * 36 });
  // Steady weeks: the deviation kinds are silent beside the profile.
  assert.equal(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_LEVEL).reason, NOT_STANDING_REASON.NOTHING_UNUSUAL);
  const view = await h.outlet.readServices({ verseId: VERSE });
  const profile = view.attached[0].results.find((r) => r.resultKey === STATEMENT_RESULT.ACTIVITY_HOURS);
  assert.equal(profile.statement.category, "profile");
});

// ═══ §7 — the stream ════════════════════════════════════════════════════════

await test("[stream] a failed series publish acknowledges nothing, and the same buckets are served again", async () => {
  const h = harness({ failOnce: new Set(["upsertResults"]) });
  await h.steady({ fromIso: daysBefore(THROUGH, 1), toIso: THROUGH });
  await h.attach();
  const first = await h.runner.runOnce({ verseId: VERSE });
  assert.equal(first.ok, false);
  assert.equal(first.state, RUN_STATE.FAILED);
  assert.equal(first.step, "series_publish");
  const tapAfterFailure = h.tap();
  assert.equal(tapAfterFailure.cursor_seq ?? null, null, "the cursor did not move");
  assert.ok(tapAfterFailure.served_through_seq, "only the high-water mark was recorded");
  h.advance(10_001);
  const second = await h.drain();
  assert.equal(second.state, RUN_STATE.INTERPRETED);
  assert.equal(h.tap().cursor_seq, tapAfterFailure.served_through_seq, "the re-served batch was acknowledged this time");
});

await test("[stream] while catching up no statement is computed; once caught up, it is", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });
  await h.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 1, hours: [9, 10, 11, 12] });
  await h.attach();
  await h.store.upsertTap({ verse_id: VERSE, service_key: KEY, class_key: DATA_CLASS.ROLLUPS, max_batch: 40 });
  const first = await h.runner.runOnce({ verseId: VERSE });
  assert.equal(first.state, RUN_STATE.CATCHING_UP);
  assert.equal(first.moreAvailable, true);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATUS), { state: "ok", value: STATUS_TOKEN.CATCHING_UP });
  assert.equal(h.resultRow(STATEMENT_RESULT.ACTIVITY_LEVEL), undefined, "no statement over a half-consumed window");
  h.advance(10_001);
  const done = await h.drain(200);
  assert.equal(done.state, RUN_STATE.INTERPRETED);
  assert.deepEqual(done.statements, [{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: STATEMENT_TOKEN.MUCH_QUIETER }]);
});

await test("[stream] a replay gap is acknowledged, withdraws every statement, and says history_gap", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });
  await h.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 1, hours: [9, 10, 11, 12] });
  await h.attach();
  const settled = await h.drain();
  assert.equal(settled.statements.length, 1, "a statement stands before the gap");
  // The service was away for 500 days against a 400-day class.
  await h.store.upsertTap({
    verse_id: VERSE, service_key: KEY, class_key: DATA_CLASS.ROLLUPS,
    cursor_at: new Date(NOW.getTime() - 500 * DAY).toISOString(), cursor_seq: null, last_served_at: null,
  });
  const gapped = await h.runner.runOnce({ verseId: VERSE });
  assert.equal(gapped.state, RUN_STATE.GAP);
  assert.equal(gapped.gapAcknowledged, true);
  assert.ok(gapped.missedFrom < gapped.missedThrough);
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.STATUS), { state: "ok", value: STATUS_TOKEN.HISTORY_GAP });
  assert.deepEqual(h.envelopeOf(STATEMENT_RESULT.ACTIVITY_LEVEL), { state: "not_applicable", reason: NOT_STANDING_REASON.HISTORY_GAP });
  assert.deepEqual(h.envelopeOf(E[STATEMENT_RESULT.ACTIVITY_LEVEL].CURRENT), { state: "not_applicable", reason: NOT_STANDING_REASON.HISTORY_GAP });
  // The Verse keeps the receipt, and service resumes from the window floor.
  const view = await h.outlet.readServices({ verseId: VERSE });
  const tapHealth = view.attached[0].taps[0];
  assert.ok(tapHealth.gapAcknowledgedAt && tapHealth.gapMissedFrom && tapHealth.gapMissedThrough);
  h.advance(10_001);
  const resumed = await h.drain();
  assert.equal(resumed.state, RUN_STATE.INTERPRETED);
});

await test("[stream] the cursor advances by bucket, the daily attestation is written even for an empty pull, and every row is a declared key", async () => {
  const h = harness();
  await h.attach();
  const empty = await h.runner.runOnce({ verseId: VERSE });
  assert.equal(empty.state, RUN_STATE.INTERPRETED);
  assert.equal(empty.served, 0);
  assert.equal(empty.status, STATUS_TOKEN.INSUFFICIENT_HISTORY);
  const coverage = h.resultRow(SERIES_RESULT.COVERAGE, "day");
  assert.equal(coverage.bucket_start, dayIso(NOW.toISOString()), "the run day is attested");
  assert.deepEqual(h.envelopeOf(INTERPRETATION_RESULT.HISTORY_SINCE), { state: "unavailable", reason: "no_history" });

  await h.steady({ fromIso: daysBefore(THROUGH, 1), toIso: THROUGH });
  h.advance(10_001);
  const served = await h.drain();
  assert.equal(served.served, 2 * 12);
  assert.equal(h.tap().cursor_seq, Date.parse(plus(THROUGH, 20 * HOUR)), "positioned on the last bucket's epoch-ms");
  const declared = new Set(PRODUCTION_SERVICE_REGISTRY.resolve(KEY).results.map((r) => r.resultKey));
  for (const row of h.store.__results.values()) assert.ok(declared.has(row.result_key), `${row.result_key} is not declared`);
});

// ═══ §8 — the panel read and the hydrant ════════════════════════════════════

await test("[read] the panel read lists current rows only and carries the statement's prose from the declaration", async () => {
  const h = harness();
  await h.steady({ fromIso: BASELINE_FROM, toIso: BASELINE_TO });
  await h.steady({ fromIso: CURRENT.from, toIso: CURRENT.to, perHour: 1, hours: [9, 10, 11, 12] });
  await h.attach();
  await h.drain();
  const view = await h.outlet.readServices({ verseId: VERSE });
  const service = view.attached.find((s) => s.serviceKey === KEY);
  assert.equal(service.label, "Analytics insights");
  assert.ok(service.results.every((r) => r.bucketKind === "current"), "no series row reaches the panel");
  const statement = service.results.find((r) => r.resultKey === STATEMENT_RESULT.ACTIVITY_LEVEL);
  const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(KEY);
  const declared = declaredStatementFor(declaration, STATEMENT_RESULT.ACTIVITY_LEVEL, STATEMENT_TOKEN.MUCH_QUIETER);
  assert.equal(statement.statement.text, declared.text);
  assert.equal(statement.statement.category, "deviation");
  assert.deepEqual([...statement.statement.evidence], [...declared.evidence]);
  assert.equal(statement.statement.about.metricKey, "activity.requests");
  // A status token is a token, not a sentence.
  const status = service.results.find((r) => r.resultKey === INTERPRETATION_RESULT.STATUS);
  assert.equal(status.statement, null);
  assert.equal(status.envelope.value, STATUS_TOKEN.STATEMENTS);
  // The evidence rows beside it are plain three-state values the panel already renders.
  const current = service.results.find((r) => r.resultKey === E[STATEMENT_RESULT.ACTIVITY_LEVEL].CURRENT);
  assert.deepEqual(current.envelope, { state: "ok", value: 28 });
  assert.equal(current.kind, "counter");
});

await test("[read] a service reads back its own rows through the hydrant, and is refused by name when paused or detached", async () => {
  const h = harness();
  await h.attach();
  await h.runner.runOnce({ verseId: VERSE });
  const own = await h.outlet.readOwnResults({ verseId: VERSE, serviceKey: KEY, bucketKinds: ["day"] });
  assert.equal(own.ok, true);
  assert.equal(own.results.length, 1);
  assert.equal(own.results[0].resultKey, SERIES_RESULT.COVERAGE);
  // The store serves PostgREST's spelling of the instant; the hydrant hands the
  // service back the canonical one it wrote. The live run that found this read
  // 364 rows and matched none of them.
  const raw = await h.store.listResults({ verseId: VERSE, serviceKey: KEY, bucketKinds: ["day"] });
  assert.match(raw.results[0].bucket_start, /\+00:00$/, "the fixture must serve what PostgREST serves");
  assert.equal(own.results[0].bucketStart, dayIso(NOW.toISOString()), "…and the view must canonicalise it");
  assert.match(own.results[0].bucketStart, /\.000Z$/);
  const other = await h.outlet.readOwnResults({ verseId: VERSE, serviceKey: "moderation_pipeline" });
  assert.equal(other.reason, OUTLET_REFUSAL.NOT_ATTACHED, "another service's rows are read only through that service's own binding");
  await h.outlet.pause({ verseId: VERSE, serviceKey: KEY, initiator: "owner", actor: "user:7", actorUserId: 7 });
  assert.equal((await h.outlet.readOwnResults({ verseId: VERSE, serviceKey: KEY })).reason, OUTLET_REFUSAL.BINDING_PAUSED);
  h.advance(10_001);
  const paused = await h.runner.runOnce({ verseId: VERSE });
  assert.equal(paused.ok, false);
  assert.equal(paused.reason, OUTLET_REFUSAL.BINDING_PAUSED);
  await h.outlet.resume({ verseId: VERSE, serviceKey: KEY, initiator: "owner", actor: "user:7", actorUserId: 7 });
  await h.outlet.detach({ verseId: VERSE, serviceKey: KEY, initiator: "owner", actor: "user:7", actorUserId: 7 });
  assert.equal((await h.outlet.readOwnResults({ verseId: VERSE, serviceKey: KEY })).reason, OUTLET_REFUSAL.BINDING_DETACHED);
  // Results survive detach — they are the Verse's data.
  const view = await h.outlet.readServices({ verseId: VERSE });
  assert.ok(view.attached[0].results.length > 0);
});

await test("[read] a tap for activity is refused by name — the service cannot obtain actor identity by asking differently", async () => {
  const h = harness();
  await h.attach();
  const refused = await h.outlet.pull({ verseId: VERSE, serviceKey: KEY, classKey: DATA_CLASS.ACTIVITY });
  assert.equal(refused.state, PULL_STATE.REFUSED);
  assert.equal(refused.reason, OUTLET_REFUSAL.CLASS_NOT_GRANTED);
  for (const classKey of [DATA_CLASS.OPERATIONS, DATA_CLASS.CONTENT]) {
    assert.equal((await h.outlet.pull({ verseId: VERSE, serviceKey: KEY, classKey })).reason, OUTLET_REFUSAL.CLASS_NOT_GRANTED);
  }
});

// ═══ §9 — the scheduler ═════════════════════════════════════════════════════

await test("[scheduler] start is idempotent, arms one boot sweep and one daily interval, and stop disarms both", async () => {
  const timers = [];
  const repeats = [];
  const calls = [];
  const scheduler = createInterpretationScheduler({
    runner: { runOnce: async () => ({ ok: true, state: RUN_STATE.INTERPRETED, statements: [] }) },
    db: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: async () => { calls.push("list"); return { data: [], error: null }; } }) }) }) }) }) },
    logger: silentLogger,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimer: (id) => { timers[id - 1].cleared = true; },
    setRepeating: (fn, ms) => { repeats.push({ fn, ms }); return repeats.length; },
    clearRepeating: (id) => { repeats[id - 1].cleared = true; },
    sleep: async () => {},
  });
  scheduler.start();
  scheduler.start();
  assert.equal(timers.length, 1, "one boot sweep");
  assert.equal(repeats.length, 1, "one interval");
  assert.equal(repeats[0].ms, DAY);
  assert.equal(scheduler.isArmed(), true);
  await timers[0].fn();
  // SR-TEST-INH-01 (turn 29): the boot timer starts the sweep (`void sweep()`),
  // and since dfbf64d8 (1 Sep) the sweep first awaits the durable operator-pause
  // read, so the list happens a tick later. Wait for it (bounded) instead of
  // asserting before the sweep reaches the query.
  for (let i = 0; i < 200 && calls.length === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(calls, ["list"], "the boot sweep listed the bindings");
  scheduler.stop();
  assert.equal(repeats[0].cleared, true);
  assert.equal(scheduler.isArmed(), false);
});

await test("[scheduler] a sweep drains a Verse through throttle and catch-up, and reports binding_list_failed honestly", async () => {
  const sequence = [
    { ok: true, state: RUN_STATE.CATCHING_UP, moreAvailable: true },
    { ok: true, state: RUN_STATE.THROTTLED, retryAfterMs: 4_000 },
    { ok: true, state: RUN_STATE.INTERPRETED, status: STATUS_TOKEN.STATEMENTS, statements: [{ resultKey: "x", token: "y" }], historyDays: 40 },
  ];
  const slept = [];
  let listed = { data: [{ verse_id: 900 }, { verse_id: 901 }], error: null };
  const db = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: async () => listed }) }) }) }) }) };
  const runs = [];
  const scheduler = createInterpretationScheduler({
    runner: { runOnce: async ({ verseId }) => { runs.push(verseId); return verseId === 900 ? sequence.shift() : { ok: false, state: RUN_STATE.REFUSED, reason: OUTLET_REFUSAL.NOT_ATTACHED }; } },
    db, logger: silentLogger, sleep: async (ms) => { slept.push(ms); },
  });
  const sweep = await scheduler.sweepBoundVerses();
  assert.deepEqual(sweep, { ok: true, bound: 2, passes: 2, interpreted: 1, withStatements: 1 });
  assert.deepEqual(runs, [900, 900, 900, 901], "three pulls drained Verse 900; the unbound Verse cost one refused pull");
  assert.deepEqual(slept, [4_000], "the throttle was honoured, not fought");
  listed = { data: null, error: new Error("forced") };
  const failedSweep = await scheduler.sweepBoundVerses();
  assert.equal(failedSweep.ok, false);
  assert.equal(failedSweep.code, "binding_list_failed");
});

// ═══ §10 — isolation and the absence of a migration ════════════════════════

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => (line.indexOf("//") === -1 ? line : line.slice(0, line.indexOf("//"))))
    .join("\n");
}

await test("[isolation] the service names no recipe, no dimension, no member, and no channel", () => {
  const dir = resolve(ROOT, "backend-logic/verseArch/interpretationService");
  for (const name of readdirSync(dir)) {
    const code = stripComments(readFileSync(resolve(dir, name), "utf8"));
    for (const token of ["channel_hub", "showcase_wall", "open_hours", "discovery_loop", "collection_atlas", "hearth",
      "recipe_key", "recipeKey", "recipe_instance_id", "recipeInstanceId", "metricDimensions", "dimensionForMetric"]) {
      assert.ok(!new RegExp(`\\b${token}\\b`).test(code), `${name} names ${token}`);
    }
    assert.ok(!/["']channel["']/.test(code), `${name} names a dimension`);
    assert.ok(!/\bmember\b/i.test(code.replace(/platform\.members\.active/g, "")), `${name} speaks of members`);
  }
  // And the token lists the 5a isolation grep guards include this service.
  const grep = readFileSync(resolve(ROOT, "backend-logic/tests/serviceBindingContract.mjs"), "utf8");
  assert.match(grep, /"analytics_insights"/);
});

await test("[isolation] service reads are frozen separately and their declared placement hosts contain no service identity", async () => {
  const { buildDestinationBehaviour } = await import("./commandPanelFreeze/destinations.mjs");
  const destinations = buildDestinationBehaviour().embedded;
  const insights = destinations.insights;
  const services = destinations.serviceLifecycle;
  assert.ok(insights.found);
  assert.ok(insights.http.direct.some((c) => c.method === "GET" && c.url === "/verses/:x/operational-telemetry"));
  assert.equal(insights.http.direct.some((c) => c.url === "/verses/:x/services"), false,
    "Insights must remain a reading surface without service lifecycle reads");
  assert.equal(insights.http.direct.some((c) => c.method !== "GET"), false, "Insights makes no write");
  assert.ok(services.found);
  assert.ok(services.http.direct.some((c) => c.method === "GET" && c.url === "/verses/:x/services"),
    "the classifier must record the shared attached-services read");
  assert.ok(services.http.viaImportedHelper.includes("useVerseServices"));

  const analyticsHost = stripComments(readFileSync(resolve(ROOT, "rora-frontend/src/blocks/features/commandPanelTelemetrySections.jsx"), "utf8"));
  const panelHost = stripComments(readFileSync(resolve(ROOT, "rora-frontend/src/blocks/features/commandPanelBlock.jsx"), "utf8"));
  assert.match(analyticsHost, /CommandPanelServicesForSection section="analytics"/);
  assert.match(panelHost, /CommandPanelServicesForSection section="moderation"/);
  // The render is service-neutral: every panel file, including the new block,
  // is scanned by 5a's grep for every service key that exists; here the same
  // check is made against the new file directly so a rename cannot hide it.
  const block = stripComments(readFileSync(resolve(ROOT, "rora-frontend/src/blocks/features/commandPanelServices.jsx"), "utf8"));
  for (const token of ["analytics_insights", "moderation_pipeline", "deep_analytics", "pulse", "watcher"]) {
    assert.ok(!new RegExp(`\\b${token}\\b`).test(block), `commandPanelServices.jsx names ${token}`);
  }
  assert.ok(!/statement\.(activity|writes)|interpretation\./.test(block), "the render knows no result key either");
  // A withdrawn statement renders as silence: not_applicable rows are omitted from the value grid.
  assert.match(block, /telemetryEnvelopeState\(row\.envelope\) !== "not_applicable"/);
});

await test("[artifact] this phase ships no migration — a data class is a registration, a service is a declaration", () => {
  const sqlDir = resolve(ROOT, "backend-logic/scripts/sql");
  for (const name of readdirSync(sqlDir)) {
    const sql = readFileSync(resolve(sqlDir, name), "utf8");
    assert.ok(!/analytics_insights|interpretation/i.test(sql), `${name} mentions this phase`);
  }
  // The series and statement rows fit the 5a result table as shipped: keys match
  // its format CHECK, tokens match its token CHECK, grains are its grains.
  const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(KEY);
  for (const result of declaration.results) assert.match(result.resultKey, /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
  for (const statement of declaration.statements) assert.match(statement.token, /^[a-z][a-z0-9_]{0,63}$/);
  for (const token of [...Object.values(STATUS_TOKEN), ...Object.values(NOT_STANDING_REASON), ...Object.values(CONFIDENCE_TOKEN), MIXED_GENERATION_TOKEN]) {
    assert.match(token, /^[a-z][a-z0-9_]{0,63}$/);
  }
  assert.equal(MIN_BASELINE_MEDIAN, 20);
});

process.stdout.write(`\nInterpretation layer (Phase 5d) — ${passed}/${passed + failed} passed\n`);
if (failed > 0) {
  process.stderr.write(`\nFailures:\n${failures.map((name) => `  - ${name}`).join("\n")}\n`);
  process.exit(1);
}
