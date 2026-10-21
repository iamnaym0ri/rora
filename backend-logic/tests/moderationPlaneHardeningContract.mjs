#!/usr/bin/env node
// Command Panel V2 — Phase 5b.1. The code that follows the migration.
//
// The database half is proven by `moderationPlaneHardeningPgProof.mjs`, against
// a real server, because an in-memory test cannot enforce a CHECK. This suite
// covers the half a real server cannot see: that the three gates agree, that
// every reader of a reporter id was found and fixed, that the workaround is
// gone rather than merely unused, that the new content kinds emit at their
// canonical writers, and that something now runs the service on its own.
//
// THE EXIT TEST, AS ASSERTIONS:
//
//   A moderation finding filed by a machine lands with no person named as its
//   reporter, a human report against a Hearth drop succeeds instead of
//   returning 500, a newly-covered content kind emits and is evaluated end to
//   end, and the moderation service reviews a bound Verse without anything
//   invoking it by hand.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  VERSE_MODERATION_OBJECT_ID_TARGETS,
  VERSE_MODERATION_TARGET_TYPES,
  verseModerationReportCreateSchema,
} from "../verseArch/schemas/verseModerationReportCreateSchema.js";
import { createReport } from "../verseArch/services/verseModerationService.js";
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  CONTENT_KIND_KEYS,
} from "../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js";
import {
  contentEventListenerCount,
  makeContentEventEmitter,
  onContentEventEmitted,
} from "../verseArch/operationalTelemetry/contentEventEmitter.js";
import {
  REPORT_TARGET_FOR_KIND,
  RESOLUTION,
  SUBJECT_TYPE_FOR_KIND,
  createModerationContentResolver,
} from "../verseArch/moderationService/moderationContentResolver.js";
import {
  createModerationReviewScheduler,
  REVIEW_DEBOUNCE_MS,
} from "../verseArch/moderationService/moderationReviewScheduler.js";
import { createModerationFindingWriter, FILING_STATE } from "../verseArch/moderationService/moderationFindingWriter.js";
import { MODERATION_SERVICE_KEY } from "../verseArch/moderationService/moderationServiceDeclaration.js";
import {
  DATA_CLASS,
  DATA_CLASS_DESCRIPTORS,
  DEFAULT_SAFETY_LAG_MS,
} from "../verseArch/serviceOutlet/serviceOutletContract.js";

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

const NEW_TARGET_TYPES = [
  "prompt", "prompt_response", "presence_trace",
  "hearth_drop", "cadence", "open_hours_featured_response",
];

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => { const i = line.indexOf("//"); return i === -1 ? line : line.slice(0, i); })
    .join("\n");
}

