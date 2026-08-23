#!/usr/bin/env node
// Command Panel V2 — Phase 5b. Content events, the `content` class, and
// moderation as a bound service.
//
// THE EXIT TEST, AS ASSERTIONS:
//
//   A Verse bound to the moderation service receives content events it did not
//   previously emit, the service evaluates them without knowing what recipe
//   produced them, findings land in the existing moderation tables, and a
//   summary renders in the panel — with no panel or compiler code naming the
//   service, and no write authority granted through the tap.
//
// Plus the two things the brief demands beyond it:
//
//   * UNREVIEWED IS NOT APPROVED. With the classifier unavailable, content
//     arrives, the cursor does not advance, and the panel can say the content
//     is unreviewed rather than showing nothing or showing it as clean.
//   * THE SERVICE CANNOT ACT THROUGH THE TAP. A bound moderation service holds
//     no capability to hide, remove or resolve anything, and its findings reach
//     the moderation tables only through the canonical writer a human uses.
//
// FIXTURE DISCIPLINE, inherited from 5a and Phase 0a. Every registry here is
// the REAL one; the in-memory store implements the model interface and nothing
// else; and the shapes the store cannot enforce (CHECK constraints, the
// identity column, index shape) are proven against a real PostgreSQL by
// `contentEventsPgProof.mjs` rather than asserted here.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ATTACHMENT_MODE,
  DATA_CLASS,
  DATA_CLASS_DESCRIPTORS,
  DATA_CLASS_KEYS,
  OUTLET_REFUSAL,
  PULL_STATE,
  RESULT_KIND_KEYS,
  planAcknowledgement,
  planPull,
} from "../verseArch/serviceOutlet/serviceOutletContract.js";
import { PRODUCTION_SERVICE_REGISTRY } from "../verseArch/serviceOutlet/serviceRegistry.js";
import { CLASS_EVENT_FAMILIES, createOutletProducers } from "../verseArch/serviceOutlet/serviceOutletProducers.js";
import { createServiceOutlet } from "../verseArch/serviceOutlet/serviceOutletService.js";
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  CONTENT_KIND_KEYS,
  OPERATIONAL_EVENT_FAMILY,
  OPERATIONAL_EVENT_NAME,
  contentEventNameFor,
} from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import { makeContentEventEmitter } from "../verseArch/operationalTelemetry/contentEventEmitter.js";
import { makeOperationalTelemetryService } from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import {
  CLASSIFIER_STATE,
  MODERATION_RESULT,
  MODERATION_SERVICE_DECLARATION,
  MODERATION_SERVICE_KEY,
} from "../verseArch/moderationService/moderationServiceDeclaration.js";
import { createModerationServiceRunner } from "../verseArch/moderationService/moderationServiceRunner.js";
import { createModerationFindingWriter, FILING_STATE } from "../verseArch/moderationService/moderationFindingWriter.js";
import { createModerationClassifier, VERDICT } from "../verseArch/moderationService/moderationClassifier.js";
import { RESOLUTION, REPORT_TARGET_FOR_KIND } from "../verseArch/moderationService/moderationContentResolver.js";
import { VERSE_MODERATION_TARGET_TYPES } from "../verseArch/schemas/verseModerationReportCreateSchema.js";
import { CAPABILITY_KEYS } from "../verseArch/authority/verseAuthority.js";
import * as moderationServiceModule from "../verseArch/moderationService/moderationServiceRunner.js";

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
const T0 = Date.parse("2026-08-19T12:00:00.000Z");
const iso = (offsetMs) => new Date(T0 + offsetMs).toISOString();

// ─── The in-memory outlet store ─────────────────────────────────────────────
// Implements the model interface and nothing else. Ordering is by `event_seq`,
// exactly as the shipped SQL orders it.

let fixtureSeq = 0;
function contentEvent({ id, at, kind = CONTENT_KIND.POST, contentId, change = CONTENT_CHANGE.CREATED, actorUserId = 41 }) {
  fixtureSeq += 1;
  return {
    id,
    event_seq: fixtureSeq,
    verse_id: 900,
    event_family: OPERATIONAL_EVENT_FAMILY.CONTENT,
    event_name: contentEventNameFor(change),
    target_type: "verse",
    target_key: kind,
    outcome_class: "neutral",
    outcome: "observed",
    actor_user_id: actorUserId,
    actor_subaccount_id: 77,
    duration_ms: null,
    event_value: null,
    metadata: { content_kind: kind, content_id: String(contentId), content_change: change },
    created_at: at,
  };
}

function createStore({ events = [] } = {}) {
  const bindings = new Map();
  const taps = new Map();
  const results = new Map();
  const bindingKey = (v, s) => `${v} ${s}`;
  const tapKey = (v, s, c) => `${v} ${s} ${c}`;

  return {
    __bindings: bindings, __taps: taps, __results: results, __events: events,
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
        attached_at: current?.attached_at ?? iso(0),
        state_changed_at: iso(0),
      };
      bindings.set(key, row);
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
      for (const row of rows) {
        results.set(`${row.verse_id} ${row.service_key} ${row.result_key} ${row.bucket_kind} ${row.bucket_start}`,
          { ...row });
      }
      return { ok: true, results: rows };
    },
    async listResults({ verseId, serviceKey = null }) {
      return {
        ok: true,
        results: [...results.values()].filter((r) => Number(r.verse_id) === Number(verseId)
          && (serviceKey == null || r.service_key === serviceKey)),
      };
    },
    async listOutletEvents({ verseId, families, from, fromSeq, through, limit }) {
      const fromIso = new Date(from).toISOString();
      const throughIso = new Date(through).toISOString();
      const rows = events
        .filter((r) => Number(r.verse_id) === Number(verseId)
          && families.includes(r.event_family)
          && r.created_at >= fromIso && r.created_at < throughIso)
        .sort((a, b) => Number(a.event_seq) - Number(b.event_seq))
        .filter((r) => fromSeq == null || Number(r.event_seq) > Number(fromSeq));
      const size = Math.max(1, Number(limit) || 1);
      return { ok: true, events: rows.slice(0, size), truncated: rows.length > size };
    },
  };
}

function outletFor(store, { now = () => new Date(T0 + 60_000) } = {}) {
  return createServiceOutlet({
    model: store,
    registry: PRODUCTION_SERVICE_REGISTRY,
    producers: createOutletProducers({ model: store }),
    logger: silentLogger,
    clock: now,
  });
}

async function attachModeration(outlet) {
  return outlet.attach({
    verseId: 900,
    serviceKey: MODERATION_SERVICE_KEY,
    grantedClasses: null,
    initiator: "owner",
    actor: "user:7",
    actorUserId: 7,
  });
}

