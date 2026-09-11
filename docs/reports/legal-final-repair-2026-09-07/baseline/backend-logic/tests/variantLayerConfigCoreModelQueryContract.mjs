// =====================================================================
// Variant Layer — F-02 production-model QUERY-CONTRACT (Gate L §17 / D-032)
// =====================================================================
//
// Pins the EXACT PostgREST query construction of the PRODUCTION Config Core model
// by injecting a recording Supabase-shaped client into makeConfigCoreModel() and
// asserting the built query — WITHOUT a database. This is the focused regression
// for the audit-escaped bug: readLatestVerseEvent() previously selected a
// nonexistent `created_at` column (the fake-model offline test and the direct-SQL
// PG proof both bypassed the real model, so neither could catch it). The verse
// audit column is `occurred_at`.
//
//   node backend-logic/tests/variantLayerConfigCoreModelQueryContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import { makeConfigCoreModel } from "../verseArch/configCore/configCoreModel.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

// A minimal chainable PostgREST-shaped recorder. Every builder method records its
// call and returns the (thenable) builder so `await q` resolves. `from(table)`
// starts a fresh record.
function makeRecordingClient() {
  const records = [];
  function newBuilder() {
    const rec = { table: null, selectStr: null, selectOpts: null, eqs: [], orders: [], limit: null, maybeSingle: false };
    const resolved = { data: [], count: 0, error: null };
    const builder = {
      _rec: rec,
      select(str, opts) { rec.selectStr = str; rec.selectOpts = opts || null; return builder; },
      eq(col, val) { rec.eqs.push([col, val]); return builder; },
      gt(col, val) { rec.gt = [col, val]; return builder; },
      order(col, opts) { rec.orders.push([col, opts]); return builder; },
      limit(n) { rec.limit = n; return builder; },
      maybeSingle() { rec.maybeSingle = true; return Promise.resolve(resolved); },
      then(res, rej) { return Promise.resolve(resolved).then(res, rej); },
    };
    return { builder, rec };
  }
  const client = {
    from(table) { const { builder, rec } = newBuilder(); rec.table = table; records.push(rec); return builder; },
    rpc() { throw new Error("rpc must not be called by a read query-contract"); },
  };
  return { client, records, last: () => records[records.length - 1] };
}

console.log("F-02 production-model query-contract (Gate L §17 / D-032)");

await ok("readLatestVerseEvent SELECTS occurred_at and NEVER created_at (the escaped bug)", async () => {
  const { client, last } = makeRecordingClient();
  const model = makeConfigCoreModel(client);
  await model.readLatestVerseEvent(208);
  const rec = last();
  assert.equal(rec.table, "verse_events", "queries verse_events");
  assert.ok(/\boccurred_at\b/.test(rec.selectStr), `select must include occurred_at (got: ${rec.selectStr})`);
  assert.ok(!/\bcreated_at\b/.test(rec.selectStr), `select must NOT include created_at (got: ${rec.selectStr})`);
});

await ok("readLatestVerseEvent orders by id desc, limit 1, filters verse_id", async () => {
  const { client, last } = makeRecordingClient();
  const model = makeConfigCoreModel(client);
  await model.readLatestVerseEvent(208);
  const rec = last();
  assert.deepEqual(rec.orders, [["id", { ascending: false }]], "orders by id descending (latest first)");
  assert.equal(rec.limit, 1, "limit 1 (single latest)");
  assert.deepEqual(rec.eqs, [["verse_id", 208]], "filters by verse_id only when no eventType");
});

await ok("readLatestVerseEvent adds the event_type filter when a type is supplied", async () => {
  const { client, last } = makeRecordingClient();
  const model = makeConfigCoreModel(client);
  await model.readLatestVerseEvent(208, "config.authority_fallback");
  const rec = last();
  assert.deepEqual(rec.eqs, [["verse_id", 208], ["event_type", "config.authority_fallback"]], "adds event_type eq when provided");
});

await ok("readLatestVerseEvent projects exactly the audit columns verify() needs", async () => {
  const { client, last } = makeRecordingClient();
  const model = makeConfigCoreModel(client);
  await model.readLatestVerseEvent(208, "config.authority_return");
  const cols = last().selectStr.split(",").map((c) => c.trim()).sort();
  assert.deepEqual(cols, ["config_revision", "event_type", "id", "occurred_at", "verse_id"], "exact audit-event projection");
});

await ok("countVerseConfigRevisions uses an exact head count on verse_config_revisions filtered by verse_id", async () => {
  const { client, last } = makeRecordingClient();
  const model = makeConfigCoreModel(client);
  await model.countVerseConfigRevisions(208);
  const rec = last();
  assert.equal(rec.table, "verse_config_revisions");
  assert.deepEqual(rec.selectOpts, { count: "exact", head: true }, "exact head count (no rows fetched)");
  assert.deepEqual(rec.eqs, [["verse_id", 208]]);
});

await ok("the default model (real service-role client) exposes the same reads (exports preserved)", async () => {
  const mod = await import("../verseArch/configCore/configCoreModel.js");
  for (const fn of ["readLatestVerseEvent", "countVerseConfigRevisions", "readVerseConfigFull", "readVerseBuilderState", "readVerseOwnership", "rpcAuthorityFallback", "rpcReturnToCanonical", "configCoreModel", "makeConfigCoreModel"]) {
    assert.ok(mod[fn] != null, `export ${fn} preserved`);
  }
  assert.equal(typeof mod.configCoreModel.readLatestVerseEvent, "function", "configCoreModel object method preserved");
});

console.log(`\nCONFIG CORE MODEL QUERY-CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
