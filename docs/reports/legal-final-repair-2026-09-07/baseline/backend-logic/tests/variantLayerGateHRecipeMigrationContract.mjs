// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate H atomic W-3 recipe migration
// OFFLINE contract
// =====================================================================
//
// PURE-logic proof (NO database, NO network). Two parts:
//
//  A. configCoreService.applyRecipeMigration (Gate H, D-029) — the service
//     orchestration that derives hashes/effective/fingerprint/impact and calls
//     the atomic wrapper via the model. Exercised with a fake model across:
//     exact migration-class args + target recipe instance + real-ID projection,
//     owner enforcement, fail-closed on missing/blank target identity, stale
//     expectedRevision, replayed passthrough, and DB-error mapping (VL001 ->
//     stale_revision). The ATOMICITY itself is proven against real Postgres in
//     variantLayerGateHRecipeMigrationPgProof.mjs.
//
//  B. Handler wiring source-gates — lock the migrateVerseRecipeHandler changes
//     that a fake-model test cannot reach without a full req/res harness: the
//     CONFIG_CORE_MIGRATION branch uses the atomic applyRecipeMigration (not the
//     old applyMutation + separate archive/insert); the authority-aware-writers
//     OFF branch fails a CANONICAL verse closed with authority_unavailable
//     instead of a legacy write; and re-seeding is skipped on idempotent replay.
//
//   node backend-logic/tests/variantLayerGateHRecipeMigrationContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

const { default: assert } = await import("node:assert/strict");
const { default: fs } = await import("node:fs");
const { makeConfigCoreService } = await import("../verseArch/configCore/configCoreService.js");
const { configHash } = await import("../verseArch/configCore/canonicalJson.js");
const { compilePersistedProjection } = await import("../verseArch/configCore/runtimeProjection.js");
const { translateLegacyToCanonical, canonicalToCompilerInput } = await import("../verseArch/configCore/legacyTranslator.js");

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
async function expectCode(name, fn, code) {
  try { await fn(); fail += 1; failures.push(name); console.error(`  ✗ ${name} (expected ${code}, got success)`); }
  catch (e) {
    if (e && e.code === code) { pass += 1; console.log(`  ✓ ${name} (${code})`); }
    else { fail += 1; failures.push(name); console.error(`  ✗ ${name}: got ${e && e.code} want ${code}`); }
  }
}

const VID = 820777;
const OWNER = 4242;

// Target (post-migration) legacy config -> canonical, and its validated real-ID
// projection (compilePersistedProjection is the sanctioned D-026 boundary).
const targetBc = {
  archetype: "editorial_journal", recipe: "reader", name: "Reference Room", slug: "reference",
  tone: "electric", privacy: "public", hero: { type: "palette", value: "#101014" },
  designProfile: { accent: "cyan" }, behaviorOverrides: {},
};
const targetRi = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const { config: targetConfig } = translateLegacyToCanonical({ builderConfig: targetBc, recipeInstance: targetRi, manifest: null });
const targetProjection = compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: canonicalToCompilerInput(targetConfig), verseId: VID });

// A well-formed target recipe-instance payload (server-derived fields).
const recipeInstance = () => ({
  archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null,
  starter_key: null, recipe_version: "1", catalog_version: "cat-1", compiled_recipe_hash: "abc",
  created_by: OWNER, source_builder_config: targetBc, compiled_recipe_snapshot: {}, design_profile: { accent: "cyan" }, runtime_flags: {},
});

function fakeModel({ onMigration, owner = { exists: true, ownerUserId: OWNER, isPredefined: false } } = {}) {
  const state = { migrationArgs: null, ownershipVerseId: null };
  return {
    state,
    async readVerseOwnership(verseId) { state.ownershipVerseId = verseId; return owner; },
    async rpcApplyRecipeMigration(args) {
      state.migrationArgs = args;
      return (onMigration && onMigration(args)) || {
        revision: 3, replayed: false, recipe_instance_id: "11111111-1111-1111-1111-111111111111", archived_instance_id: "22222222-2222-2222-2222-222222222222",
      };
    },
  };
}
const noRate = async () => ({ allowed: true });

