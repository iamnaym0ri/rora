// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate L (§17) authority fallback EPHEMERAL-PG proof
// =====================================================================
//
// Proves the D-032 authority-transition wrappers against a REAL ephemeral
// PostgreSQL (full prod chain: base -> helper -> resolver_cutover -> gate_l
// authority fallback). This is the SQL behavior the offline contract cannot show:
//
//   - apply_verse_authority_fallback flips config_authority canonical->legacy,
//     writes the derived builder_config + projection, appends an audit event, and
//     preserves ALL revision history — in ONE transaction;
//   - the VL018 builder_config freeze is LIFTED after the flip (a raw
//     builder_config write is REJECTED while canonical, ALLOWED once legacy) —
//     proving exactly-one-writable-lane / no dual-writability;
//   - apply_verse_return_to_canonical flips legacy->canonical, re-stamps the
//     projection, appends an audit event, and RE-FREEZES builder_config (VL018
//     rejects a raw write again);
//   - refusals: predefined (VL021), wrong-direction authority (VL002), stale
//     revision (VL001);
//   - both wrappers are service_role-only (D-022/D-033);
//   - config_revision history count is IDENTICAL across the whole cycle.
// Production is NEVER touched.
//
// Run: node backend-logic/tests/variantLayerGateLAuthorityFallbackPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

const FALLBACK_PATH = new URL("../scripts/sql/2026-07-15_variant_layer_phase3_gate_l_authority_fallback.sql", import.meta.url);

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
    name: "Journal", slug: "journal", privacy: "public",
    designProfile: { accent: "sepia" }, behaviorOverrides: {}, ...overrides,
  };
}
const recipeInstance = () => ({ archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" });
const projection = (verseId, marker) => ({ id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: {}, __marker: marker });

const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;
const FB_SQL = `SELECT * FROM apply_verse_authority_fallback($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8::jsonb)`;
const RET_SQL = `SELECT * FROM apply_verse_return_to_canonical($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb)`;

async function seedCanonical(H, V, ownerUserId = 4242) {
  await H.seedVerse({ verseId: V, ownerUserId });
  const bc = builderConfig();
  await H.admin.query(`UPDATE verses SET slug=$2, visibility='public', builder_config=$3 WHERE verse_id=$1`, [V, `journal-${V}`, JSON.stringify(bc)]);
  const cfg1 = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: recipeInstance() }).config;
  const h1 = configHash(cfg1), e1 = computeEffectiveHash(cfg1);
  const fp1 = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: cfg1, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(INIT_SQL, [V, "system", null, JSON.stringify(cfg1), h1, e1, JSON.stringify({ layer: "migration" }), `idem-init-${V}`, fp1, JSON.stringify([]), JSON.stringify(bc), JSON.stringify(projection(V, "rev1")), 1]);
  return { cfg1, bc };
}

