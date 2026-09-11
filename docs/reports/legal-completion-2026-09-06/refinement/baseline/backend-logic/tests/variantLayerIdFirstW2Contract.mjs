// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate G ID-first W-2 + Gate E relational-twin
// OFFLINE contract
// =====================================================================
//
// PURE-logic proof (NO database, NO network). Two parts:
//
//  A. finalizeIdFirstEligibleVerse (Gate G, D-028) — the fail-closed
//     canonicalize -> D-026 invariants -> activate sequence, exercised with
//     fakes across the brief §12 matrix: success, canonicalize failure, config
//     authority failure, projection-shape failure (wrapper/preview/WRONG numeric
//     id), idempotent already-canonical, cleanup/recovery when the failed-status
//     write itself throws, and the invariant that a non-activation NEVER writes
//     'active' (no active eligible-legacy result) and always leaves a hidden,
//     cleanable record.
//
//  B. Gate E relational-twin service passthrough — configCoreService.applyMutation
//     forwards relationalSlug/relationalVisibility to rpcApplyMutation (and
//     defaults them to null), so the W-1 canonical mutation can mirror
//     slug/visibility onto `verses` atomically (the SQL behavior itself is proven
//     against real Postgres in variantLayerW1RelationalTwinPgProof.mjs).
//
//   node backend-logic/tests/variantLayerIdFirstW2Contract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import {
  finalizeIdFirstEligibleVerse,
  ID_FIRST_HIDDEN_STATUSES,
  ID_FIRST_STATUS,
  FINALIZE_STAGE,
} from "../verseArch/configCore/idFirstFinalize.js";
import { CANON_RESULT } from "../verseArch/configCore/canonicalizeVerse.js";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import { compilePersistedProjection } from "../verseArch/configCore/runtimeProjection.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

const VID = 730001;

// A minimal VALID D-026 persisted payload (top-level runtime shape, real numeric
// id, previewMode:false, manifest + routes objects).
const validProj = (id = VID) => ({ id, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} } });
// The exact incident shape — the compiler RESULT WRAPPER.
const wrapperProj = (id = VID) => ({ valid: true, payload: validProj(id), warnings: [] });

// Build finalize deps with recording of every setVerseStatus call.
function makeDeps({ canonResult, canonThrows = false, configFull, stored, setThrows = false } = {}) {
  const calls = { statuses: [], canonicalizeCalled: 0 };
  const deps = {
    canonicalize: async () => { calls.canonicalizeCalled += 1; if (canonThrows) throw new Error("canon boom"); return canonResult; },
    readConfigFull: async () => configFull,
    readStoredProjection: async () => stored,
    setVerseStatus: async (id, status) => { calls.statuses.push(status); if (setThrows) throw new Error("status boom"); return { verse_id: id, status }; },
    logger: { warn() {}, error() {} },
  };
  return { calls, deps };
}
const neverActive = (calls) => assert.ok(!calls.statuses.includes(ID_FIRST_STATUS.ACTIVE), "must NEVER write 'active' on a non-activation");

console.log("A. finalizeIdFirstEligibleVerse — Gate G §12 matrix");

await ok("A1 success -> canonicalized + valid projection -> ACTIVATE (only 'active' written)", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.CANONICALIZED },
    configFull: { config_authority: "canonical", config_revision: 1 },
    stored: validProj(),
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, true);
  assert.equal(out.ok, true);
  assert.equal(out.stage, FINALIZE_STAGE.ACTIVATED);
  assert.equal(out.configRevision, 1);
  assert.deepEqual(calls.statuses, [ID_FIRST_STATUS.ACTIVE]);
});

await ok("A2 idempotent already-canonical + valid projection -> ACTIVATE", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.ALREADY_CANONICAL },
    configFull: { config_authority: "canonical", config_revision: 1 },
    stored: validProj(),
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, true);
  assert.deepEqual(calls.statuses, [ID_FIRST_STATUS.ACTIVE]);
});

await ok("A3 canonicalize PARITY_FAILED -> fail-closed, hidden 'failed', NO active", async () => {
  const { calls, deps } = makeDeps({ canonResult: { result: CANON_RESULT.PARITY_FAILED, reason: "b_ne_c" } });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.ok, false);
  assert.equal(out.stage, FINALIZE_STAGE.CANONICALIZE);
  assert.deepEqual(calls.statuses, [ID_FIRST_STATUS.FAILED]);
  neverActive(calls);
});

await ok("A4 canonicalize SKIPPED_PINNED_LEGACY -> fail-closed (no guessed identity)", async () => {
  const { calls, deps } = makeDeps({ canonResult: { result: CANON_RESULT.SKIPPED_PINNED_LEGACY } });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.CANONICALIZE);
  neverActive(calls);
});

await ok("A5 canonicalize THROWS -> fail-closed (stage error), hidden 'failed', does NOT rethrow", async () => {
  const { calls, deps } = makeDeps({ canonThrows: true });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.ERROR);
  assert.ok(calls.statuses.includes(ID_FIRST_STATUS.FAILED));
  neverActive(calls);
});