// ═══ §1 — the content vocabulary ════════════════════════════════════════════

await test("[vocab] content is a family, three named events, and exactly the kinds a finding can point at", () => {
  assert.equal(OPERATIONAL_EVENT_FAMILY.CONTENT, "content");
  assert.equal(contentEventNameFor(CONTENT_CHANGE.CREATED), OPERATIONAL_EVENT_NAME.CONTENT_CREATED);
  assert.equal(contentEventNameFor(CONTENT_CHANGE.UPDATED), OPERATIONAL_EVENT_NAME.CONTENT_UPDATED);
  assert.equal(contentEventNameFor(CONTENT_CHANGE.REMOVED), OPERATIONAL_EVENT_NAME.CONTENT_REMOVED);
  assert.equal(contentEventNameFor("invented"), null);

  // PHASE 5b.1 — the set is still bounded by what the LIVE
  // `verse_moderation_reports` target CHECK admits; that CHECK just got wider.
  // Observing content nobody can file a finding against would be the
  // declared-but-unsupplied defect one layer along, so these two lists must
  // stay in step — asserted directly below.
  assert.deepEqual(CONTENT_KIND_KEYS, [
    "cadence", "hearth_drop", "message", "post",
    "presence_trace", "prompt", "prompt_response", "resource",
  ]);

  // THE INVARIANT THAT KEEPS THE BOUND HONEST: every kind the content class can
  // serve must have a report target it can be filed against. If a future phase
  // adds a kind and forgets the target map, this fails rather than shipping a
  // consumer that can evaluate an item nobody can act on.
  for (const kind of CONTENT_KIND_KEYS) {
    assert.ok(REPORT_TARGET_FOR_KIND[kind],
      `${kind} is emitted but has no moderation report target`);
    // …and every one of those targets must be admitted by the request schema,
    // which is the gate a human report passes through first.
    assert.ok(VERSE_MODERATION_TARGET_TYPES.includes(REPORT_TARGET_FOR_KIND[kind]),
      `${REPORT_TARGET_FOR_KIND[kind]} is not accepted by the report request schema`);
  }
});

await test("[vocab] the widened family CHECK is in the artifact, and the artifact alters only what it says it does", () => {
  const sql = readFileSync(
    resolve(ROOT, "backend-logic/scripts/sql/2026-08-19_command_panel_content_events.sql"), "utf8");
  assert.match(sql, /check \(event_family in \('activity', 'entity', 'health', 'command', 'content'\)\)/);
  assert.match(sql, /add column event_seq bigint generated always as identity/);
  assert.match(sql, /add column if not exists cursor_seq bigint/);
  assert.match(sql, /add column if not exists served_through_seq bigint/);
  // No backfill, ever.
  const body = sql.split("\n").map((l) => { const i = l.indexOf("--"); return i === -1 ? l : l.slice(0, i); }).join("\n");
  assert.ok(!/\binsert into\b/i.test(body), "the migration writes no row");
  assert.ok(!/\bupdate public\./i.test(body), "the migration writes no row");
  assert.ok(!/drop column|drop table/i.test(body));
});

// ═══ §2 — the `content` class ═══════════════════════════════════════════════

await test("[class] content is a registration: a descriptor plus a producer mapping, no schema of its own", () => {
  const descriptor = DATA_CLASS_DESCRIPTORS[DATA_CLASS.CONTENT];
  assert.ok(descriptor, "content must be a registered class");
  // PHASE 5c — one deliberate diff. `rollups` joined the registry, and this
  // assertion is the reason it is worth pinning the FULL key set rather than
  // just checking `content` is present: a new class must be a decision somebody
  // made, visible as a failing test, never something that appears.
  assert.deepEqual(DATA_CLASS_KEYS, ["activity", "content", "operations", "rollups"]);
  // …and it must not have been registered by widening the event-family map. Its
  // producer is a different table, which is what makes it the first real test of
  // 5a's claim that a class is a registration.
  assert.ok(!Object.hasOwn(CLASS_EVENT_FAMILIES, "rollups"),
    "rollups reads verse_operational_rollups, not the event store");
  assert.deepEqual([...CLASS_EVENT_FAMILIES[DATA_CLASS.CONTENT]], ["content"]);

  // A class may never promise more than its producer retains.
  assert.equal(descriptor.replayWindowMs, DATA_CLASS_DESCRIPTORS[DATA_CLASS.OPERATIONS].replayWindowMs,
    "content inherits verse_operational_events' 90 days, exactly as the other two do");

  // Actor identity is SERVED, decided rather than inherited: a finding must be
  // able to name who published the item.
  assert.equal(descriptor.carriesActorIdentity, true);

  // Tighter bounds than the other classes, because a consumer of this class
  // does per-item work behind every pull.
  assert.ok(descriptor.defaultMaxBatch < DATA_CLASS_DESCRIPTORS[DATA_CLASS.ACTIVITY].defaultMaxBatch);
});

await test("[class] the class key set and the actor-capability key set stay disjoint", () => {
  // Phase 1's finding, still holding with a third class: these differ by
  // SUBJECT. Adding `content` must not have introduced a key that answers both.
  for (const classKey of DATA_CLASS_KEYS) {
    assert.ok(!CAPABILITY_KEYS.includes(classKey), `${classKey} is also a capability key`);
  }
});

await test("[class] a service granted content is served content and refused the classes it did not ask for", async () => {
  const store = createStore({
    events: [
      contentEvent({ id: "e1", at: iso(-30_000), contentId: 101 }),
      // An `activity` row in the same fixture: a different class, not served.
      { ...contentEvent({ id: "e2", at: iso(-25_000), contentId: 102 }),
        event_family: "activity", event_name: "activity.request", target_key: "verse" },
    ],
  });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  const served = await outlet.pull({ verseId: 900, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.CONTENT });
  assert.equal(served.state, PULL_STATE.READY);
  assert.deepEqual(served.items.map((i) => i.id), ["e1"], "only the content family is served");

  const refused = await outlet.pull({ verseId: 900, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.ACTIVITY });
  assert.equal(refused.reason, OUTLET_REFUSAL.CLASS_NOT_GRANTED,
    "moderation asked for content only, so activity is refused BY NAME");
  assert.equal(refused.ok, false, "a refusal is a refusal, not an empty batch");
  assert.equal(refused.state, PULL_STATE.REFUSED);
});