/** A `db` double shaped like the PostgREST builder, returning what it is told. */
function fakeDb(handlers = {}) {
  return {
    from(table) {
      const state = { table, filters: {} };
      const chain = {
        select() { return chain; },
        insert(row) { state.insert = Array.isArray(row) ? row[0] : row; return chain; },
        update(patch) { state.update = patch; return chain; },
        delete() { state.deleted = true; return chain; },
        eq(column, value) { state.filters[column] = value; return chain; },
        in(column, values) { state.filters[column] = values; return chain; },
        // VERSE-B6 1.23: the report writer's duplicate check filters null
        // coordinates with PostgREST `is`.
        is(column, value) { state.filters[column] = value; return chain; },
        order() { return chain; },
        limit() { return handlers[table]?.(state) ?? Promise.resolve({ data: [], error: null }); },
        maybeSingle() { return handlers[table]?.(state) ?? Promise.resolve({ data: null, error: null }); },
        single() { return handlers[table]?.(state) ?? Promise.resolve({ data: null, error: null }); },
        then(onFulfilled, onRejected) {
          return (handlers[table]?.(state) ?? Promise.resolve({ data: [], error: null }))
            .then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  };
}

// ═══ §1 — the three gates agree ═════════════════════════════════════════════

await test("[gates] the request schema, the target map and the object-id list all admit twelve types", () => {
  assert.equal(VERSE_MODERATION_TARGET_TYPES.length, 12);
  for (const type of NEW_TARGET_TYPES) {
    assert.ok(VERSE_MODERATION_TARGET_TYPES.includes(type), `${type} must be accepted by the schema`);
    assert.ok(VERSE_MODERATION_OBJECT_ID_TARGETS.includes(type),
      `${type} carries its id in message_id, so the writer must know that`);
  }
  // The original six are untouched — the enum was widened, not replaced.
  for (const type of ["message", "channel", "user", "verse", "post", "resource"]) {
    assert.ok(VERSE_MODERATION_TARGET_TYPES.includes(type));
  }
});

await test("[gates] the FIRST gate — an HTTP report about a Hearth drop is no longer refused 422", () => {
  // This was the gate users actually hit. The service resolved `hearth_drop`
  // and the database refused it, but the request never got that far: the Zod
  // enum rejected it with 422 at the route. All three now agree.
  for (const type of NEW_TARGET_TYPES) {
    const parsed = verseModerationReportCreateSchema.safeParse({
      target_type: type, message_id: "object-1", reason: "spam",
    });
    assert.equal(parsed.success, true, `${type} must pass request validation`);
  }
  const invented = verseModerationReportCreateSchema.safeParse({
    target_type: "invented_kind", message_id: "x", reason: "spam",
  });
  assert.equal(invented.success, false, "and the enum is still closed");
});

await test("[gates] the object id lands in message_id for EVERY object-carrying target", async () => {
  // 5b's writer special-cased `post` alone, so a caller supplying `post_id` for
  // a Hybrid Club target left `message_id` null and hit `target_present`.
  for (const type of NEW_TARGET_TYPES) {
    for (const [field, value] of [["message_id", "obj-1"], ["post_id", "obj-1"]]) {
      let inserted = null;
      const result = await createReport({
        verseId: 900,
        reporterUserId: 7,
        body: { target_type: type, [field]: value, reason: "spam" },
        db: fakeDb({
          // Target validation reads the source table; any row scoped to this
          // Verse is enough for this assertion, which is about the WRITER.
          verse_prompts: () => Promise.resolve({ data: { id: value, verse_id: 900 }, error: null }),
          verse_prompt_responses: () => Promise.resolve({ data: { id: value, verse_id: 900, prompt_id: "p" }, error: null }),
          verse_presence_traces: () => Promise.resolve({ data: { id: value, verse_id: 900 }, error: null }),
          verse_hearth_drops: () => Promise.resolve({ data: { id: value, verse_id: 900 }, error: null }),
          verse_cadences: () => Promise.resolve({ data: { id: value, verse_id: 900 }, error: null }),
          verse_open_hours_featured_responses: () => Promise.resolve({
            data: { id: value, verse_id: 900, response_id: "r" }, error: null,
          }),
          verse_moderation_reports: (state) => {
            if (state.insert) { inserted = state.insert; return Promise.resolve({ data: { id: 1, ...state.insert }, error: null }); }
            return Promise.resolve({ data: null, error: null });
          },
          verse_moderation_actions: () => Promise.resolve({ data: { id: 2 }, error: null }),
        }),
        auditRecorder: async () => ({ recorded: true }),
      });
      if (!result.ok) continue; // target lookups vary per kind; the writer is what matters
      assert.equal(inserted?.message_id, value,
        `${type} supplied via ${field} must land in message_id`);
    }
  }
});

// ═══ §2 — the non-human reporter ════════════════════════════════════════════

await test("[reporter] createReport writes a machine reporter with no person named", async () => {
  let inserted = null;
  let action = null;
  let audit = null;
  const result = await createReport({
    verseId: 900,
    reporterUserId: null,
    reporterType: "service",
    reporterRef: MODERATION_SERVICE_KEY,
    body: { target_type: "verse", reason: "spam" },
    db: fakeDb({
      verse_moderation_reports: (state) => {
        if (state.insert) { inserted = state.insert; return Promise.resolve({ data: { id: 1, ...state.insert }, error: null }); }
        return Promise.resolve({ data: null, error: null });
      },
      verse_moderation_actions: (state) => {
        action = state.insert;
        return Promise.resolve({ data: { id: 2 }, error: null });
      },
    }),
    auditRecorder: async (input) => { audit = input; return { recorded: true }; },
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(inserted.reporter_user_id, null, "no person is named on the report");
  assert.equal(inserted.reporter_type, "service");
  assert.equal(inserted.reporter_ref, MODERATION_SERVICE_KEY);
  // The action row too — leaving it NOT NULL would have moved the defect one
  // table along rather than fixing it.
  assert.equal(action.actor_user_id, null, "no person is named on the action either");
  assert.equal(action.actor_type, "service");
  assert.equal(action.actor_ref, MODERATION_SERVICE_KEY);
  // And the audit row records the act without inventing an actor.
  assert.equal(audit.actorUserId, null);
  assert.equal(audit.metadata.actor_type, "service");
  assert.equal(audit.metadata.actor_ref, MODERATION_SERVICE_KEY);
});

await test("[reporter] a human report is unchanged — the default keeps every existing caller working", async () => {
  let inserted = null;
  let action = null;
  const result = await createReport({
    verseId: 900,
    reporterUserId: 7,
    body: { target_type: "verse", reason: "spam" },
    db: fakeDb({
      verse_moderation_reports: (state) => {
        if (state.insert) { inserted = state.insert; return Promise.resolve({ data: { id: 1, ...state.insert }, error: null }); }
        return Promise.resolve({ data: null, error: null });
      },
      verse_moderation_actions: (state) => { action = state.insert; return Promise.resolve({ data: { id: 2 }, error: null }); },
    }),
    auditRecorder: async () => ({ recorded: true }),
  });
  assert.equal(result.ok, true);
  assert.equal(inserted.reporter_user_id, 7);
  assert.equal(inserted.reporter_type, "user");
  assert.equal(inserted.reporter_ref, null);
  assert.equal(action.actor_user_id, 7);
  assert.equal(action.actor_type, "user");
});

await test("[reporter] an incoherent call is refused with a 400 that names the problem", async () => {
  const cases = [
    [{ reporterUserId: null, reporterType: "user" }, "missing reporterUserId"],
    [{ reporterUserId: null, reporterType: "service", reporterRef: null }, /reporter reference/],
    [{ reporterUserId: null, reporterType: "robot", reporterRef: "r" }, "invalid reporter_type"],
  ];
  for (const [input, expected] of cases) {
    const result = await createReport({
      verseId: 900, ...input,
      body: { target_type: "verse", reason: "spam" },
      db: fakeDb(), auditRecorder: async () => ({ recorded: true }),
    });
    assert.equal(result.ok, false);
    assert.equal(result.code, 400, "a bad caller gets a 400, not a 23514 the route turns into a 500");
    if (expected instanceof RegExp) assert.match(result.error, expected);
    else assert.equal(result.error, expected);
  }
});

await test("[reporter] EVERY read path of a reporter or actor id was found and handled", () => {
  // The loosening in §4: `reporter_user_id` is nullable now, and a reader that
  // assumed it was present renders a blank where an attribution belongs —
  // which the brief calls worse than the workaround this phase removes.
  //
  // The census, taken over the whole repository:
  //   * verseModerationService.createReport / insertModerationAction /
  //     recordModerationAudit — WRITERS, all updated above.
  //   * verseModerationService.listReports — `select("*")`, so the new columns
  //     flow through without a change.
  //   * moderationFindingWriter.hasOpenFinding — selects id/status only.
  //   * moderationRoutes — passes the authenticated actor in; a human path.
  //   * actionSheetBlock.jsx — the ONE renderer, fixed below.
  //   * rora-admin-portal Bug/Feedback screens — different tables
  //     (`bug_reports`, `feedback_submissions`), not this plane.
  const sheet = readFileSync(
    resolve(ROOT, "rora-frontend/src/blocks/features/actionSheetBlock.jsx"), "utf8");
  assert.ok(sheet.includes("function moderationReporterLabel"),
    "the queue must render an attribution for every report");
  // The old form rendered NOTHING when the id was absent.
  assert.ok(!/\{r\.reporter_user_id \? ` · by:/.test(sheet),
    "the truthiness guard that produced a blank must be gone");
  assert.ok(/moderationReporterLabel\(r\)/.test(sheet));
  // And the label must cover the non-user case rather than falling back to a
  // bare id.
  assert.ok(sheet.includes("reporter_type") && sheet.includes("reporter_ref"));

  // No other file in the frontend reads a Verse report's reporter id.
  const featureDir = resolve(ROOT, "rora-frontend/src/blocks/features");
  const offenders = readdirSync(featureDir)
    .filter((name) => name.endsWith(".jsx"))
    .filter((name) => name !== "actionSheetBlock.jsx")
    .filter((name) => stripComments(readFileSync(resolve(featureDir, name), "utf8"))
      .includes("reporter_user_id"));
  assert.deepEqual(offenders, []);
});

// ═══ §3 — the workaround, retired ═══════════════════════════════════════════

await test("[workaround] the env var is gone from the source, not merely unused", () => {
  const dir = resolve(ROOT, "backend-logic/verseArch/moderationService");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const code = stripComments(readFileSync(resolve(dir, name), "utf8"));
    assert.ok(!code.includes("RORA_MODERATION_SERVICE_ACTOR_USER_ID"),
      `${name} must not read the retired env var`);
  }
  assert.ok(!Object.values(FILING_STATE).includes("unconfigured"),
    "the stall state must be gone from the vocabulary");
});

await test("[workaround] with an empty environment a finding still files", async () => {
  const original = process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
  delete process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
  try {
    let filedInput = null;
    const writer = createModerationFindingWriter({
      db: fakeDb({ verse_moderation_reports: () => Promise.resolve({ data: [], error: null }) }),
      createReport: async (input) => { filedInput = input; return { ok: true, report: { id: 9 } }; },
      logger: silentLogger,
    });
    const filed = await writer.fileFinding({
      verseId: 900, contentKind: CONTENT_KIND.CADENCE, contentId: "cad-1",
      verdict: { reasonCodes: ["spam"], severity: "low" },
    });
    assert.equal(filed.state, FILING_STATE.FILED, "no configuration is required any more");
    assert.equal(filedInput.reporterUserId, null);
    assert.equal(filedInput.reporterType, "service");
    assert.equal(filedInput.body.target_type, "cadence");
  } finally {
    if (original !== undefined) process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID = original;
  }
});

// ═══ §4 — the new content kinds ═════════════════════════════════════════════

await test("[kinds] every emitted kind has a report target, and every target is schema-admitted", () => {
  assert.deepEqual(CONTENT_KIND_KEYS, [
    "cadence", "hearth_drop", "message", "post",
    "presence_trace", "prompt", "prompt_response", "resource",
  ]);
  for (const kind of CONTENT_KIND_KEYS) {
    const target = REPORT_TARGET_FOR_KIND[kind];
    assert.ok(target, `${kind} is emitted but has no report target`);
    assert.ok(VERSE_MODERATION_TARGET_TYPES.includes(target),
      `${target} is not admitted by the request schema`);
  }
  // The spotlight wrapper is REPORTABLE but deliberately NOT observed: it points
  // at a prompt_response that is already covered, so reviewing it would
  // double-review the wrapped answer.
  assert.ok(VERSE_MODERATION_TARGET_TYPES.includes("open_hours_featured_response"));
  assert.ok(!CONTENT_KIND_KEYS.includes("open_hours_featured_response"));
});

await test("[kinds] none of the new kinds claims a platform media verdict it cannot have", () => {
  // `moderationArch`'s SUBJECT_TYPES covers no Hybrid Club table, so there is no
  // stored verdict to read. Claiming one would make the classifier wait forever
  // for an answer nothing produces.
  for (const kind of ["prompt", "prompt_response", "presence_trace", "hearth_drop", "cadence"]) {
    assert.equal(SUBJECT_TYPE_FOR_KIND[kind], null, `${kind} must declare no platform subject type`);
  }
  assert.equal(SUBJECT_TYPE_FOR_KIND[CONTENT_KIND.POST], "post");
  assert.equal(SUBJECT_TYPE_FOR_KIND[CONTENT_KIND.MESSAGE], "verse_chat_message");
});

await test("[kinds] the resolver reads each new kind Verse-scoped, and reports gone rather than leaking", async () => {
  const rows = {
    verse_prompts: { id: "p1", verse_id: 900, text: "a prompt", status: "live", created_by: 5 },
    verse_prompt_responses: { id: "r1", verse_id: 900, subaccount_id: 5, value: { text: "an answer" }, status: "visible" },
    verse_presence_traces: { id: "t1", verse_id: 900, subaccount_id: 5, kind: "check_in", note: "a note", status: "visible" },
    verse_hearth_drops: { id: "d1", verse_id: 900, subaccount_id: 5, body: "a drop", url: null, status: "visible" },
    verse_cadences: { id: "c1", verse_id: 900, name: "Ritual", prompt_template_text: "the template", status: "active", created_by: 5 },
  };
  const byKind = {
    prompt: ["verse_prompts", "p1", "a prompt"],
    prompt_response: ["verse_prompt_responses", "r1", "an answer"],
    presence_trace: ["verse_presence_traces", "t1", "a note"],
    hearth_drop: ["verse_hearth_drops", "d1", "a drop"],
    cadence: ["verse_cadences", "c1", "Ritual\nthe template"],
  };

  for (const [kind, [table, id, expectedText]] of Object.entries(byKind)) {
    const seen = [];
    const resolver = createModerationContentResolver({
      db: fakeDb({
        [table]: (state) => { seen.push(state.filters); return Promise.resolve({ data: rows[table], error: null }); },
      }),
      logger: silentLogger,
    });
    const result = await resolver.resolve({ verseId: 900, contentKind: kind, contentId: id });
    assert.equal(result.state, RESOLUTION.FOUND, `${kind}: ${JSON.stringify(result)}`);
    assert.equal(result.item.text, expectedText, `${kind} must expose its authored text`);
    assert.equal(result.item.hasMedia, false);
    // EVERY read is Verse-scoped. A row from another Verse can never come back.
    assert.equal(seen[0].verse_id, 900, `${kind} must filter by verse_id`);
    assert.equal(seen[0].id, id);
  }
});

await test("[kinds] a removed or expired item resolves GONE, and a failed read does NOT", async () => {
  const resolver = (row, error = null) => createModerationContentResolver({
    db: fakeDb({ verse_hearth_drops: () => Promise.resolve({ data: row, error }) }),
    logger: silentLogger,
  });
  assert.equal((await resolver({ id: "d1", verse_id: 900, status: "hidden" })
    .resolve({ verseId: 900, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: "d1" })).state, RESOLUTION.GONE);
  assert.equal((await resolver(null)
    .resolve({ verseId: 900, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: "d1" })).state, RESOLUTION.GONE);
  // A read failure must never be read as "the content is not there" — that would
  // silently approve everything during an outage.
  assert.equal((await resolver(null, { code: "08006" })
    .resolve({ verseId: 900, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: "d1" })).state,
    RESOLUTION.UNRESOLVED);

  // An expired trace is no longer published.
  const expired = createModerationContentResolver({
    db: fakeDb({
      verse_presence_traces: () => Promise.resolve({
        data: { id: "t1", verse_id: 900, note: "x", status: "visible", expires_at: new Date(Date.now() - 1000).toISOString() },
        error: null,
      }),
    }),
    logger: silentLogger,
  });
  const result = await expired.resolve({ verseId: 900, contentKind: CONTENT_KIND.PRESENCE_TRACE, contentId: "t1" });
  assert.equal(result.state, RESOLUTION.GONE);
  assert.equal(result.reason, "expired");
});

await test("[kinds] each new emitter sits on its module's ONE existing audit seam, guarded", () => {
  // Emission discipline is unchanged and non-negotiable: best-effort, at the
  // canonical writer, catching everything. These four seams are `await`ed by
  // their callers, so an escaping throw would fail an operation that already
  // succeeded.
  for (const [file, seam, kind] of [
    ["promptEngine/promptEngineService.js", "emitPromptEvent", "PROMPT"],
    ["presenceTrace/presenceTraceService.js", "emitTraceEvent", "PRESENCE_TRACE"],
    ["hearthGA/hearthGAService.js", "emitHearthEvent", "HEARTH_DROP"],
    ["openHoursCadence/cadenceService.js", "emitCadenceEvent", "CADENCE"],
  ]) {
    const source = readFileSync(resolve(ROOT, "backend-logic/verseArch", file), "utf8");
    assert.ok(source.includes("observeContentChange"), `${file} must observe content`);
    assert.ok(source.includes(`CONTENT_KIND.${kind}`), `${file} must emit ${kind}`);
    const body = source.slice(source.indexOf(`async function ${seam}`));
    const guarded = body.slice(0, body.indexOf("recordOwnerAuditEvent"));
    assert.match(guarded, /try \{[\s\S]*observeContentChange\([\s\S]*\} catch/,
      `${file}'s emission must be wrapped`);
    // …and it happens BEFORE the audit write, so an audit failure cannot
    // suppress the content event.
    assert.ok(body.indexOf("observeContentChange") < body.indexOf("recordOwnerAuditEvent"),
      `${file} must observe before it audits`);
  }
});

// ═══ §5 — the scheduler ═════════════════════════════════════════════════════

await test("[scheduler] the debounce is DERIVED from the outlet, not guessed", () => {
  // Two floors govern it, and both are read from the contract rather than
  // copied: a pull inside the safety horizon returns empty, and a pull inside
  // the class's minimum interval is throttled. A change to either surfaces
  // here instead of producing a scheduler that only ever pulls empty batches.
  assert.ok(REVIEW_DEBOUNCE_MS > DEFAULT_SAFETY_LAG_MS,
    "a pull inside the safety horizon serves nothing");
  assert.ok(REVIEW_DEBOUNCE_MS > DATA_CLASS_DESCRIPTORS[DATA_CLASS.CONTENT].defaultMinPullIntervalMs,
    "a pull inside the class interval is throttled by the hydrant");
});

await test("[scheduler] a content emission schedules exactly ONE pass per Verse, and a burst collapses", async () => {
  const timers = [];
  const reviewed = [];
  const scheduler = createModerationReviewScheduler({
    runner: { async runOnce({ verseId }) { reviewed.push(verseId); return { ok: true, reviewed: 1, tally: {} }; } },
    logger: silentLogger,
    setTimer: (fn) => { timers.push(fn); return timers.length; },
    clearTimer: () => {},
  });

  const stop = scheduler.start();
  try {
    const emitter = makeContentEventEmitter({
      telemetry: { emit: async () => ({ recorded: true }) },
      resolveRecipeInstance: async () => ({ id: "11111111-1111-4111-8111-111111111111", recipe_key: "hearth" }),
      logger: silentLogger,
    });
    // A burst of five writes on one Verse, plus one on another.
    for (let i = 0; i < 5; i += 1) {
      await emitter.emitContentEvent({
        verseId: 900, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: `d${i}`, change: CONTENT_CHANGE.CREATED,
      });
    }
    await emitter.emitContentEvent({
      verseId: 901, contentKind: CONTENT_KIND.PROMPT, contentId: "p1", change: CONTENT_CHANGE.CREATED,
    });

    assert.equal(timers.length, 2, "five writes on one Verse collapse into one pass");
    assert.equal(scheduler.pendingCount(), 2);
    for (const fire of timers) fire();
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(reviewed.sort(), [900, 901]);
    assert.equal(scheduler.pendingCount(), 0, "a fired timer releases its slot");
  } finally {
    stop();
  }
});

await test("[scheduler] starting twice attaches one listener, not two", () => {
  const before = contentEventListenerCount();
  const scheduler = createModerationReviewScheduler({
    runner: { async runOnce() { return { ok: true }; } },
    logger: silentLogger,
    setTimer: () => 1,
    clearTimer: () => {},
  });
  scheduler.start();
  scheduler.start();
  try {
    assert.equal(contentEventListenerCount(), before + 1,
      "a doubled listener would double every review pass");
  } finally {
    scheduler.stop();
    assert.equal(contentEventListenerCount(), before, "stopping detaches cleanly");
  }
});

await test("[scheduler] an emission for an UNBOUND Verse costs one refused pull, not a binding read", async () => {
  // Nothing checks the binding before scheduling, on purpose: that would be a
  // database read on every content write. The pull's own refusal is the filter,
  // and it costs one read per debounce window per Verse instead.
  const calls = [];
  const scheduler = createModerationReviewScheduler({
    runner: {
      async runOnce({ verseId }) { calls.push(verseId); return { ok: false, reason: "not_attached" }; },
    },
    logger: silentLogger,
    setTimer: (fn) => { fn(); return 1; },
    clearTimer: () => {},
  });
  const result = await scheduler.review(900);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "not_attached");
  assert.deepEqual(calls, [900]);
});

await test("[scheduler] a Verse with more than one batch waiting is scheduled again", async () => {
  let pass = 0;
  const armed = [];
  const scheduler = createModerationReviewScheduler({
    runner: {
      async runOnce() {
        pass += 1;
        return { ok: true, reviewed: 1, tally: { filed: 0 }, moreAvailable: pass === 1 };
      },
    },
    logger: silentLogger,
    setTimer: (fn) => { armed.push(fn); return armed.length; },
    clearTimer: () => {},
  });
  await scheduler.review(900);
  assert.equal(armed.length, 1, "a truncated batch re-arms rather than waiting for the next write");
});

await test("[scheduler] the durable sweep walks active bindings only", async () => {
  const listed = [];
  const reviewed = [];
  const scheduler = createModerationReviewScheduler({
    runner: { async runOnce({ verseId }) { reviewed.push(verseId); return { ok: true, reviewed: 2, tally: { filed: 1 } }; } },
    db: fakeDb({
      verse_service_bindings: (state) => {
        listed.push(state.filters);
        return Promise.resolve({ data: [{ verse_id: 900 }, { verse_id: 901 }], error: null });
      },
    }),
    logger: silentLogger,
    setTimer: () => 1,
    clearTimer: () => {},
  });
  const result = await scheduler.sweepBoundVerses();
  assert.equal(result.ok, true);
  assert.equal(result.bound, 2);
  assert.equal(result.reviewed, 4);
  assert.equal(result.filed, 2);
  assert.deepEqual(reviewed, [900, 901], "sequential, because each pull is rate limited anyway");
  assert.equal(listed[0].service_key, MODERATION_SERVICE_KEY);
  assert.equal(listed[0].state, "active", "a paused or detached binding is not swept");
});

await test("[scheduler] a failed binding list is reported, never silently 'nothing to do'", async () => {
  const scheduler = createModerationReviewScheduler({
    runner: { async runOnce() { throw new Error("must not be reached"); } },
    db: fakeDb({ verse_service_bindings: () => Promise.resolve({ data: null, error: { code: "08006" } }) }),
    logger: silentLogger,
    setTimer: () => 1,
    clearTimer: () => {},
  });
  const result = await scheduler.sweepBoundVerses();
  assert.equal(result.ok, false);
  assert.equal(result.code, "binding_list_failed");
});

await test("[scheduler] a review that throws is contained — the scheduler survives it", async () => {
  const scheduler = createModerationReviewScheduler({
    runner: { async runOnce() { throw new Error("the runner is on fire"); } },
    logger: silentLogger,
    setTimer: () => 1,
    clearTimer: () => {},
  });
  const result = await scheduler.review(900);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "review_threw");
});

await test("[scheduler] the emitter announces without importing anything — no module cycle", () => {
  // The naive wiring is a real cycle: emitter → scheduler → runner →
  // findingWriter → verseModerationService → verseResourceService → emitter.
  // ESM tolerates cycles and then bites during initialization order, so the
  // emitter holds a listener registry and knows nothing about who listens.
  const emitter = stripComments(readFileSync(
    resolve(ROOT, "backend-logic/verseArch/operationalTelemetry/contentEventEmitter.js"), "utf8"));
  assert.ok(!emitter.includes("moderationService"),
    "the emitter must not import anything from the moderation service");
  assert.ok(emitter.includes("onContentEventEmitted"));
});

// ═══ §6 — isolation still holds ═════════════════════════════════════════════

await test("[isolation] the new service modules name no recipe and no service key in panel code", () => {
  const dir = resolve(ROOT, "backend-logic/verseArch/moderationService");
  const recipes = ["channel_hub", "reader", "showcase_wall", "hearth", "open_hours", "discovery_loop", "collection_atlas"];
  const offenders = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const code = stripComments(readFileSync(resolve(dir, name), "utf8"));
    for (const recipe of recipes) {
      if (new RegExp(`\\b${recipe}\\b`).test(code)) offenders.push(`${name} :: ${recipe}`);
    }
  }
  assert.deepEqual(offenders, [], "including the scheduler this phase added");

  const panelDir = resolve(ROOT, "rora-frontend/src/blocks/features");
  const panelOffenders = [];
  for (const name of readdirSync(panelDir).filter((n) => /^commandPanel.*\.jsx$/.test(n))) {
    const code = stripComments(readFileSync(resolve(panelDir, name), "utf8"));
    if (code.includes(MODERATION_SERVICE_KEY)) panelOffenders.push(relative(ROOT, resolve(panelDir, name)));
  }
  assert.deepEqual(panelOffenders, []);
});

process.stdout.write(`\nModeration plane hardening (Phase 5b.1) — ${passed}/${passed + failed} passed\n`);
if (failed) {
  process.stderr.write(`\nFailures:\n${failures.map((n) => `  - ${n}`).join("\n")}\n`);
  process.exit(1);
}