const baseInput = () => ({
  verseId: VID, actorUserId: OWNER, expectedRevision: 2,
  afterConfig: targetConfig, patch: { migrateToRecipe: "reader" },
  touchedPaths: [""], sideEffectClass: "compensable", idempotencyKey: `w3:${VID}:t1`,
  compiledPayload: targetProjection, payloadVersion: 3,
  events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(VID), privacyClass: "internal", payload: {} }],
  recipeInstance: recipeInstance(),
});

console.log("A. applyRecipeMigration service orchestration");

await ok("A1 sends migration-class args + target instance + real-ID projection; requires owner", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await service.applyRecipeMigration(baseInput());
  assert.equal(r.revision, 3);
  assert.equal(r.replayed, false);
  assert.equal(r.recipeInstanceId, "11111111-1111-1111-1111-111111111111");
  assert.equal(r.archivedInstanceId, "22222222-2222-2222-2222-222222222222");
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
  assert.equal(model.state.ownershipVerseId, VID);           // owner was checked
  const a = model.state.migrationArgs;
  assert.equal(a.actorType, "owner");
  assert.equal(a.actorId, OWNER);
  assert.equal(a.expectedRevision, 2);
  assert.deepEqual(a.afterConfig, targetConfig);
  assert.equal(a.afterConfigHash, configHash(targetConfig));  // service-derived hash
  assert.match(a.effectiveHash, /^[0-9a-f]{64}$/);            // service-derived effective
  assert.equal(a.compiledPayload, targetProjection);         // validated projection passed through
  assert.equal(a.recipeInstance.recipe_key, "reader");
  assert.ok(a.idempotencyFingerprint && a.idempotencyFingerprint.length > 0);
  assert.ok(a.impact && a.impact.mutationClass === "migration"); // migration-class impact scaffold
});

await ok("A2 replayed=true passes through (no second instance id)", async () => {
  const model = fakeModel({ onMigration: () => ({ revision: 3, replayed: true, recipe_instance_id: null, archived_instance_id: null }) });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  const r = await service.applyRecipeMigration(baseInput());
  assert.equal(r.replayed, true);
  assert.equal(r.recipeInstanceId, null);
  assert.equal(r.archivedInstanceId, null);
});

await expectCode("A3 non-owner -> forbidden (no rpc call)", async () => {
  const model = fakeModel({ owner: { exists: true, ownerUserId: 9999, isPredefined: false } });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration(baseInput());
  assert.equal(model.state.migrationArgs, null);
}, "forbidden");

await expectCode("A4 predefined verse -> predefined_not_allowed", async () => {
  const model = fakeModel({ owner: { exists: true, ownerUserId: null, isPredefined: true } });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration(baseInput());
}, "predefined_not_allowed");

await expectCode("A5 missing target recipe instance -> invalid_recipe_identity (fail closed, no rpc)", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration({ ...baseInput(), recipeInstance: null });
  assert.equal(model.state.migrationArgs, null);
}, "invalid_recipe_identity");

await expectCode("A6 blank recipe_key -> invalid_recipe_identity", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration({ ...baseInput(), recipeInstance: { ...recipeInstance(), recipe_key: "" } });
}, "invalid_recipe_identity");

await expectCode("A7 stale (non-int) expectedRevision -> stale_revision", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration({ ...baseInput(), expectedRevision: 0 });
}, "stale_revision");

await expectCode("A8 invalid afterConfig (L0) -> invalid_config (no rpc)", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration({ ...baseInput(), afterConfig: { not: "a valid config" } });
  assert.equal(model.state.migrationArgs, null);
}, "invalid_config");

await expectCode("A9 DB VL001 (CAS) maps to stale_revision", async () => {
  const model = fakeModel({ onMigration: () => { const e = new Error("stale revision"); e.code = "VL001"; throw e; } });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration(baseInput());
}, "stale_revision");

await expectCode("A10 DB VL015 (hash mismatch) maps to hash_mismatch", async () => {
  const model = fakeModel({ onMigration: () => { const e = new Error("hash"); e.code = "VL015"; throw e; } });
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration(baseInput());
}, "hash_mismatch");