await test("[class] a served content item carries a durable coordinate, its author, and NO content", async () => {
  const store = createStore({ events: [contentEvent({ id: "f1", at: iso(-30_000), contentId: 555 })] });
  const outlet = outletFor(store);
  await attachModeration(outlet);
  const served = await outlet.pull({ verseId: 900, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.CONTENT });
  const item = served.items[0];

  assert.equal(item.metadata.content_kind, CONTENT_KIND.POST);
  assert.equal(item.metadata.content_id, "555");
  assert.equal(item.metadata.content_change, CONTENT_CHANGE.CREATED);
  assert.equal(item.actor.userId, 41, "the author is served, because a finding must name them");

  // A REFERENCE, NOT A SNAPSHOT: nothing that could be the content itself.
  const serialized = JSON.stringify(item);
  for (const forbidden of ["text_content", "caption", "body", "title", "url", "media_url", "filename"]) {
    assert.ok(!serialized.includes(forbidden), `a served item must not carry ${forbidden}`);
  }

  // And no recipe identity, in this class as in every other.
  for (const forbidden of ["recipe_key", "recipeKey", "recipe_instance_id", "recipeInstanceId"]) {
    assert.ok(!serialized.includes(forbidden), `a served item must not carry ${forbidden}`);
  }
});

// ═══ §3 — the cursor, now a sequence ════════════════════════════════════════

await test("[cursor] the position is one integer and the horizon is still a clock", () => {
  const plan = planPull({
    declaration: MODERATION_SERVICE_DECLARATION,
    binding: { state: "active", outletSchemaVersion: 1, grantedClasses: [DATA_CLASS.CONTENT] },
    tap: { cursorSeq: 12, cursorAt: iso(-60_000) },
    classKey: DATA_CLASS.CONTENT,
    now: () => new Date(T0),
  });
  assert.equal(plan.state, PULL_STATE.READY);
  assert.equal(plan.fromSeq, 12, "the position is the sequence");
  // The horizon is still `now − safetyLagMs`, because a sequence is allocated
  // at INSERT and visible at COMMIT — proven against a real server in
  // `contentEventsPgProof.mjs`.
  assert.ok(Date.parse(plan.through) < T0, "nothing newer than the safety horizon is served");
});

await test("[cursor] an acknowledgement names an ITEM, not a number", () => {
  const tap = { servedThroughSeq: 9, cursorSeq: 3 };
  assert.equal(planAcknowledgement({ tap, position: { seq: 12, at: iso(0) } }).reason,
    OUTLET_REFUSAL.ACK_OUT_OF_RANGE, "past the batch is a skip the service chose");
  assert.equal(planAcknowledgement({ tap, position: { seq: 2, at: iso(0) } }).reason,
    OUTLET_REFUSAL.ACK_BACKWARD, "behind the cursor is a replay the service chose");
  // A sequence with no timestamp is refused: the replay window is time-based,
  // so a cursor whose sequence advanced while its timestamp stood still would
  // eventually gap a service that is perfectly caught up.
  assert.equal(planAcknowledgement({ tap, position: { seq: 5 } }).reason, OUTLET_REFUSAL.ACK_OUT_OF_RANGE);
  const good = planAcknowledgement({ tap, position: { seq: 5, at: iso(-5_000) } });
  assert.equal(good.ok, true);
  assert.equal(good.cursorSeq, 5);
  assert.equal(good.cursorAt, iso(-5_000));
});

// ═══ §4 — emission never fails the operation it observes ════════════════════

await test("[emission] a content emitter that THROWS does not break the write it observes", async () => {
  const exploding = makeContentEventEmitter({
    telemetry: { emit() { throw new Error("telemetry is on fire"); } },
    resolveRecipeInstance: async () => ({ id: "11111111-1111-4111-8111-111111111111", recipe_key: "reader" }),
    logger: silentLogger,
  });

  // The awaited form swallows and reports.
  const result = await exploding.emitContentEvent({
    verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "7", change: CONTENT_CHANGE.CREATED,
  });
  assert.equal(result.emitted, false);
  assert.equal(result.reason, "content_emission_threw");

  // The fire-and-forget form — the one the canonical writers actually call —
  // returns undefined synchronously and produces no unhandled rejection.
  let unhandled = null;
  const onUnhandled = (error) => { unhandled = error; };
  process.on("unhandledRejection", onUnhandled);
  assert.equal(exploding.observeContentChange({
    verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "8", change: CONTENT_CHANGE.CREATED,
  }), undefined);
  await new Promise((r) => setImmediate(r));
  process.off("unhandledRejection", onUnhandled);
  assert.equal(unhandled, null, "a thrown emitter must never surface as an unhandled rejection");
});

await test("[emission] the fire-and-forget form is TOTAL — even a broken emitter cannot escape", () => {
  // The property the post and message writers depend on. Both call
  // `observeContentChange` WITHOUT awaiting it, from inside a function whose
  // caller is waiting on a publish, so a synchronous throw would surface as a
  // failed post even though the post is already durable. The guarantee must
  // therefore survive `emitContentEvent` itself being broken, not merely
  // `telemetry.emit` being broken.
  const emitter = makeContentEventEmitter({
    telemetry: { emit() { throw new Error("telemetry is on fire"); } },
    resolveRecipeInstance: () => { throw new Error("the instance resolver is on fire too"); },
    logger: silentLogger,
  });

  for (const input of [
    undefined,
    null,
    {},
    { verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "9", change: CONTENT_CHANGE.CREATED },
    { verseId: "not a number", contentKind: "invented", contentId: null, change: "invented" },
  ]) {
    assert.equal(emitter.observeContentChange(input), undefined,
      `observeContentChange must return undefined for ${JSON.stringify(input)}`);
  }
});

await test("[emission] a write path that calls it synchronously still returns its own result", async () => {
  // The shape `sharedModels.createVersePost` and `verseService.sendChatMessage`
  // use, reproduced exactly: the canonical write happens, then the emitter is
  // called without `await`, then the writer returns. If the emitter could throw,
  // the row would exist and the caller would see a failure.
  const emitter = makeContentEventEmitter({
    telemetry: { emit() { throw new Error("telemetry is on fire"); } },
    resolveRecipeInstance: () => { throw new Error("resolver is on fire"); },
    logger: silentLogger,
  });

  let published = false;
  async function publishLikeTheCanonicalWriter() {
    published = true;                       // the row is durable at this point
    emitter.observeContentChange({          // …and then telemetry is observed
      verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "9", change: CONTENT_CHANGE.CREATED,
    });
    return { id: 9 };
  }

  let unhandled = null;
  const onUnhandled = (error) => { unhandled = error; };
  process.on("unhandledRejection", onUnhandled);
  const result = await publishLikeTheCanonicalWriter();
  await new Promise((r) => setImmediate(r));
  process.off("unhandledRejection", onUnhandled);

  assert.equal(published, true, "THE POST STILL PUBLISHES");
  assert.deepEqual(result, { id: 9 }, "and the writer returns its own result, not the emitter's failure");
  assert.equal(unhandled, null, "with no unhandled rejection left behind");
});

