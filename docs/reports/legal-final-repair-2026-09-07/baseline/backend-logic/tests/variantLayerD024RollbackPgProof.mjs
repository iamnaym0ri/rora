// =====================================================================
// Variant Layer — Phase 3 CP-B — D-024 rollback EPHEMERAL-POSTGRES proof
// =====================================================================
//
// Proves the D-024 rollback wrapper against a REAL ephemeral PostgreSQL running
// the FULL combined prod chain (base -> helper -> resolver_cutover -> d024 ->
// w1_twin -> recipe-instances schema source -> gate_h -> gate_l); mutation is
// therefore the final 20-arg signature and rollback the final 15-arg D-024 one.
// The Node service's load/validate/resolve/compile orchestration is proven in
// the OFFLINE contract (variantLayerConfigCoreOfflineContract.mjs, which can
// inject a divergent historical hash to prove "fresh, not historical"); this
// file proves the SQL wrapper's database behavior that the offline test cannot:
//   - it STAMPS the fresh compiled projection (the old wrapper passed NULL);
//   - it records rollback_of + a new monotonic `migration` revision;
//   - it restores the target's configured INTENT;
//   - it enforces target FIDELITY (VL015) and target existence (VL014);
//   - it inherits the shared committer's CAS (VL001) + append-only history.
// Production is NEVER touched.
//
// Run: node backend-logic/tests/variantLayerD024RollbackPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

const D024_PATH = new URL("../scripts/sql/2026-07-14_variant_layer_phase3_d024_rollback.sql", import.meta.url);

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
async function expectErr(name, promise, code) {
  try { await promise; fail += 1; failures.push(name); console.error(`  ✗ ${name} (expected ${code}, got success)`); }
  catch (e) {
    if (e.code === code) { pass += 1; console.log(`  ✓ ${name} (${code})`); }
    else { fail += 1; failures.push(name); console.error(`  ✗ ${name}: got ${e.code} want ${code}`); }
  }
}

function builderConfig(overrides = {}) {
  return {
    archetype: "media_social", recipe: "discovery_loop", variant: "signal_room",
    mode: "standard", styleProfile: "electric", name: "Loop",
    designProfile: { accent: "blue" }, behaviorOverrides: {}, ...overrides,
  };
}
function recipeInstance() {
  return { archetype_key: "media_social", recipe_key: "discovery_loop", variant_key: "signal_room", mode_key: "standard", recipe_version: "1" };
}
function projection(verseId, marker) {
  return { id: verseId, previewMode: false, manifest: { recipe: { key: "discovery_loop" } }, routes: {}, __marker: marker };
}

const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;
// Combined-chain final signature: mutation is 20-arg (w1-twin adds the two
// trailing relational-twin params); this proof passes NULL for both.
const MUT_SQL = `SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)`;
const RB_SQL = `SELECT * FROM apply_verse_config_rollback($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11::jsonb,$12,$13::jsonb,$14::jsonb,$15)`;

