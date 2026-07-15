// =====================================================================
// Variant Layer — Phase 3 RECOVERY — System projection repair contract
// =====================================================================
// Proves applySystemProjectionRepair: a no-intent-change `migration` revision by
// actor 'system' that re-stamps a VALIDATED projection, preserves the config
// hash, derives a fresh effective hash, is NOT owner-gated, and rejects an
// invalid projection. Uses the REAL service with a fake model.
// Run: node backend-logic/tests/variantLayerProjectionRepairContract.mjs

import assert from "node:assert/strict";
import { makeConfigCoreService } from "../verseArch/configCore/configCoreService.js";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { compilePersistedProjection } from "../verseArch/configCore/runtimeProjection.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";

let passed = 0, failed = 0;
async function ok(name, fn) {
  try { await fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

const VID = 900777;
const bc = {
  archetype: "editorial_journal", recipe: "reader", name: "Journal", slug: "journal",
  tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" },
  designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: ri, manifest: null });
const projection = compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: canonicalToCompilerInput(config), verseId: VID });

function fakeModel(onMutation) {
  const state = { mutationArgs: null, ownershipCalled: false };
  return {
    state,
    async rpcApplyMutation(args) { state.mutationArgs = args; return (onMutation && onMutation(args)) || { revision: 2, replayed: false }; },
    async readVerseOwnership() { state.ownershipCalled = true; throw new Error("requireOwner must NOT run for a system repair"); },
  };
}
const noRate = async () => ({ allowed: true });

await ok("system repair sends exact system/migration args + validated projection", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await service.applySystemProjectionRepair({
    verseId: VID, expectedRevision: 1, config, compiledPayload: projection, payloadVersion: 2,
    idempotencyKey: `phase3_projection_repair:${VID}:v1`,
    impact: { reason: "phase3_projection_repair" },
    events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(VID), privacyClass: "internal", payload: {} }],
  });
  assert.equal(r.revision, 2);
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
  const a = model.state.mutationArgs;
  assert.equal(a.actorType, "system");
  assert.equal(a.actorId, null);
  assert.equal(a.mutationClass, "migration");
  assert.deepEqual(a.afterConfig, config);              // intent unchanged
  assert.equal(a.afterConfigHash, configHash(config));  // config hash preserved
  assert.match(a.effectiveHash, /^[0-9a-f]{64}$/);      // fresh effective hash present
  assert.equal(a.compiledPayload, projection);          // validated projection stamped
  assert.equal(a.payloadVersion, 2);
  assert.equal(a.idempotencyKey, `phase3_projection_repair:${VID}:v1`);
  assert.equal(a.impact.reason, "phase3_projection_repair");
  assert.equal(a.rollbackOf, null);
  assert.equal(a.events.length, 1);
  assert.equal(a.events[0].eventType, "config.applied");
  assert.equal(model.state.ownershipCalled, false);     // NOT owner-gated
});

await ok("rejects a missing/invalid compiled projection", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await assert.rejects(
    () => service.applySystemProjectionRepair({ verseId: VID, expectedRevision: 1, config, compiledPayload: null, idempotencyKey: "k" }),
    (err) => { assert.equal(err.code, "invalid_config"); return true; }
  );
  assert.equal(model.state.mutationArgs, null); // never reached the RPC
});

await ok("rejects a non-positive expectedRevision", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await assert.rejects(
    () => service.applySystemProjectionRepair({ verseId: VID, expectedRevision: 0, config, compiledPayload: projection, idempotencyKey: "k" }),
    (err) => { assert.equal(err.code, "stale_revision"); return true; }
  );
});

await ok("replayed flag is surfaced from the RPC (idempotent resume)", async () => {
  const model = fakeModel(() => ({ revision: 2, replayed: true }));
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await service.applySystemProjectionRepair({
    verseId: VID, expectedRevision: 2, config, compiledPayload: projection, payloadVersion: 2,
    idempotencyKey: `phase3_projection_repair:${VID}:v1`,
  });
  assert.equal(r.replayed, true);
});

console.log(`\nProjection repair contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