await test("[emission] the resource seam guards its call site too, because that one is awaited", () => {
  // `verseResourceService.emitResourceEvent` is `await`ed by every lifecycle
  // function, so an escaping throw there would fail a resource operation that
  // already succeeded. The seam is INJECTABLE, so the guarantee cannot rest on
  // the injected value — the call site is guarded as well.
  const source = readFileSync(
    resolve(ROOT, "backend-logic/verseArch/resources/verseResourceService.js"), "utf8");
  const site = source.slice(
    source.indexOf("const contentChange = RESOURCE_CONTENT_CHANGE[event]"),
    source.indexOf("await __deps.recordAudit"));
  assert.match(site, /try \{[\s\S]*__deps\.observeContentChange\([\s\S]*\} catch \(err\) \{/,
    "the injectable emitter call must be wrapped");
  // And it happens BEFORE the audit write, so an audit failure cannot suppress
  // the content event and the content event cannot delay the audit.
  assert.ok(source.indexOf("__deps.observeContentChange") < source.indexOf("await __deps.recordAudit"));
});

await test("[emission] a content event is refused before storage if it names no durable item", async () => {
  const written = [];
  const telemetry = makeOperationalTelemetryService({
    model: {
      async insertOperationalEvent(row) { written.push(row); return { ok: true, duplicate: false, event: { ...row, id: "x", created_at: iso(0) } }; },
      async listOperationalEvents() { return { ok: true, events: [], truncated: false }; },
      async upsertOperationalRollup() { return { ok: true, rollup: {} }; },
      async pruneOperationalRetention() { return { ok: true }; },
    },
    logger: silentLogger,
    clock: () => new Date(T0),
  });

  const scope = { verseId: 900, recipeKey: "reader", recipeInstanceId: "11111111-1111-4111-8111-111111111111" };
  const base = {
    ...scope,
    eventName: OPERATIONAL_EVENT_NAME.CONTENT_CREATED,
    targetType: "verse",
    targetKey: CONTENT_KIND.POST,
    outcome: "observed",
  };

  assert.equal((await telemetry.emit({ ...base, metadata: {} })).reason, "content_id_required");
  // `hearth_drop` was the example here in 5b and is a DECLARED kind since 5b.1,
  // so the undeclared case needs a kind that genuinely is not one.
  assert.equal((await telemetry.emit({ ...base, targetKey: "open_hours_featured_response", metadata: { content_id: "1" } })).reason,
    "undeclared_content_kind",
    "the spotlight wrapper is reportable by a human but is deliberately not observed");
  assert.equal((await telemetry.emit({ ...base, targetKey: "invented_kind", metadata: { content_id: "1" } })).reason,
    "undeclared_content_kind");
  assert.equal((await telemetry.emit({ ...base, targetType: "health_signal", metadata: { content_id: "1" } })).reason,
    "content_target_mismatch");
  assert.equal(written.length, 0, "nothing invalid reached storage");

  const good = await telemetry.emit({ ...base, metadata: { content_id: "42", content_kind: "post", content_change: "created" } });
  assert.equal(good.recorded, true);
  assert.equal(written[0].event_family, "content");
  assert.equal(written[0].metadata.content_id, "42");
});

await test("[emission] the metadata allowlist admits the coordinate and still refuses user content", async () => {
  const written = [];
  const telemetry = makeOperationalTelemetryService({
    model: {
      async insertOperationalEvent(row) { written.push(row); return { ok: true, duplicate: false, event: { ...row, id: "x", created_at: iso(0) } }; },
      async listOperationalEvents() { return { ok: true, events: [], truncated: false }; },
      async upsertOperationalRollup() { return { ok: true, rollup: {} }; },
      async pruneOperationalRetention() { return { ok: true }; },
    },
    logger: silentLogger,
    clock: () => new Date(T0),
  });
  await telemetry.emit({
    verseId: 900, recipeKey: "reader", recipeInstanceId: "11111111-1111-4111-8111-111111111111",
    eventName: OPERATIONAL_EVENT_NAME.CONTENT_CREATED, targetType: "verse", targetKey: CONTENT_KIND.POST,
    outcome: "observed",
    metadata: {
      content_id: "42", content_kind: "post", content_change: "created", has_media: true, visibility: "members",
      // Everything below is what a careless caller might try to attach. Phase
      // 3's column never stores user content and this phase does not change it.
      text_content: "the actual post body", title: "a title", url: "https://example.test/x",
      caption: "a caption", filename: "photo.jpg",
    },
  });
  assert.deepEqual(Object.keys(written[0].metadata).sort(),
    ["content_change", "content_id", "content_kind", "has_media", "visibility"]);
});

await test("[emission] a content event produces NO rollup — 5c owns the rollup schema", async () => {
  const rollups = [];
  const telemetry = makeOperationalTelemetryService({
    model: {
      async insertOperationalEvent(row) { return { ok: true, duplicate: false, event: { ...row, id: "x", created_at: iso(0) } }; },
      async listOperationalEvents() { return { ok: true, events: [], truncated: false }; },
      async upsertOperationalRollup(row) { rollups.push(row); return { ok: true, rollup: row }; },
      async pruneOperationalRetention() { return { ok: true }; },
    },
    logger: silentLogger,
    clock: () => new Date(T0),
  });
  await telemetry.emit({
    verseId: 900, recipeKey: "reader", recipeInstanceId: "11111111-1111-4111-8111-111111111111",
    eventName: OPERATIONAL_EVENT_NAME.CONTENT_CREATED, targetType: "verse", targetKey: CONTENT_KIND.POST,
    outcome: "observed", metadata: { content_id: "42" },
  });
  assert.deepEqual(rollups, [],
    "Phase 3's rollup families have no content family, and widening them is 5c's, not this phase's");
});

// ═══ §5 — the service declaration ═══════════════════════════════════════════

await test("[service] the first real registration declares what the panel needs and nothing more", () => {
  const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(MODERATION_SERVICE_KEY);
  assert.ok(declaration);
  // Owner-attached, aligned with `roraSupportCatalog.moderation_pipeline`'s
  // own `opt_in` / `owner_mutable_within_bounds`.
  assert.equal(declaration.attachmentMode, ATTACHMENT_MODE.OWNER);
  assert.equal(declaration.panelSection, "moderation");
  assert.deepEqual([...declaration.requiredClasses], [DATA_CLASS.CONTENT]);
  // Every result is renderable from the declaration alone: a label and one of
  // Phase 3's four kinds.
  for (const result of declaration.results) {
    assert.ok(result.label && result.label.length <= 80);
    assert.ok(RESULT_KIND_KEYS.includes(result.kind), `${result.resultKey} has kind ${result.kind}`);
  }
  assert.ok(declaration.results.some((r) => r.resultKey === MODERATION_RESULT.CLASSIFIER && r.kind === "state"),
    "the classifier state must be a STATE, so unreviewed and clean are different tokens rather than a number");
});

await test("[service] the declaration agrees with the platform's existing description of this service", async () => {
  // 5a §I3: read `roraSupportCatalog` before inventing a second description.
  const catalog = await import("../verseArch/controlPlane/roraSupportCatalog.js");
  assert.equal(MODERATION_SERVICE_KEY, catalog.RORA_SERVICE_KINDS.MODERATION_PIPELINE,
    "one platform, one name for one service");
  const entry = catalog.getSupportServiceDefinition(catalog.RORA_SERVICE_KINDS.MODERATION_PIPELINE);
  assert.ok(entry, "the catalog entry must still exist — this phase aligns with it, it does not replace it");
  assert.equal(entry.mode, catalog.ATTACHMENT_MODES.OPT_IN);
  // `opt_in` in display terms IS `owner` in binding terms. If the catalog ever
  // changes to `auto`, this assertion is where the disagreement surfaces.
  assert.equal(MODERATION_SERVICE_DECLARATION.attachmentMode, ATTACHMENT_MODE.OWNER);
});

// ═══ §6 — the exit test ═════════════════════════════════════════════════════

function fixtureResolver(items) {
  return {
    async resolve({ contentId }) {
      const item = items.get(String(contentId));
      if (!item) return { state: RESOLUTION.GONE, reason: "deleted" };
      if (item === "unresolved") return { state: RESOLUTION.UNRESOLVED, code: "read_failed" };
      return { state: RESOLUTION.FOUND, item };
    },
  };
}

function fixtureClassifier(verdicts, { probeOk = true } = {}) {
  return {
    async classify({ item }) {
      return verdicts.get(String(item.contentId))
        || { verdict: VERDICT.CLEAN, reasonCodes: [], severity: "low" };
    },
    async probe() { return probeOk ? { ok: true } : { ok: false, reason: "verdict_store_unreachable" }; },
  };
}

await test("[exit] a bound Verse's content is reviewed, a finding is filed, and a summary lands as a result", async () => {
  const store = createStore({
    events: [
      contentEvent({ id: "g1", at: iso(-40_000), contentId: 1 }),
      contentEvent({ id: "g2", at: iso(-30_000), contentId: 2, kind: CONTENT_KIND.MESSAGE }),
    ],
  });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  const filed = [];
  const runner = createModerationServiceRunner({
    outlet,
    resolver: fixtureResolver(new Map([
      ["1", { contentId: "1", text: "fine", hasMedia: false, authorUserId: 41 }],
      ["2", { contentId: "2", text: "not fine", hasMedia: false, authorUserId: 42 }],
    ])),
    classifier: fixtureClassifier(new Map([
      ["2", { verdict: VERDICT.FLAGGED, reasonCodes: ["spam"], severity: "normal" }],
    ])),
    findingWriter: {
      async fileFinding(input) { filed.push(input); return { state: FILING_STATE.FILED, reportId: 5 }; },
    },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });

  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.ok, true);
  assert.equal(run.served, 2);
  assert.equal(run.reviewed, 2);
  assert.equal(run.awaiting, 0);
  assert.equal(run.tally.filed, 1);
  assert.equal(run.classifierState, CLASSIFIER_STATE.READY);

  // The finding names the item, not the event.
  assert.equal(filed.length, 1);
  assert.equal(filed[0].contentId, "2");
  assert.equal(filed[0].contentKind, CONTENT_KIND.MESSAGE);

  // The cursor advanced through the whole batch.
  const tap = [...store.__taps.values()][0];
  assert.equal(tap.cursor_seq, store.__events.at(-1).event_seq);
  assert.equal(tap.cursor_seq, tap.served_through_seq, "acknowledged through the high-water mark");

  // And the summary is readable by a panel that has never heard of moderation.
  const view = await outlet.readServices({ verseId: 900 });
  const attached = view.attached[0];
  assert.equal(attached.label, "Moderation pipeline");
  assert.equal(attached.panelSection, "moderation");
  const byKey = new Map(attached.results.map((r) => [r.resultKey, r]));
  assert.deepEqual(byKey.get(MODERATION_RESULT.REVIEWED).envelope, { state: "ok", value: 2 });
  assert.deepEqual(byKey.get(MODERATION_RESULT.FINDINGS).envelope, { state: "ok", value: 1 });
  assert.deepEqual(byKey.get(MODERATION_RESULT.CLASSIFIER).envelope, { state: "ok", value: "ready" });
  assert.equal(byKey.get(MODERATION_RESULT.REVIEWED).label, "Items reviewed",
    "the label comes from the declaration, not from panel code");
});

await test("[exit] the service never learns what recipe produced anything it reviewed", async () => {
  const seen = [];
  const store = createStore({ events: [contentEvent({ id: "h1", at: iso(-30_000), contentId: 1 })] });
  const outlet = outletFor(store);
  await attachModeration(outlet);
  const runner = createModerationServiceRunner({
    outlet,
    resolver: {
      async resolve(input) {
        seen.push(input);
        return { state: RESOLUTION.FOUND, item: { contentId: "1", text: "x", hasMedia: false } };
      },
    },
    classifier: fixtureClassifier(new Map()),
    findingWriter: { async fileFinding() { return { state: FILING_STATE.FILED }; } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });
  await runner.runOnce({ verseId: 900 });
  assert.deepEqual(Object.keys(seen[0]).sort(), ["contentId", "contentKind", "verseId"],
    "the service is handed a Verse, a kind and an id — there is no recipe to branch on");
});

// ═══ §7 — unreviewed is not approved ════════════════════════════════════════

await test("[unreviewed] with the classifier unavailable, the cursor does NOT advance and nothing is called clean", async () => {
  const store = createStore({
    events: [
      contentEvent({ id: "i1", at: iso(-40_000), contentId: 1 }),
      contentEvent({ id: "i2", at: iso(-30_000), contentId: 2 }),
    ],
  });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  const runner = createModerationServiceRunner({
    outlet,
    resolver: fixtureResolver(new Map([
      ["1", { contentId: "1", text: null, hasMedia: true }],
      ["2", { contentId: "2", text: null, hasMedia: true }],
    ])),
    // Every item carries media and no verdict exists: this is exactly the
    // Vision-outage case.
    classifier: {
      async classify() { return { verdict: VERDICT.PENDING, reason: "awaiting_media_review", reasonCodes: [], severity: "low" }; },
      async probe() { return { ok: true }; },
    },
    findingWriter: { async fileFinding() { throw new Error("must never be reached"); } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });

  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.served, 2);
  assert.equal(run.reviewed, 0, "nothing was reviewed");
  assert.equal(run.awaiting, 2, "and the panel is told how much is waiting");
  assert.equal(run.acknowledged, null, "THE CURSOR DID NOT ADVANCE");
  assert.equal(run.classifierState, CLASSIFIER_STATE.DEGRADED);

  const tap = [...store.__taps.values()][0];
  assert.equal(tap.cursor_seq ?? null, null);
  assert.equal(tap.served_through_seq, store.__events.at(-1).event_seq,
    "only the high-water mark moved");

  // The panel can tell UNREVIEWED from CLEAN, because they are different
  // values of different keys — not an absence and not a zero.
  const view = await outlet.readServices({ verseId: 900 });
  const byKey = new Map(view.attached[0].results.map((r) => [r.resultKey, r]));
  assert.deepEqual(byKey.get(MODERATION_RESULT.AWAITING).envelope, { state: "ok", value: 2 });
  assert.deepEqual(byKey.get(MODERATION_RESULT.CLASSIFIER).envelope, { state: "ok", value: "degraded" });
  assert.deepEqual(byKey.get(MODERATION_RESULT.LAST_REVIEWED_AT).envelope,
    { state: "unavailable", reason: "nothing_reviewed" },
    "'last reviewed' during an outage must not read as 'reviewed just now'");

  // The unread items come back on the next pull, unchanged.
  const later = outletFor(store, { now: () => new Date(T0 + 300_000) });
  const again = await later.pull({ verseId: 900, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.CONTENT });
  assert.deepEqual(again.items.map((i) => i.id), ["i1", "i2"], "at-least-once, because nothing was acknowledged");
});

await test("[unreviewed] the cursor stops at the FIRST incomplete item, not around it", async () => {
  const store = createStore({
    events: [
      contentEvent({ id: "k1", at: iso(-40_000), contentId: 1 }),
      contentEvent({ id: "k2", at: iso(-35_000), contentId: 2 }),
      contentEvent({ id: "k3", at: iso(-30_000), contentId: 3 }),
    ],
  });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  const runner = createModerationServiceRunner({
    outlet,
    resolver: fixtureResolver(new Map([
      ["1", { contentId: "1", text: "fine", hasMedia: false }],
      ["2", { contentId: "2", text: null, hasMedia: true }],
      ["3", { contentId: "3", text: "fine", hasMedia: false }],
    ])),
    classifier: fixtureClassifier(new Map([
      ["2", { verdict: VERDICT.PENDING, reason: "awaiting_media_review", reasonCodes: [], severity: "low" }],
    ])),
    findingWriter: { async fileFinding() { return { state: FILING_STATE.FILED }; } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });

  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.acknowledged.seq, store.__events[0].event_seq,
    "acknowledged through the first item and no further");
  assert.equal(run.blockedBy.seq, store.__events[1].event_seq);
  assert.equal(run.blockedBy.outcome, "pending");
  // k3 completed, but acknowledging it would silently skip k2. Ordering is a
  // promise of the class, so the contiguous prefix is the only honest answer.
  assert.equal(run.tally.clean, 2, "k3 WAS reviewed — it is simply not acknowledged yet");
});

await test("[unreviewed] a finding that cannot be filed stalls the cursor rather than being dropped", async () => {
  const store = createStore({ events: [contentEvent({ id: "l1", at: iso(-30_000), contentId: 1 })] });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  const runner = createModerationServiceRunner({
    outlet,
    resolver: fixtureResolver(new Map([["1", { contentId: "1", text: "bad", hasMedia: false }]])),
    classifier: fixtureClassifier(new Map([
      ["1", { verdict: VERDICT.FLAGGED, reasonCodes: ["spam"], severity: "normal" }],
    ])),
    // The canonical writer refused the finding, so it did not land.
    findingWriter: { async fileFinding() { return { state: FILING_STATE.FAILED, reason: "create_report_refused" }; } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });

  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.acknowledged, null, "a finding that did not land means the item is not done");
  assert.equal(run.tally.failed, 1);
  assert.equal(run.classifierState, CLASSIFIER_STATE.DEGRADED);
});

await test("[unreviewed] a read failure is not a removal — an outage never approves anything", async () => {
  const store = createStore({ events: [contentEvent({ id: "m1", at: iso(-30_000), contentId: 1 })] });
  const outlet = outletFor(store);
  await attachModeration(outlet);
  const runner = createModerationServiceRunner({
    outlet,
    resolver: { async resolve() { return { state: RESOLUTION.UNRESOLVED, code: "post_read_failed" }; } },
    classifier: fixtureClassifier(new Map()),
    findingWriter: { async fileFinding() { throw new Error("must never be reached"); } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });
  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.acknowledged, null);
  assert.equal(run.tally.unresolved, 1);
  assert.equal(run.tally.clean, 0);
});

await test("[unreviewed] content that was removed before review IS decided, so the cursor is not trapped", async () => {
  const store = createStore({
    events: [
      contentEvent({ id: "n1", at: iso(-40_000), contentId: 1, change: CONTENT_CHANGE.REMOVED }),
      contentEvent({ id: "n2", at: iso(-30_000), contentId: 2 }),
    ],
  });
  const outlet = outletFor(store);
  await attachModeration(outlet);
  const runner = createModerationServiceRunner({
    outlet,
    // Item 2 resolves GONE — deleted between the event and the review.
    resolver: fixtureResolver(new Map()),
    classifier: fixtureClassifier(new Map()),
    findingWriter: { async fileFinding() { throw new Error("a finding must never point at nothing"); } },
    logger: silentLogger,
    clock: () => new Date(T0 + 60_000),
  });
  const run = await runner.runOnce({ verseId: 900 });
  assert.equal(run.tally.removed, 2);
  assert.equal(run.acknowledged.seq, store.__events.at(-1).event_seq,
    "removal is a decided outcome, so the cursor passes it");
});

// ═══ §8 — the service cannot act through the tap ════════════════════════════

await test("[authority] the outlet grants the service no way to hide, remove or resolve anything", async () => {
  const store = createStore({ events: [contentEvent({ id: "o1", at: iso(-30_000), contentId: 1 })] });
  const outlet = outletFor(store);
  await attachModeration(outlet);

  // The complete surface a bound service can reach. There is no mutation of
  // Verse content anywhere in it.
  const surface = Object.keys(outlet).sort();
  for (const verb of ["hide", "remove", "resolve", "restore", "moderate", "delete", "patch", "suppress"]) {
    assert.ok(!surface.some((name) => name.toLowerCase().includes(verb)),
      `the outlet must expose nothing that could ${verb} content`);
  }

  // And what comes back from a pull is data, not a handle: there is no callback,
  // no function and nothing invocable on a served item.
  const served = await outlet.pull({ verseId: 900, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.CONTENT });
  for (const item of served.items) {
    for (const value of Object.values(item)) {
      assert.notEqual(typeof value, "function", "a served item must carry no capability");
    }
  }
});

await test("[authority] the service's own modules import no way to act on content", () => {
  // The separation §0.4 governs: what moderation READS and what moderation MAY
  // DO are two systems. This asserts the second one is not reachable from here.
  const dir = resolve(ROOT, "backend-logic/verseArch/moderationService");
  const forbidden = [
    "patchReport", "moderateResource", "moderationRoutes",
    "updateSubjectState", "upsertSubjectState", "applyDecision", "restoreSubject",
  ];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const source = readFileSync(resolve(dir, name), "utf8");
    // Comments explain WHY these are absent, so only the import statements are
    // examined — a rationale that names them must not fail its own rule.
    const imports = source.split("\n").filter((line) => /^\s*(import|const .* = (await )?import)/.test(line)).join("\n");
    for (const token of forbidden) {
      assert.ok(!imports.includes(token), `${name} must not import ${token}`);
    }
  }
  // The one canonical writer it DOES use opens a report and nothing else.
  const writer = readFileSync(resolve(dir, "moderationFindingWriter.js"), "utf8");
  assert.match(writer, /import \{ createReport as defaultCreateReport \} from "\.\.\/services\/verseModerationService\.js"/);
});

await test("[authority] a finding is filed with NO person named, through the canonical writer", async () => {
  const calls = [];
  const writer = createModerationFindingWriter({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          in() { return this; },
          limit() { return Promise.resolve({ data: [], error: null }); },
        };
      },
    },
    createReport: async (input) => { calls.push(input); return { ok: true, report: { id: 12, status: "open" } }; },
    logger: silentLogger,
  });

  const filed = await writer.fileFinding({
    verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "77",
    verdict: { reasonCodes: ["spam"], severity: "normal" },
  });
  assert.equal(filed.state, FILING_STATE.FILED);
  assert.equal(calls.length, 1);

  // PHASE 5b.1 — the whole point. 5b filed under a configured platform account
  // because the column was NOT NULL; the migration removed the constraint, so a
  // machine's finding names a machine.
  assert.equal(calls[0].reporterUserId, null, "no person is named");
  assert.equal(calls[0].reporterType, "service");
  assert.equal(calls[0].reporterRef, MODERATION_SERVICE_KEY);
  assert.equal(calls[0].body.target_type, "post");
  assert.equal(calls[0].body.message_id, "77");
  assert.equal(calls[0].body.severity, "normal");
  // Nothing in the filed body asks for an action; `resolution_action` is the
  // field that would remove a target, and it is absent.
  assert.equal(calls[0].body.resolution_action, undefined);
  assert.match(calls[0].body.details, /No content has been hidden or removed/);
});