const H = await startConfigCorePg({ applyPhase3: true });
try {
  // Apply the D-024 rollback delta on top of the full Phase 3 chain.
  await H.admin.query(fs.readFileSync(D024_PATH, "utf8"));

  await ok("A1 d024 migration applies + is repeat-idempotent", async () => {
    await H.admin.query(fs.readFileSync(D024_PATH, "utf8"));
    const sig = (await H.admin.query(
      `SELECT pg_get_function_identity_arguments(oid) a FROM pg_proc WHERE proname='apply_verse_config_rollback'`
    )).rows.map((r) => r.a);
    assert.ok(sig.some((a) => a.includes("p_after_config") && a.includes("p_compiled_payload")), "new signature present");
    assert.equal(sig.length, 1, "exactly one rollback signature (old dropped)");
  });

  await ok("A2 rollback grants: service_role yes, anon/authenticated/PUBLIC no", async () => {
    const q = `SELECT
      has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authd
      FROM pg_proc p WHERE p.proname='apply_verse_config_rollback'`;
    const r = (await H.admin.query(q)).rows[0];
    assert.equal(r.svc, true); assert.equal(r.anon, false); assert.equal(r.authd, false);
  });

  const V = 8001;
  await H.seedVerse({ verseId: V, ownerUserId: 4242 });

  // ── Build rev1 (config1) + rev2 (config2 changed) ────────────────────
  const cfg1 = translateLegacyToCanonical({ builderConfig: builderConfig(), recipeInstance: recipeInstance() }).config;
  const h1 = configHash(cfg1), e1 = computeEffectiveHash(cfg1);
  const fp1 = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: cfg1, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(INIT_SQL, [V, "system", null, JSON.stringify(cfg1), h1, e1, JSON.stringify({ layer: "migration" }), "idem-init", fp1, JSON.stringify([]), null, JSON.stringify(projection(V, "rev1")), 3]);

  const cfg2 = translateLegacyToCanonical({ builderConfig: builderConfig({ name: "Loop v2", designProfile: { accent: "red" } }), recipeInstance: recipeInstance() }).config;
  const h2 = configHash(cfg2), e2 = computeEffectiveHash(cfg2);
  const fp2 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { designProfile: {} }, afterConfigHash: h2, afterEffectiveHash: e2, touchedPaths: ["/designProfile"], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(MUT_SQL, [V, 1, "owner", 4242, "instant", JSON.stringify({ designProfile: {} }), JSON.stringify(cfg2), h2, e2, ["/designProfile"], JSON.stringify({}), "none", "idem-mut", fp2, null, JSON.stringify([]), JSON.stringify(projection(V, "rev2")), 4, null, null]);

  await ok("B1 baseline: at revision 2, config == cfg2, projection == rev2", async () => {
    const c = (await H.admin.query("SELECT config_revision, config, config_hash, effective_hash FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(Number(c.config_revision), 2);
    assert.equal(c.config_hash, h2);
    const v = (await H.admin.query("SELECT compiled_payload FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.compiled_payload.__marker, "rev2");
  });

  // ── D-024 rollback to rev1: service passes FRESH config/hash/eff/projection ──
  const freshProj = projection(V, "d024-rollback");
  const rbImpact = { layer: "L0", mutationClass: "migration", rollbackOf: 1, historicalEffectiveHash: e1, reason: "d024_current_rule_rollback" };
  const fpR = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "migration", patch: { rollbackTo: 1 }, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: 1, events: [] });

  await ok("C1 D-024 rollback commits a new monotonic revision 3", async () => {
    const row = (await H.admin.query(RB_SQL, [V, 2, "owner", 4242, 1, JSON.stringify(cfg1), h1, e1, "none", "idem-rb", JSON.stringify(rbImpact), fpR, JSON.stringify([]), JSON.stringify(freshProj), 5])).rows[0];
    assert.equal(Number(row.revision), 3);
    assert.equal(row.replayed, false);
  });

  await ok("C2 rollback RESTORES the target configured intent (config1)", async () => {
    const c = (await H.admin.query("SELECT config_revision, config_hash, effective_hash FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(Number(c.config_revision), 3);
    assert.equal(c.config_hash, h1);        // restored intent hash
    assert.equal(c.effective_hash, e1);     // the FRESH current-rule effective hash the service passed
  });

  await ok("C3 rollback STAMPS the fresh projection (old wrapper stamped NULL)", async () => {
    const v = (await H.admin.query("SELECT compiled_payload, payload_version FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.compiled_payload.__marker, "d024-rollback");
    assert.equal(Number(v.payload_version), 5);
    const c = (await H.admin.query("SELECT compiled_config_revision, compiled_payload_version FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(Number(c.compiled_config_revision), 3);
    assert.equal(Number(c.compiled_payload_version), 5);
  });

  await ok("C4 revision 3 records rollback_of=1, migration class, fresh after_effective_hash, historical audit-only", async () => {
    const r = (await H.admin.query("SELECT rollback_of, mutation_class, after_config_hash, after_effective_hash, impact FROM verse_config_revisions WHERE verse_id=$1 AND revision=3", [V])).rows[0];
    assert.equal(Number(r.rollback_of), 1);
    assert.equal(r.mutation_class, "migration");
    assert.equal(r.after_config_hash, h1);
    assert.equal(r.after_effective_hash, e1);              // fresh, current-rule
    assert.equal(r.impact.historicalEffectiveHash, e1);   // audit-only copy in impact
  });

  await ok("C5 append-only history preserved (revisions 1,2,3 all present)", async () => {
    const revs = (await H.admin.query("SELECT revision FROM verse_config_revisions WHERE verse_id=$1 ORDER BY revision", [V])).rows.map((x) => Number(x.revision));
    assert.deepEqual(revs, [1, 2, 3]);
  });

  await ok("C6 rollback replay is idempotent (same idem key -> same revision)", async () => {
    const row = (await H.admin.query(RB_SQL, [V, 2, "owner", 4242, 1, JSON.stringify(cfg1), h1, e1, "none", "idem-rb", JSON.stringify(rbImpact), fpR, JSON.stringify([]), JSON.stringify(freshProj), 5])).rows[0];
    assert.equal(Number(row.revision), 3);
    assert.equal(row.replayed, true);
  });

  // ── Guards ───────────────────────────────────────────────────────────
  await expectErr("D1 fidelity: wrong after_config_hash for target -> VL015",
    H.admin.query(RB_SQL, [V, 3, "owner", 4242, 1, JSON.stringify(cfg1), "f".repeat(64), e1, "none", "idem-bad1", JSON.stringify(rbImpact), fpR, JSON.stringify([]), JSON.stringify(freshProj), 6]), "VL015");

  await expectErr("D2 nonexistent target revision -> VL014",
    H.admin.query(RB_SQL, [V, 3, "owner", 4242, 99, JSON.stringify(cfg1), h1, e1, "none", "idem-bad2", JSON.stringify(rbImpact), fpR, JSON.stringify([]), JSON.stringify(freshProj), 6]), "VL014");

  await expectErr("D3 stale expected revision (CAS) -> VL001",
    H.admin.query(RB_SQL, [V, 2, "owner", 4242, 1, JSON.stringify(cfg1), h1, e1, "none", "idem-bad3", JSON.stringify(rbImpact), fpR, JSON.stringify([]), JSON.stringify(freshProj), 6]), "VL001");

  console.log(`\nD-024 ROLLBACK PG PROOF: ${pass} passed, ${fail} failed`);
  if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
} finally {
  await H.stop();
}
if (fail > 0) process.exit(1);