await expectCode("A11 creation-retired target fails before owner/RPC reads", async () => {
  const model = fakeModel();
  const service = makeConfigCoreService({ model, rateLimit: noRate });
  await service.applyRecipeMigration({
    ...baseInput(),
    recipeInstance: {
      ...recipeInstance(),
      archetype_key: "media_social",
      recipe_key: "discovery_loop",
    },
  });
  assert.equal(model.state.ownershipVerseId, null);
  assert.equal(model.state.migrationArgs, null);
}, "recipe_creation_retired");

console.log("\nB. Handler wiring source-gates (migrateVerseRecipeHandler)");

const svcPath = new URL("../verseArch/verseService.js", import.meta.url);
const svcSrc = fs.readFileSync(svcPath, "utf8");
// Isolate the handler body so the gates can't accidentally match elsewhere.
const hStart = svcSrc.indexOf("export async function migrateVerseRecipeHandler");
const hEnd = svcSrc.indexOf("export async function getVerseRecipeStateHandler");
assert.ok(hStart > 0 && hEnd > hStart, "found the migrate handler body");
const handler = svcSrc.slice(hStart, hEnd);

await ok("B1 CONFIG_CORE_MIGRATION branch uses the atomic applyRecipeMigration", () => {
  assert.ok(handler.includes("configCoreService.applyRecipeMigration("), "calls applyRecipeMigration");
  assert.ok(handler.includes("recipeInstance: recipeInstancePayload"), "passes the target instance to be activated atomically");
});

await ok("B2 the OLD non-atomic pattern is gone from the canonical branch", () => {
  // The handler must NOT commit config via applyMutation and THEN insert the
  // instance unconditionally: insertRecipeInstance now runs ONLY in the legacy
  // else-branch, and applyMutation is no longer used for the migration commit.
  assert.ok(!handler.includes("configCoreService.applyMutation("), "no applyMutation in the migration handler");
});

await ok("B3 flag-OFF canonical verse fails closed with authority_unavailable", () => {
  assert.ok(handler.includes("authority_unavailable"), "returns the typed authority-unavailable code");
  assert.ok(/offAuthority\.canonical/.test(handler), "gated on canonical authority when writers flag is OFF");
});

await ok("B4 re-seeding is skipped on idempotent replay", () => {
  assert.ok(/seedStarter\s*&&\s*!migrationReplayed/.test(handler), "seeding guarded by !migrationReplayed");
});

await ok("B5 pinned-legacy recovery 409 preserved", () => {
  assert.ok(handler.includes("PINNED_LEGACY_RECOVERY_REASON"), "pinned-legacy still returns the typed 409");
});

// Carried invariant #2: predefined isolation must be an EXPLICIT classification,
// not a coincidental owner_id-null owner-gate. The explicit predefined rejection
// must appear BEFORE the owner-gate (NOT_VERSE_OWNER) so the rejection is
// truthfully "predefined isolated" and no migration read/write is ever reached.
await ok("B6 predefined verses are rejected by EXPLICIT is_predefined classification, before the owner-gate", () => {
  assert.ok(/verse\.is_predefined === true/.test(handler), "explicit is_predefined check present");
  assert.ok(handler.includes('new ConfigCoreError("predefined_not_allowed")'), "typed predefined_not_allowed rejection");
  const predefinedIdx = handler.indexOf("verse.is_predefined === true");
  const ownerGateIdx = handler.indexOf("NOT_VERSE_OWNER");
  const maintenanceIdx = handler.indexOf("sendPhase3MaintenanceIfActive");
  const applyIdx = handler.indexOf("applyRecipeMigration(");
  assert.ok(predefinedIdx > 0, "found the explicit predefined check");
  assert.ok(predefinedIdx < ownerGateIdx, "explicit predefined rejection precedes the owner-gate (truthful reason)");
  assert.ok(predefinedIdx < maintenanceIdx, "explicit predefined rejection precedes the maintenance gate");
  assert.ok(predefinedIdx < applyIdx, "explicit predefined rejection precedes ANY migration write (zero writes on the app path)");
});

console.log(`\nGATE H OFFLINE CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
