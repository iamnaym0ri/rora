// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate H atomic W-3 recipe migration
// EPHEMERAL-PG proof
// =====================================================================
//
// Proves apply_verse_config_recipe_migration against a REAL ephemeral PostgreSQL
// (full prod chain: base -> helper -> resolver_cutover -> Gate H delta), with a
// verse_recipe_instances stub that mirrors production exactly (uuid PK, status
// CHECK, the partial-unique `verse_recipe_instances_one_active` slot, FK to
// verses). This is the atomicity + failure-injection behavior the offline
// contract cannot show (brief §13: "failure-injection tests for every
// transaction boundary"):
//
//   HAPPY   the wrapper commits the config migration revision + stamped
//           projection + event AND archives the old instance + activates the new
//           one, all in ONE transaction; exactly one active instance results.
//   REPLAY  a second call with the same idempotency key is replayed=true and
//           does NOT archive/insert again (instance count + active row unchanged).
//   ROLLBACK-INSERT  when the recipe-instance INSERT fails (blank recipe_key ->
//           CHECK violation) the ENTIRE migration rolls back: config_revision is
//           NOT advanced, the projection is unchanged, the previous instance is
//           STILL ACTIVE (the archive rolled back too), and no new revision or
//           instance row survives. This is the core D-029 proof.
//   ROLLBACK-CONFIG  a stale CAS (VL001) fails BEFORE the recipe-instance steps;
//           config + instances are both untouched.
//   ISOLATION  a non-canonical verse (no config row) is refused (VL010) with no
//           partial write; a canonical verse with NO prior active instance
//           migrates cleanly (archived_instance_id NULL).
//   GRANTS   the new 17-arg wrapper is service_role-only (D-022/D-033).
//
// Production is NEVER touched. Run:
//   node backend-logic/tests/variantLayerGateHRecipeMigrationPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

const GATE_H_PATH = new URL("../scripts/sql/2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql", import.meta.url);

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

// ── Builders ──────────────────────────────────────────────────────────
function bc(recipe, archetype, overrides = {}) {
  return {
    archetype, recipe, variant: null, mode: null,
    name: "V", slug: "v-slug", privacy: "invite_only",
    designProfile: { accent: "sepia" }, behaviorOverrides: {}, ...overrides,
  };
}
const ri = (recipe, archetype) => ({ archetype_key: archetype, recipe_key: recipe, variant_key: null, mode_key: null, recipe_version: "1" });
const projection = (verseId, marker) => ({ id: verseId, previewMode: false, manifest: { recipe: {} }, routes: {}, __marker: marker });
// A server-derived recipe-instance payload (the JSONB the wrapper archives+inserts).
const instancePayload = (recipe, archetype, extra = {}) => ({
  archetype_key: archetype, recipe_key: recipe, variant_key: null, mode_key: null, starter_key: null,
  recipe_version: "1", catalog_version: "cat-1", compiled_recipe_hash: "hash-" + recipe,
  created_by: 4242, source_builder_config: bc(recipe, archetype), compiled_recipe_snapshot: {},
  design_profile: { accent: "sepia" }, runtime_flags: {}, ...extra,
});

const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;
// 17-arg recipe migration.
const MIG_SQL = `SELECT * FROM apply_verse_config_recipe_migration($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10::jsonb,$11,$12,$13,$14::jsonb,$15::jsonb,$16,$17::jsonb)`;

// Compose the fresh migration args (mirrors what configCoreService derives).
function migArgs({ verseId, expectedRevision, recipe, archetype, idem, marker, instance, payloadVersion }) {
  const cfg = translateLegacyToCanonical({ builderConfig: bc(recipe, archetype), recipeInstance: ri(recipe, archetype) }).config;
  const h = configHash(cfg), e = computeEffectiveHash(cfg);
  const patch = { migrateToRecipe: recipe };
  const events = [{ eventType: "config.applied", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }];
  const fp = computeIdempotencyFingerprint({
    verseId, actorType: "owner", actorId: 4242, mutationClass: "migration",
    patch, afterConfigHash: h, afterEffectiveHash: e, touchedPaths: [""],
    sideEffectClass: "compensable", rollbackOf: null, events,
  });
  return [
    verseId, expectedRevision, "owner", 4242, JSON.stringify(patch), JSON.stringify(cfg), h, e, [""],
    JSON.stringify({ mutationClass: "migration" }), "compensable", idem, fp, JSON.stringify(events),
    JSON.stringify(projection(verseId, marker)), payloadVersion, JSON.stringify(instance),
  ];
}