await test("[authority] PHASE 5b.1 — the env-var workaround is gone, in code and in behaviour", async () => {
  // 5b's `RORA_MODERATION_SERVICE_ACTOR_USER_ID` and its `actor_unconfigured`
  // stall existed only because `reporter_user_id` was NOT NULL. That stall was
  // the CORRECT behaviour under the old constraint and is a bug under the new
  // one, so it must be gone rather than merely unused.
  const source = readFileSync(
    resolve(ROOT, "backend-logic/verseArch/moderationService/moderationFindingWriter.js"), "utf8");
  const code = stripComments(source);
  assert.ok(!code.includes("RORA_MODERATION_SERVICE_ACTOR_USER_ID"),
    "the env var must not be read anywhere in the writer");
  assert.ok(!code.includes("process.env"), "the writer must consult no environment at all");
  assert.ok(!Object.values(FILING_STATE).includes("unconfigured"),
    "`unconfigured` must not survive as a filing state");

  const runner = readFileSync(
    resolve(ROOT, "backend-logic/verseArch/moderationService/moderationServiceRunner.js"), "utf8");
  assert.ok(!stripComments(runner).includes("unconfigured"),
    "and the runner must have no branch that can produce it");

  // Behaviourally: with a completely empty environment, a finding still files.
  const originalEnv = process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
  delete process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
  try {
    let created = false;
    const writer = createModerationFindingWriter({
      db: {
        from() {
          return {
            select() { return this; }, eq() { return this; }, in() { return this; },
            limit() { return Promise.resolve({ data: [], error: null }); },
          };
        },
      },
      createReport: async () => { created = true; return { ok: true, report: { id: 1 } }; },
      logger: silentLogger,
    });
    const filed = await writer.fileFinding({
      verseId: 900, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: "abc",
      verdict: { reasonCodes: ["spam"], severity: "low" },
    });
    assert.equal(filed.state, FILING_STATE.FILED, "no configuration is required to file a finding");
    assert.equal(created, true);
  } finally {
    if (originalEnv !== undefined) process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID = originalEnv;
  }
});

