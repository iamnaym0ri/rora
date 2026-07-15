// =====================================================================
// Variant Layer — Phase 3 — Per-Verse canonicalizer contract (offline)
// =====================================================================
// Proves the canonicalization orchestrator: parity gate, identity guards,
// idempotency, dry-run, and the exact init arguments (effective_hash, projection,
// expected-legacy-source guard). Uses the REAL service with a fake model.
// Run: node backend-logic/tests/variantLayerCanonicalizeVerseContract.mjs

import assert from "node:assert/strict";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import { canonicalizeVerse, CANON_RESULT } from "../verseArch/configCore/canonicalizeVerse.js";

let passed = 0, failed = 0;
async function ok(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

function builderConfig(overrides = {}) {
  return {
    archetype: "editorial_journal", recipe: "reader", name: "Journal",
    slug: "journal", tone: "expressive", privacy: "public",
    hero: { type: "palette", value: "#7c5cff" }, designProfile: { accent: "sepia" }, behaviorOverrides: {},
    ...overrides,
  };
}
function recipeInstance(overrides = {}) {
  return { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1", ...overrides };
}

// Fake model that records the init args and can simulate every lane.
function fakeModel({ exists = true, isPredefined = false, existingConfig = null, builder = builderConfig(), ri = recipeInstance(), pinnedLegacy = false } = {}) {
  const state = { initArgs: null, canonicalAfter: existingConfig };
  return {
    state,
    async readVerseOwnership() { return { exists, isPredefined, ownerUserId: 7, templateKey: "aesthetic_club" }; },
    async readVerseConfigFull() { return state.canonicalAfter; },
    async readVerseBuilderState() {
      return { builderConfig: builder, recipeInstance: ri, manifest: null, storedCompiledPayload: null, templateKey: "aesthetic_club", pinnedLegacy };
    },
    async rpcApplyInit(args) {
      state.initArgs = args;
      // simulate the DB now holding a canonical row
      state.canonicalAfter = { config_authority: "canonical", config_revision: 1, config: args.config };
      return { revision: 1, replayed: false };
    },
    // unused by init path
    async rpcApplyMutation() { throw new Error("unexpected"); },
    async rpcApplyRollback() { throw new Error("unexpected"); },
  };
}
const noRate = async () => ({ allowed: true });

await ok("canonicalizes an eligible verse with exact init args", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 900501, actorId: null, payloadVersion: 4 });
  assert.equal(r.result, CANON_RESULT.CANONICALIZED);
  assert.equal(r.configRevision, 1);
  assert.equal(r.canonicalVerified, true);
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
  // exact init args
  const a = model.state.initArgs;
  assert.equal(a.actorType, "system");
  assert.match(a.effectiveHash, /^[0-9a-f]{64}$/);
  assert.notEqual(a.effectiveHash, a.configHash);
  assert.equal(a.payloadVersion, 4);
  assert.deepEqual(a.expectedBuilderConfig, builderConfig()); // race-safe stale guard
  assert.ok(a.compiledPayload && typeof a.compiledPayload === "object"); // projection stamped
  assert.equal(a.config.relationshipContractKey, "legacy_open");
  assert.equal(a.config.identity.recipeKey, "reader");
});

await ok("predefined verse is skipped (isolated from Config Core)", async () => {
  const model = fakeModel({ isPredefined: true });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 1 });
  assert.equal(r.result, CANON_RESULT.SKIPPED_PREDEFINED);
});

await ok("pinned-legacy verse is skipped (never guessed)", async () => {
  const model = fakeModel({ pinnedLegacy: true, ri: null });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 2 });
  assert.equal(r.result, CANON_RESULT.SKIPPED_PINNED_LEGACY);
});

await ok("already-canonical verse is a no-op (idempotent)", async () => {
  const model = fakeModel({ existingConfig: { config_authority: "canonical", config_revision: 3 } });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 3 });
  assert.equal(r.result, CANON_RESULT.ALREADY_CANONICAL);
  assert.equal(r.configRevision, 3);
  assert.equal(model.state.initArgs, null); // no init attempted
});

await ok("parity failure blocks canonicalization (non-integer builder value)", async () => {
  const model = fakeModel({ builder: builderConfig({ designProfile: { opacity: 0.5 } }) });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 4 });
  assert.equal(r.result, CANON_RESULT.PARITY_FAILED);
  assert.equal(model.state.initArgs, null); // never inits a non-neutral verse
});

await ok("dry-run performs NO init", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await canonicalizeVerse({ service, model, verseId: 5, dryRun: true });
  assert.equal(r.result, CANON_RESULT.CANONICALIZED);
  assert.equal(r.dryRun, true);
  assert.equal(model.state.initArgs, null);
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
});

console.log(`\nCanonicalizer contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