async function activeInstance(H, verseId) {
  return (await H.admin.query(
    "SELECT id, recipe_key, status FROM verse_recipe_instances WHERE verse_id=$1 AND status='active'", [verseId]
  )).rows[0] || null;
}
async function counts(H, verseId) {
  const rev = (await H.admin.query("SELECT config_revision FROM verse_configs WHERE verse_id=$1", [verseId])).rows[0];
  const inst = (await H.admin.query("SELECT count(*)::int n FROM verse_recipe_instances WHERE verse_id=$1", [verseId])).rows[0];
  const act = (await H.admin.query("SELECT count(*)::int n FROM verse_recipe_instances WHERE verse_id=$1 AND status='active'", [verseId])).rows[0];
  const proj = (await H.admin.query("SELECT compiled_payload FROM verses WHERE verse_id=$1", [verseId])).rows[0];
  return { revision: Number(rev.config_revision), instances: inst.n, active: act.n, marker: proj.compiled_payload && proj.compiled_payload.__marker };
}

const H = await startConfigCorePg({ applyPhase3: true });
try {
  // verse_recipe_instances stub that mirrors production (introspected read-only).
  await H.admin.query(`
    CREATE TABLE verse_recipe_instances (
      id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      verse_id                  bigint NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      archetype_key             text NOT NULL,
      recipe_key                text NOT NULL,
      variant_key               text,
      mode_key                  text,
      starter_key               text,
      recipe_version            text NOT NULL DEFAULT '1',
      catalog_version           text,
      compiled_recipe_hash      text,
      status                    text NOT NULL DEFAULT 'active',
      created_by                bigint,
      created_at                timestamptz NOT NULL DEFAULT now(),
      updated_at                timestamptz NOT NULL DEFAULT now(),
      source_builder_config     jsonb NOT NULL DEFAULT '{}'::jsonb,
      compiled_recipe_snapshot  jsonb NOT NULL DEFAULT '{}'::jsonb,
      design_profile            jsonb NOT NULL DEFAULT '{}'::jsonb,
      runtime_flags             jsonb NOT NULL DEFAULT '{}'::jsonb,
      drift_state               jsonb NOT NULL DEFAULT '{}'::jsonb,
      CONSTRAINT verse_recipe_instances_recipe_key_nonempty CHECK (char_length(recipe_key) > 0),
      CONSTRAINT verse_recipe_instances_status_chk CHECK (status = ANY (ARRAY['active','archived','migrating','failed']))
    )`);
  await H.admin.query(`CREATE UNIQUE INDEX verse_recipe_instances_one_active ON verse_recipe_instances (verse_id) WHERE status='active'`);

  // Apply the Gate H delta on top of the full Phase 3 chain.
  await H.admin.query(fs.readFileSync(GATE_H_PATH, "utf8"));

  await ok("A1 Gate H migration applies + repeat-idempotent; wrapper is the new 17-arg signature", async () => {
    await H.admin.query(fs.readFileSync(GATE_H_PATH, "utf8"));
    const sigs = (await H.admin.query(
      `SELECT pg_get_function_identity_arguments(oid) a FROM pg_proc WHERE proname='apply_verse_config_recipe_migration'`
    )).rows.map((r) => r.a);
    assert.equal(sigs.length, 1, "exactly one wrapper signature");
    assert.ok(sigs[0].includes("p_recipe_instance"), "carries the recipe-instance param");
    // Returns the 4-column contract (revision, replayed, recipe_instance_id, archived_instance_id).
    const ret = (await H.admin.query(
      `SELECT pg_get_function_result(oid) r FROM pg_proc WHERE proname='apply_verse_config_recipe_migration'`
    )).rows[0].r;
    assert.ok(ret.includes("recipe_instance_id") && ret.includes("archived_instance_id"), "returns the instance ids");
  });

  await ok("A2 grants: service_role EXECUTE yes; anon/authenticated/PUBLIC no (D-033)", async () => {
    const r = (await H.admin.query(`SELECT
      has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authd
      FROM pg_proc p WHERE p.proname='apply_verse_config_recipe_migration'`)).rows[0];
    assert.equal(r.svc, true); assert.equal(r.anon, false); assert.equal(r.authd, false);
  });

  // ── Seed verse V: canonical rev1 + an active 'reader' recipe instance ──
  const V = 8201;
  await H.seedVerse({ verseId: V, ownerUserId: 4242 });
  await H.admin.query(`UPDATE verses SET slug='v-slug', builder_config=$2 WHERE verse_id=$1`, [V, JSON.stringify(bc("reader", "editorial_journal"))]);
  const cfg1 = translateLegacyToCanonical({ builderConfig: bc("reader", "editorial_journal"), recipeInstance: ri("reader", "editorial_journal") }).config;
  const h1 = configHash(cfg1), e1 = computeEffectiveHash(cfg1);
  const fp1 = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: cfg1, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(INIT_SQL, [V, "system", null, JSON.stringify(cfg1), h1, e1, JSON.stringify({ layer: "migration" }), "idem-init", fp1, JSON.stringify([]), JSON.stringify(bc("reader", "editorial_journal")), JSON.stringify(projection(V, "rev1")), 1]);
  await H.admin.query(
    `INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, status, source_builder_config, compiled_recipe_snapshot, design_profile, runtime_flags)
     VALUES ($1,'editorial_journal','reader','active','{}','{}','{}','{}')`, [V]
  );

  let oldReaderId = (await activeInstance(H, V)).id;

  // ── HAPPY: reader -> discovery_loop migrates atomically ──────────────
  await ok("B1 happy path: config rev2 + projection + event + archive old + activate new, ONE txn", async () => {
    const args = migArgs({ verseId: V, expectedRevision: 1, recipe: "discovery_loop", archetype: "media_social", idem: "idem-mig-1", marker: "rev2", instance: instancePayload("discovery_loop", "media_social"), payloadVersion: 2 });
    const row = (await H.admin.query(MIG_SQL, args)).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, false);
    assert.equal(row.archived_instance_id, oldReaderId, "returns the archived (old) instance id");
    assert.ok(row.recipe_instance_id && row.recipe_instance_id !== oldReaderId, "returns the new instance id");

    const c = await counts(H, V);
    assert.equal(c.revision, 2);                 // config advanced
    assert.equal(c.marker, "rev2");              // projection stamped in the same txn
    assert.equal(c.instances, 2);                // old + new
    assert.equal(c.active, 1);                   // exactly one active
    const act = await activeInstance(H, V);
    assert.equal(act.recipe_key, "discovery_loop");
    const oldRow = (await H.admin.query("SELECT status FROM verse_recipe_instances WHERE id=$1", [oldReaderId])).rows[0];
    assert.equal(oldRow.status, "archived");     // old instance archived
    const ev = (await H.admin.query("SELECT count(*)::int n FROM verse_events WHERE verse_id=$1 AND config_revision=2", [V])).rows[0];
    assert.equal(ev.n, 1);                        // event appended at the migration revision
  });

  // ── REPLAY: same idem key does not double-migrate ────────────────────
  await ok("C1 idempotent replay: replayed=true, NO second archive/insert", async () => {
    const args = migArgs({ verseId: V, expectedRevision: 1, recipe: "discovery_loop", archetype: "media_social", idem: "idem-mig-1", marker: "rev2", instance: instancePayload("discovery_loop", "media_social"), payloadVersion: 2 });
    const row = (await H.admin.query(MIG_SQL, args)).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, true);
    assert.equal(row.recipe_instance_id, null);  // no new row on replay
    assert.equal(row.archived_instance_id, null);
    const c = await counts(H, V);
    assert.equal(c.revision, 2);
    assert.equal(c.instances, 2);                // unchanged
    assert.equal(c.active, 1);
    assert.equal((await activeInstance(H, V)).recipe_key, "discovery_loop");
  });

  // ── ROLLBACK-INSERT: instance insert fails -> the WHOLE migration rolls back ─
  await ok("D1 instance INSERT failure rolls back config commit AND archive (full rollback)", async () => {
    const before = await counts(H, V);
    const activeBefore = await activeInstance(H, V);
    // Fresh idem key + blank recipe_key -> CHECK verse_recipe_instances_recipe_key_nonempty fails.
    const args = migArgs({ verseId: V, expectedRevision: 2, recipe: "discovery_loop", archetype: "media_social", idem: "idem-mig-FAIL", marker: "rev3-should-not-persist", instance: instancePayload("", "media_social"), payloadVersion: 3 });
    let raised = null;
    try { await H.admin.query(MIG_SQL, args); } catch (e) { raised = e; }
    assert.ok(raised, "the insert failure surfaced as an error");
    assert.equal(raised.code, "23514", "recipe_key CHECK violation");

    const after = await counts(H, V);
    assert.equal(after.revision, before.revision, "config_revision NOT advanced");
    assert.equal(after.marker, before.marker, "projection unchanged (still rev2)");
    assert.equal(after.instances, before.instances, "no new instance row");
    assert.equal(after.active, 1, "still exactly one active");
    const activeAfter = await activeInstance(H, V);
    assert.equal(activeAfter.id, activeBefore.id, "the PREVIOUS instance is STILL active (archive rolled back)");
    assert.equal(activeAfter.recipe_key, "discovery_loop");
    const rev3 = (await H.admin.query("SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1 AND revision=3", [V])).rows[0];
    assert.equal(rev3.n, 0, "no orphan revision row");
  });

  // ── ROLLBACK-CONFIG: stale CAS fails BEFORE recipe-instance steps ────
  await ok("E1 stale CAS (VL001) fails before instance steps; config + instances untouched", async () => {
    const before = await counts(H, V);
    const activeBefore = await activeInstance(H, V);
    const args = migArgs({ verseId: V, expectedRevision: 1, recipe: "showcase_wall", archetype: "gallery_showcase", idem: "idem-mig-STALE", marker: "nope", instance: instancePayload("showcase_wall", "gallery_showcase"), payloadVersion: 3 });
    await expectErr("E1 raises VL001", H.admin.query(MIG_SQL, args), "VL001");
    const after = await counts(H, V);
    assert.equal(after.revision, before.revision);
    assert.equal(after.instances, before.instances);
    assert.equal(after.active, 1);
    assert.equal((await activeInstance(H, V)).id, activeBefore.id);
  });

  // ── ISOLATION: non-canonical verse refused; no partial write ─────────
  await ok("F1 non-canonical verse (no config row) is refused (VL010), no instance written", async () => {
    const NC = 8202;
    await H.seedVerse({ verseId: NC, ownerUserId: 4243 });
    const args = migArgs({ verseId: NC, expectedRevision: 1, recipe: "discovery_loop", archetype: "media_social", idem: "idem-nc", marker: "x", instance: instancePayload("discovery_loop", "media_social"), payloadVersion: 2 });
    await expectErr("F1 raises VL010", H.admin.query(MIG_SQL, args), "VL010");
    const inst = (await H.admin.query("SELECT count(*)::int n FROM verse_recipe_instances WHERE verse_id=$1", [NC])).rows[0];
    assert.equal(inst.n, 0, "no partial instance write on a refused verse");
  });

  // ── ISOLATION (predefined): a predefined verse commits ZERO writes at the DB
  //    path too. Carried invariant #2: the W-3 handler rejects predefined by an
  //    EXPLICIT is_predefined classification before any DB call, but the DB path
  //    is ALSO isolated — a predefined verse has no canonical config row, so the
  //    atomic wrapper (delegating to the canonical-authority core) refuses it
  //    (VL010) with no revision, no instance, and no projection write.
  await ok("F2 predefined verse (is_predefined, null owner, no config row) is refused (VL010); ZERO writes at the DB path", async () => {
    const PD = 8204;
    await H.seedVerse({ verseId: PD, ownerUserId: null, isPredefined: true });
    // Confirm the row is truly predefined + owner-less (mirrors prod predefined).
    const pdRow = (await H.admin.query("SELECT is_predefined, owner_user_id, compiled_payload FROM verses WHERE verse_id=$1", [PD])).rows[0];
    assert.equal(pdRow.is_predefined, true);
    assert.equal(pdRow.owner_user_id, null);
    const args = migArgs({ verseId: PD, expectedRevision: 1, recipe: "discovery_loop", archetype: "media_social", idem: "idem-predef", marker: "should-not-persist", instance: instancePayload("discovery_loop", "media_social"), payloadVersion: 2 });
    await expectErr("F2 raises VL010", H.admin.query(MIG_SQL, args), "VL010");
    // Zero writes: no config row, no revision, no instance, no projection stamp.
    const cfgRow = (await H.admin.query("SELECT count(*)::int n FROM verse_configs WHERE verse_id=$1", [PD])).rows[0];
    const revRow = (await H.admin.query("SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [PD])).rows[0];
    const instRow = (await H.admin.query("SELECT count(*)::int n FROM verse_recipe_instances WHERE verse_id=$1", [PD])).rows[0];
    const evRow = (await H.admin.query("SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [PD])).rows[0];
    const projRow = (await H.admin.query("SELECT compiled_payload FROM verses WHERE verse_id=$1", [PD])).rows[0];
    assert.equal(cfgRow.n, 0, "no canonical config row created");
    assert.equal(revRow.n, 0, "no revision row");
    assert.equal(instRow.n, 0, "no recipe instance row");
    assert.equal(evRow.n, 0, "no event row");
    assert.equal(projRow.compiled_payload, null, "no projection stamped");
  });

  // ── EDGE: canonical verse with NO prior active instance migrates clean ─
  await ok("G1 migration with no prior active instance: archived_instance_id NULL, new activated", async () => {
    const V2 = 8203;
    await H.seedVerse({ verseId: V2, ownerUserId: 4242 });
    await H.admin.query(`UPDATE verses SET slug='v2-slug', builder_config=$2 WHERE verse_id=$1`, [V2, JSON.stringify(bc("reader", "editorial_journal"))]);
    const c0 = translateLegacyToCanonical({ builderConfig: bc("reader", "editorial_journal"), recipeInstance: ri("reader", "editorial_journal") }).config;
    const hh = configHash(c0), ee = computeEffectiveHash(c0);
    const fp = computeIdempotencyFingerprint({ verseId: V2, actorType: "system", actorId: null, mutationClass: "migration", patch: c0, afterConfigHash: hh, afterEffectiveHash: ee, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
    await H.admin.query(INIT_SQL, [V2, "system", null, JSON.stringify(c0), hh, ee, JSON.stringify({ layer: "migration" }), "idem-init2", fp, JSON.stringify([]), JSON.stringify(bc("reader", "editorial_journal")), JSON.stringify(projection(V2, "rev1")), 1]);
    // NO recipe instance row inserted for V2.
    const args = migArgs({ verseId: V2, expectedRevision: 1, recipe: "discovery_loop", archetype: "media_social", idem: "idem-v2", marker: "rev2", instance: instancePayload("discovery_loop", "media_social"), payloadVersion: 2 });
    const row = (await H.admin.query(MIG_SQL, args)).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.archived_instance_id, null, "nothing to archive");
    assert.ok(row.recipe_instance_id, "new instance activated");
    const act = await activeInstance(H, V2);
    assert.equal(act.recipe_key, "discovery_loop");
  });

  console.log(`\nGATE H RECIPE-MIGRATION PG PROOF: ${pass} passed, ${fail} failed`);
  if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
} finally {
  await H.stop();
}
if (fail > 0) process.exit(1);