await test("[authority] at-least-once delivery does not file the same finding twice", async () => {
  let created = 0;
  const writer = createModerationFindingWriter({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          in() { return this; },
          // An open finding already exists for this exact coordinate.
          limit() { return Promise.resolve({ data: [{ id: 3, status: "open" }], error: null }); },
        };
      },
    },
    createReport: async () => { created += 1; return { ok: true, report: { id: 1 } }; },
    logger: silentLogger,
    env: { RORA_MODERATION_SERVICE_ACTOR_USER_ID: "54" },
  });
  const filed = await writer.fileFinding({
    verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "77", verdict: { reasonCodes: [], severity: "low" },
  });
  assert.equal(filed.state, FILING_STATE.DUPLICATE);
  assert.equal(created, 0, "a duplicate would turn a useful queue into noise");
});

await test("[authority] a failed dedupe read does not become a duplicate finding", async () => {
  const writer = createModerationFindingWriter({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          in() { return this; },
          limit() { return Promise.resolve({ data: null, error: { code: "08006" } }); },
        };
      },
    },
    createReport: async () => { throw new Error("must not file without knowing whether one exists"); },
    logger: silentLogger,
    env: { RORA_MODERATION_SERVICE_ACTOR_USER_ID: "54" },
  });
  const filed = await writer.fileFinding({
    verseId: 900, contentKind: CONTENT_KIND.POST, contentId: "77", verdict: { reasonCodes: [], severity: "low" },
  });
  assert.equal(filed.state, FILING_STATE.FAILED);
});