await ok("A6 config-init authority failure (authority=legacy) -> fail-closed", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.CANONICALIZED },
    configFull: { config_authority: "legacy", config_revision: 1 },
    stored: validProj(),
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.INVARIANT_AUTHORITY);
  neverActive(calls);
});

await ok("A7 config-init failure (no config row) -> fail-closed invariant_authority", async () => {
  const { calls, deps } = makeDeps({ canonResult: { result: CANON_RESULT.CANONICALIZED }, configFull: null, stored: validProj() });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.INVARIANT_AUTHORITY);
  neverActive(calls);
});

await ok("A8 projection is a compiler WRAPPER -> fail-closed invariant_projection", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.CANONICALIZED },
    configFull: { config_authority: "canonical", config_revision: 1 },
    stored: wrapperProj(),
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.INVARIANT_PROJECTION);
  neverActive(calls);
});

await ok("A9 real numeric identity: projection carries the WRONG id -> fail-closed", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.CANONICALIZED },
    configFull: { config_authority: "canonical", config_revision: 1 },
    stored: validProj(999999), // id != VID
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.INVARIANT_PROJECTION);
  neverActive(calls);
});

await ok("A10 projection previewMode=true -> fail-closed invariant_projection", async () => {
  const { calls, deps } = makeDeps({
    canonResult: { result: CANON_RESULT.CANONICALIZED },
    configFull: { config_authority: "canonical", config_revision: 1 },
    stored: { id: VID, previewMode: true, manifest: {}, routes: {} },
  });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.INVARIANT_PROJECTION);
  neverActive(calls);
});

await ok("A11 cleanup/recovery: failed-status write throws -> no rethrow, not activated, stays hidden", async () => {
  const { calls, deps } = makeDeps({ canonResult: { result: CANON_RESULT.PARITY_FAILED }, setThrows: true });
  const out = await finalizeIdFirstEligibleVerse({ verseId: VID, deps });
  assert.equal(out.activated, false);
  assert.equal(out.stage, FINALIZE_STAGE.CANONICALIZE);
  // attempted to hide (write 'failed'); it threw, but the orchestrator swallowed it.
  assert.deepEqual(calls.statuses, [ID_FIRST_STATUS.FAILED]);
  neverActive(calls);
});

await ok("A12 missing required deps -> guard throws", async () => {
  await assert.rejects(() => finalizeIdFirstEligibleVerse({ verseId: VID, deps: { canonicalize: async () => ({}) } }));
});

await ok("A13 hidden birth statuses constant is [provisioning, failed] and excludes active", async () => {
  assert.deepEqual([...ID_FIRST_HIDDEN_STATUSES], ["provisioning", "failed"]);
  assert.ok(!ID_FIRST_HIDDEN_STATUSES.includes(ID_FIRST_STATUS.ACTIVE));
  assert.equal(ID_FIRST_STATUS.PROVISIONING, "provisioning");
  assert.equal(ID_FIRST_STATUS.FAILED, "failed");
  assert.equal(ID_FIRST_STATUS.ACTIVE, "active");
});

console.log("\nB. Gate E relational-twin — service passthrough");

const bc = { archetype: "editorial_journal", recipe: "reader", name: "Journal", slug: "journal", tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, designProfile: { accent: "sepia" }, behaviorOverrides: {} };
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: ri, manifest: null });
const proj = compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: canonicalToCompilerInput(config), verseId: VID });

function fakeOwnedModel() {
  const state = { mutationArgs: null };
  return {
    state,
    async readVerseOwnership() { return { exists: true, isPredefined: false, ownerUserId: 4242 }; },
    async rpcApplyMutation(args) { state.mutationArgs = args; return { revision: 2, replayed: false }; },
  };
}
const noRate = async () => ({ allowed: true });

await ok("B1 applyMutation FORWARDS relationalSlug/relationalVisibility to the RPC", async () => {
  const model = fakeOwnedModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyMutation({
    verseId: VID, actorUserId: 4242, expectedRevision: 1, mutationClass: "instant",
    patch: {}, afterConfig: config, touchedPaths: [""], idempotencyKey: "k1",
    compiledPayload: proj, payloadVersion: 2,
    relationalSlug: "new-journal", relationalVisibility: "public",
  });
  assert.equal(model.state.mutationArgs.relationalSlug, "new-journal");
  assert.equal(model.state.mutationArgs.relationalVisibility, "public");
});

await ok("B2 applyMutation defaults relational twins to null when not supplied", async () => {
  const model = fakeOwnedModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyMutation({
    verseId: VID, actorUserId: 4242, expectedRevision: 1, mutationClass: "instant",
    patch: {}, afterConfig: config, touchedPaths: [""], idempotencyKey: "k2",
    compiledPayload: proj, payloadVersion: 2,
  });
  assert.equal(model.state.mutationArgs.relationalSlug, null);
  assert.equal(model.state.mutationArgs.relationalVisibility, null);
});

console.log(`\nID-FIRST W-2 + RELATIONAL-TWIN OFFLINE CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
