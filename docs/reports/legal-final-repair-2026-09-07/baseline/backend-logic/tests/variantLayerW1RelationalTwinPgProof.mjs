// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate E W-1 relational-twin EPHEMERAL-PG proof
// =====================================================================
//
// Proves the evolved apply_verse_config_mutation wrapper against a REAL ephemeral
// PostgreSQL (full prod chain: base -> helper -> resolver_cutover -> relational
// twin delta). This is the SQL behavior the offline contract cannot show:
//   - the wrapper MIRRORS server-derived slug/visibility onto `verses`
//     ATOMICALLY with the canonical config/effective/projection/revision commit;
//   - the relational mirror is SKIPPED on idempotent replay;
//   - a slug collision (verses.slug UNIQUE) raises VL020 and rolls the ENTIRE
//     mutation back (no partial commit — config_revision + slug both unchanged);
//   - the builder_config freeze (VL018) does NOT block a slug/visibility update;
//   - the new 20-arg signature is service_role-only (D-022/D-033).
// Production is NEVER touched.
//
// Run: node backend-logic/tests/variantLayerW1RelationalTwinPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

const TWIN_PATH = new URL("../scripts/sql/2026-07-14_variant_layer_phase3_w1_relational_twin.sql", import.meta.url);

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
    archetype: "editorial_journal", recipe: "reader", variant: null, mode: null,
    name: "Journal", slug: "journal-v1", privacy: "invite_only",
    designProfile: { accent: "sepia" }, behaviorOverrides: {}, ...overrides,
  };
}
const recipeInstance = () => ({ archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" });
const projection = (verseId, marker) => ({ id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: {}, __marker: marker });

const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;
// 20-arg mutation (adds p_relational_slug=$19, p_relational_visibility=$20).
const MUT_SQL = `SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)`;

const H = await startConfigCorePg({ applyPhase3: true });
try {
  // verses.slug is UNIQUE in production; model that so the VL020 collision path
  // is real. (The base harness stub has no unique constraint.)
  await H.admin.query(`ALTER TABLE verses ADD CONSTRAINT verses_slug_uniq UNIQUE (slug)`);
  // Apply the relational-twin delta on top of the full Phase 3 chain.
  await H.admin.query(fs.readFileSync(TWIN_PATH, "utf8"));

  await ok("A1 twin migration applies + repeat-idempotent; mutation is 20-arg", async () => {
    await H.admin.query(fs.readFileSync(TWIN_PATH, "utf8"));
    const sigs = (await H.admin.query(
      `SELECT pg_get_function_identity_arguments(oid) a FROM pg_proc WHERE proname='apply_verse_config_mutation'`
    )).rows.map((r) => r.a);
    assert.equal(sigs.length, 1, "exactly one mutation signature (old 18-arg dropped)");
    assert.ok(sigs[0].includes("p_relational_slug") && sigs[0].includes("p_relational_visibility"), "relational params present");
  });

  await ok("A2 grants: service_role EXECUTE yes; anon/authenticated/PUBLIC no", async () => {
    const r = (await H.admin.query(`SELECT
      has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authd
      FROM pg_proc p WHERE p.proname='apply_verse_config_mutation'`)).rows[0];
    assert.equal(r.svc, true); assert.equal(r.anon, false); assert.equal(r.authd, false);
  });

  const V = 9101;
  await H.seedVerse({ verseId: V, ownerUserId: 4242 });
  await H.admin.query(`UPDATE verses SET slug='journal-v1', visibility='invite_only', builder_config=$2 WHERE verse_id=$1`, [V, JSON.stringify(builderConfig())]);

  // rev1 init (canonical).
  const cfg1 = translateLegacyToCanonical({ builderConfig: builderConfig(), recipeInstance: recipeInstance() }).config;
  const h1 = configHash(cfg1), e1 = computeEffectiveHash(cfg1);
  const fp1 = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: cfg1, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(INIT_SQL, [V, "system", null, JSON.stringify(cfg1), h1, e1, JSON.stringify({ layer: "migration" }), "idem-init", fp1, JSON.stringify([]), JSON.stringify(builderConfig()), JSON.stringify(projection(V, "rev1")), 1]);

  // ── B. A W-1 mutation carrying relational slug + visibility ──────────
  const cfg2 = translateLegacyToCanonical({ builderConfig: builderConfig({ slug: "journal-v2", privacy: "public", designProfile: { accent: "gold" } }), recipeInstance: recipeInstance() }).config;
  const h2 = configHash(cfg2), e2 = computeEffectiveHash(cfg2);
  const fp2 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { slug: "journal-v2", privacy: "public" }, afterConfigHash: h2, afterEffectiveHash: e2, touchedPaths: ["/slug", "/privacy"], sideEffectClass: "none", rollbackOf: null, events: [] });
  const mutArgs = (relSlug, relVis, idem) => [V, 1, "owner", 4242, "instant", JSON.stringify({ slug: "journal-v2", privacy: "public" }), JSON.stringify(cfg2), h2, e2, ["/slug", "/privacy"], JSON.stringify({}), "none", idem, fp2, null, JSON.stringify([]), JSON.stringify(projection(V, "rev2")), 2, relSlug, relVis];

  await ok("B1 mutation commits rev2 AND mirrors slug/visibility onto verses atomically", async () => {
    const row = (await H.admin.query(MUT_SQL, mutArgs("journal-v2", "public", "idem-mut"))).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, false);
    const c = (await H.admin.query("SELECT config_revision, config_hash FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(Number(c.config_revision), 2);
    assert.equal(c.config_hash, h2);
    const v = (await H.admin.query("SELECT slug, visibility, compiled_payload FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.slug, "journal-v2");          // relational twin mirrored
    assert.equal(v.visibility, "public");        // relational twin mirrored
    assert.equal(v.compiled_payload.__marker, "rev2"); // projection stamped same txn
  });

  await ok("B2 builder_config freeze (VL018) does NOT block the slug/visibility mirror", async () => {
    // (implicit: B1 succeeded on a canonical verse whose builder_config is frozen)
    const frozen = (await H.admin.query("SELECT builder_config FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(frozen.builder_config.slug, "journal-v1"); // frozen legacy source unchanged
  });

  // ── C. Replay skips the relational mirror ───────────────────────────
  await ok("C1 out-of-band slug change, then replay same idem key -> relational mirror SKIPPED", async () => {
    await H.admin.query("UPDATE verses SET slug='manual-edit' WHERE verse_id=$1", [V]);
    const row = (await H.admin.query(MUT_SQL, mutArgs("journal-v2", "public", "idem-mut"))).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, true);
    const v = (await H.admin.query("SELECT slug FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.slug, "manual-edit"); // replay did NOT re-apply the relational slug
  });

  // ── D. Slug collision rolls the WHOLE mutation back (VL020) ──────────
  const OTHER = 9102;
  await H.seedVerse({ verseId: OTHER, ownerUserId: 4243 });
  await H.admin.query("UPDATE verses SET slug='taken-slug' WHERE verse_id=$1", [OTHER]);
  // restore V to a known state for the collision test (rev2, slug manual-edit).
  const cfg3 = translateLegacyToCanonical({ builderConfig: builderConfig({ slug: "taken-slug", privacy: "public" }), recipeInstance: recipeInstance() }).config;
  const h3 = configHash(cfg3), e3 = computeEffectiveHash(cfg3);
  const fp3 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { slug: "taken-slug" }, afterConfigHash: h3, afterEffectiveHash: e3, touchedPaths: ["/slug"], sideEffectClass: "none", rollbackOf: null, events: [] });
  const collideArgs = [V, 2, "owner", 4242, "instant", JSON.stringify({ slug: "taken-slug" }), JSON.stringify(cfg3), h3, e3, ["/slug"], JSON.stringify({}), "none", "idem-collide", fp3, null, JSON.stringify([]), JSON.stringify(projection(V, "rev3")), 3, "taken-slug", "public"];

  await expectErr("D1 slug collision raises VL020", H.admin.query(MUT_SQL, collideArgs), "VL020");

  await ok("D2 collision rolled the WHOLE mutation back: config_revision + slug unchanged", async () => {
    const c = (await H.admin.query("SELECT config_revision, config_hash FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(Number(c.config_revision), 2);   // still rev2 — config NOT advanced
    assert.equal(c.config_hash, h2);
    const v = (await H.admin.query("SELECT slug FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.slug, "manual-edit");          // slug NOT changed
    const rev3 = (await H.admin.query("SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1 AND revision=3", [V])).rows[0];
    assert.equal(rev3.n, 0);                        // no partial revision row
  });

  // ── E. A mutation with NO relational twins leaves the columns alone ──
  await ok("E1 mutation with null relational params does not touch slug/visibility", async () => {
    const cfg4 = translateLegacyToCanonical({ builderConfig: builderConfig({ slug: "journal-v2", privacy: "public", designProfile: { accent: "ink" } }), recipeInstance: recipeInstance() }).config;
    const h4 = configHash(cfg4), e4 = computeEffectiveHash(cfg4);
    const fp4 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { designProfile: {} }, afterConfigHash: h4, afterEffectiveHash: e4, touchedPaths: ["/designProfile"], sideEffectClass: "none", rollbackOf: null, events: [] });
    const row = (await H.admin.query(MUT_SQL, [V, 2, "owner", 4242, "instant", JSON.stringify({ designProfile: {} }), JSON.stringify(cfg4), h4, e4, ["/designProfile"], JSON.stringify({}), "none", "idem-nodesign", fp4, null, JSON.stringify([]), JSON.stringify(projection(V, "rev3b")), 3, null, null])).rows[0];
    assert.equal(Number(row.revision), 3);
    const v = (await H.admin.query("SELECT slug, visibility FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.slug, "manual-edit");  // untouched by a design-only mutation
    assert.equal(v.visibility, "public");
  });

  console.log(`\nW-1 RELATIONAL-TWIN PG PROOF: ${pass} passed, ${fail} failed`);
  if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
} finally {
  await H.stop();
}
if (fail > 0) process.exit(1);