// ═══ §9 — the classifier's honest absence ═══════════════════════════════════

await test("[classifier] media with no computed verdict is PENDING, never clean", async () => {
  const classifier = createModerationClassifier({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return Promise.resolve({ data: null, error: null }); },
        };
      },
    },
    decisionService: { async evaluate() { return { decision: "clean", visibility: "visible", reasonCodes: [], confidenceScores: {} }; } },
    logger: silentLogger,
  });
  const verdict = await classifier.classify({
    contentKind: CONTENT_KIND.POST,
    item: { contentId: "1", text: "clean text", hasMedia: true },
  });
  assert.equal(verdict.verdict, VERDICT.PENDING);
  assert.equal(verdict.reason, "awaiting_media_review");
});

await test("[classifier] a failed verdict read is UNAVAILABLE, which is not the same as absent", async () => {
  const classifier = createModerationClassifier({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return Promise.resolve({ data: null, error: { code: "08006" } }); },
        };
      },
    },
    decisionService: { async evaluate() { return { decision: "clean", visibility: "visible", reasonCodes: [], confidenceScores: {} }; } },
    logger: silentLogger,
  });
  const verdict = await classifier.classify({
    contentKind: CONTENT_KIND.POST, item: { contentId: "1", text: "x", hasMedia: true },
  });
  assert.equal(verdict.verdict, VERDICT.UNAVAILABLE);
});