const H = await startConfigCorePg({ applyPhase3: true });
try {
  await H.admin.query(fs.readFileSync(FALLBACK_PATH, "utf8"));

  await ok("A1 migration applies + repeat-idempotent; both wrappers exist", async () => {
    await H.admin.query(fs.readFileSync(FALLBACK_PATH, "utf8")); // re-run
    const names = (await H.admin.query(
      `SELECT proname FROM pg_proc WHERE proname IN ('apply_verse_authority_fallback','apply_verse_return_to_canonical') ORDER BY proname`
    )).rows.map((r) => r.proname);
    assert.deepEqual(names, ["apply_verse_authority_fallback", "apply_verse_return_to_canonical"]);
  });

  await ok("A2 grants: service_role EXECUTE yes; anon/authenticated/PUBLIC no", async () => {
    for (const fn of ["apply_verse_authority_fallback", "apply_verse_return_to_canonical"]) {
      const r = (await H.admin.query(`SELECT
        has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') authd
        FROM pg_proc p WHERE p.proname=$1`, [fn])).rows[0];
      assert.equal(r.svc, true, `${fn} service_role`);
      assert.equal(r.anon, false, `${fn} anon`);
      assert.equal(r.authd, false, `${fn} authenticated`);
    }
  });

  const V = 7101;
  const { cfg1 } = await seedCanonical(H, V);
  const legacyBuilder = canonicalToCompilerInput(cfg1);
  const revsBefore = () => H.admin.query("SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [V]).then((r) => r.rows[0].n);

  await expectErr("B1 baseline: raw builder_config write on a CANONICAL verse is FROZEN (VL018)",
    H.admin.query("UPDATE verses SET builder_config = jsonb_set(builder_config,'{name}','\"HACK\"') WHERE verse_id=$1", [V]),
    "VL018");

  let historyBefore;
  await ok("B2 apply_verse_authority_fallback: canonical->legacy, writes builder_config+projection, appends audit, preserves history", async () => {
    historyBefore = await revsBefore();
    const row = (await H.admin.query(FB_SQL, [V, 1, 99, JSON.stringify(legacyBuilder), JSON.stringify(projection(V, "legacy")), 2, "idem-fb", JSON.stringify({ reason: "phase3_authority_fallback" })])).rows[0];
    assert.equal(row.from_authority, "canonical");
    assert.equal(row.to_authority, "legacy");
    const cfg = (await H.admin.query("SELECT config_authority FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(cfg.config_authority, "legacy", "authority flipped to legacy");
    const v = (await H.admin.query("SELECT builder_config, compiled_payload FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.compiled_payload.__marker, "legacy", "projection stamped");
    const ev = (await H.admin.query("SELECT count(*)::int n FROM verse_events WHERE verse_id=$1 AND event_type='config.authority_fallback'", [V])).rows[0];
    assert.equal(ev.n, 1, "audit event appended");
    const after = await revsBefore();
    assert.equal(after, historyBefore, "revision history preserved (no revision added/removed)");
  });

  await ok("B3 after fallback: raw builder_config write is now ALLOWED (freeze lifted -> single writable lane, no dual-writability)", async () => {
    await H.admin.query("UPDATE verses SET builder_config = jsonb_set(builder_config,'{name}','\"legacy-edit\"') WHERE verse_id=$1", [V]);
    const v = (await H.admin.query("SELECT builder_config->>'name' n FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.n, "legacy-edit", "builder_config writable once legacy");
  });

  await expectErr("B4 fallback again on an already-legacy row -> VL002 (authority violation)",
    H.admin.query(FB_SQL, [V, 1, 99, JSON.stringify(legacyBuilder), JSON.stringify(projection(V, "x")), 3, "idem-fb2", JSON.stringify({})]),
    "VL002");

  await ok("B5 apply_verse_return_to_canonical: legacy->canonical, re-stamps projection, appends audit, RE-FREEZES builder_config", async () => {
    const row = (await H.admin.query(RET_SQL, [V, 1, 99, JSON.stringify(projection(V, "canon-again")), 4, "idem-ret", JSON.stringify({ reason: "phase3_authority_return" })])).rows[0];
    assert.equal(row.from_authority, "legacy");
    assert.equal(row.to_authority, "canonical");
    const cfg = (await H.admin.query("SELECT config_authority, compiled_config_revision, config_revision FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
    assert.equal(cfg.config_authority, "canonical", "authority back to canonical");
    assert.equal(Number(cfg.compiled_config_revision), Number(cfg.config_revision), "projection re-stamped to current revision");
    const v = (await H.admin.query("SELECT compiled_payload->>'__marker' m FROM verses WHERE verse_id=$1", [V])).rows[0];
    assert.equal(v.m, "canon-again");
    const ev = (await H.admin.query("SELECT count(*)::int n FROM verse_events WHERE verse_id=$1 AND event_type='config.authority_return'", [V])).rows[0];
    assert.equal(ev.n, 1, "return audit event appended");
  });

  await expectErr("B6 after return: raw builder_config write is FROZEN again (VL018 re-armed)",
    H.admin.query("UPDATE verses SET builder_config = jsonb_set(builder_config,'{name}','\"HACK2\"') WHERE verse_id=$1", [V]),
    "VL018");

  await expectErr("B7 return on a CANONICAL row -> VL002",
    H.admin.query(RET_SQL, [V, 1, 99, JSON.stringify(projection(V, "y")), 5, "idem-ret2", JSON.stringify({})]),
    "VL002");

  await ok("B8 history count is IDENTICAL across the whole fallback+return cycle", async () => {
    const now = await revsBefore();
    assert.equal(now, historyBefore, "no config revision created or destroyed by the authority transitions");
  });

  // ── Refusal gates ──────────────────────────────────────────────────
  const V2 = 7102;
  await seedCanonical(H, V2);

  await expectErr("C1 stale expected revision -> VL001",
    H.admin.query(FB_SQL, [V2, 999, 99, JSON.stringify(canonicalToCompilerInput(cfg1)), JSON.stringify(projection(V2, "z")), 2, "idem-stale", JSON.stringify({})]),
    "VL001");

  // Predefined guard (VL021): a config-bearing verse marked predefined is refused
  // BEFORE any authority write (defensive guard for an impossible-but-protected state).
  await H.admin.query("UPDATE verses SET is_predefined=true WHERE verse_id=$1", [V2]);
  await expectErr("C2 apply on a predefined verse -> VL021",
    H.admin.query(FB_SQL, [V2, 1, 99, JSON.stringify(canonicalToCompilerInput(cfg1)), JSON.stringify(projection(V2, "z")), 2, "idem-pd", JSON.stringify({})]),
    "VL021");
  await H.admin.query("UPDATE verses SET is_predefined=false WHERE verse_id=$1", [V2]);

  await expectErr("C3 fallback on a nonexistent verse config -> VL010",
    H.admin.query(FB_SQL, [999999, 1, 99, "{}", JSON.stringify(projection(999999, "z")), 2, "idem-nf", JSON.stringify({})]),
    "VL010");

} finally {
  await H.stop();
}

console.log(`\nGATE L AUTHORITY FALLBACK PG PROOF: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