await test("[classifier] text-only content does not depend on the image worker at all", async () => {
  let verdictRead = false;
  const classifier = createModerationClassifier({
    db: { from() { verdictRead = true; throw new Error("must not be consulted"); } },
    decisionService: {
      async evaluate() {
        return { decision: "flagged", visibility: "visible", reasonCodes: ["spam"], confidenceScores: { text: 0.7 } };
      },
    },
    logger: silentLogger,
  });
  const verdict = await classifier.classify({
    contentKind: CONTENT_KIND.POST, item: { contentId: "1", text: "buy now", hasMedia: false },
  });
  assert.equal(verdictRead, false, "a worker outage must not stop text review");
  assert.equal(verdict.verdict, VERDICT.FLAGGED);
  assert.deepEqual(verdict.reasonCodes, ["spam"]);
});

await test("[classifier] severity maps from the platform's own decision, not from a second scale", async () => {
  const classifier = createModerationClassifier({
    db: {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() {
            return Promise.resolve({
              data: {
                visibility_state: "removed", decision_state: "actioned",
                reason_codes: ["adult_policy_violation"], confidence_scores: { vision_api: 1 },
              },
              error: null,
            });
          },
        };
      },
    },
    decisionService: { async evaluate() { return { decision: "clean", visibility: "visible", reasonCodes: [], confidenceScores: {} }; } },
    logger: silentLogger,
  });
  const verdict = await classifier.classify({
    contentKind: CONTENT_KIND.POST, item: { contentId: "1", text: null, hasMedia: true },
  });
  assert.equal(verdict.verdict, VERDICT.FLAGGED);
  assert.equal(verdict.severity, "urgent");
  assert.deepEqual(verdict.reasonCodes, ["adult_policy_violation"]);
});

// ═══ §10 — isolation ════════════════════════════════════════════════════════

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => { const i = line.indexOf("//"); return i === -1 ? line : line.slice(0, i); })
    .join("\n");
}

await test("[isolation] registering the first real service put its key in no panel or compiler file", () => {
  // Phase 2's exit test, extended by 5a to service keys, and now exercised by a
  // service that actually exists. The whole point of the declaration carrying
  // `label`, `summary` and result labels is that this stays true.
  const panelDir = resolve(ROOT, "rora-frontend/src/blocks/features");
  const files = [
    ...readdirSync(panelDir).filter((n) => /^commandPanel.*\.jsx$/.test(n)).map((n) => resolve(panelDir, n)),
    resolve(ROOT, "rora-frontend/src/commands/commandPanelContract.js"),
    resolve(ROOT, "rora-frontend/src/commands/serviceBindings.js"),
    resolve(ROOT, "backend-logic/verseArch/templateCompiler/commandPanelContract.cjs"),
    resolve(ROOT, "backend-logic/verseArch/templateCompiler/compiler.cjs"),
  ];
  // NOT the bare word "moderation": Phase 4 built a moderation SECTION and a
  // moderation domain capability, and a panel is entitled to know its own
  // sections. What must never appear is a SERVICE KEY — the thing that would
  // make registering the next service a code change.
  const tokens = [
    ...PRODUCTION_SERVICE_REGISTRY.keys(),
    "pulse", "watcher", "moderation_pipeline", "deep_analytics", "analytics_insights",
  ];
  const offenders = [];
  for (const file of files) {
    const code = stripComments(readFileSync(file, "utf8"));
    for (const token of tokens) {
      if (new RegExp(`\\b${token}\\b`).test(code)) offenders.push(`${relative(ROOT, file)} :: ${token}`);
    }
  }
  assert.deepEqual(offenders, []);
});

await test("[isolation] the service module names no recipe, in code", () => {
  // Phase 2's original property. A moderation service that branched on recipe
  // would be exactly the coupling the hydrant exists to prevent.
  const dir = resolve(ROOT, "backend-logic/verseArch/moderationService");
  const recipes = ["channel_hub", "reader", "showcase_wall", "hearth", "open_hours", "discovery_loop", "collection_atlas"];
  const offenders = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const code = stripComments(readFileSync(resolve(dir, name), "utf8"));
    for (const recipe of recipes) {
      if (new RegExp(`\\b${recipe}\\b`).test(code)) offenders.push(`${name} :: ${recipe}`);
    }
  }
  assert.deepEqual(offenders, []);
});

await test("[isolation] the runner module exports a factory and a singleton, and nothing that mutates content", () => {
  assert.deepEqual(Object.keys(moderationServiceModule).sort(),
    ["createModerationServiceRunner", "moderationServiceRunner"]);
  assert.deepEqual(Object.keys(moderationServiceModule.moderationServiceRunner).sort(),
    ["reviewItem", "runOnce"]);
});

process.stdout.write(`\nContent events + moderation service (Phase 5b) — ${passed}/${passed + failed} passed\n`);
if (failed) {
  process.stderr.write(`\nFailures:\n${failures.map((n) => `  - ${n}`).join("\n")}\n`);
  process.exit(1);
}
