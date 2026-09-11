// =====================================================================
// Variant Layer — Phase 3 — ephemeral PostgreSQL proof (FULL combined chain)
// =====================================================================
// Proves the Phase 3 RPC evolution against a REAL PostgreSQL running the FULL
// combined prod chain (base -> helper -> resolver_cutover -> d024 -> w1_twin ->
// recipe-instances schema source -> gate_h -> gate_l): effective_hash atomicity
// + distinctness, co-transactional projection stamp, builder_config write-guard,
// stale-legacy-source guard, event cursor RPC, D-024 current-rule rollback, the
// full-chain repeat-idempotency (no obsolete overload resurrected), and the grant
// matrix (incl. Supabase default-privilege parity). Node's Resolver v1 feeds the
// real effective_hash into the real RPCs (end-to-end, not a stub). Mutation is
// the final 20-arg signature; rollback the final 15-arg D-024 one.
//
// Run: node backend-logic/tests/variantLayerPhase3PgProof.mjs
// (needs a localhost socket for embedded-postgres.)

import assert from "node:assert/strict";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

let passed = 0;
let failed = 0;
async function ok(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}\n      ${err && err.message}`);
  }
}
async function expectSqlState(fn, state) {
  try {
    await fn();
  } catch (err) {
    assert.equal(err.code, state, `expected SQLSTATE ${state}, got ${err.code}: ${err.message}`);
    return;
  }
  throw new Error(`expected SQLSTATE ${state} but no error thrown`);
}

function builderConfig(overrides = {}) {
  return {
    archetype: "media_social",
    recipe: "discovery_loop",
    variant: "signal_room",
    mode: "standard",
    styleProfile: "electric",
    name: "Loop",
    designProfile: { accent: "blue" },
    behaviorOverrides: { softPresence: { policy: { enabled: true } } },
    ...overrides,
  };
}
function recipeInstance() {
  return {
    archetype_key: "media_social",
    recipe_key: "discovery_loop",
    variant_key: "signal_room",
    mode_key: "standard",
    recipe_version: "1",
  };
}

// Build the exact init arguments Node would send (config + hashes + fingerprint).
function initArgs(verseId, bc, { compiled = { manifest: { recipe: { key: "discovery_loop" } } }, payloadVersion = 3 } = {}) {
  const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: recipeInstance() });
  const cfgHash = configHash(config);
  const effHash = computeEffectiveHash(config);
  const fp = computeIdempotencyFingerprint({
    verseId, actorType: "system", actorId: null, mutationClass: "migration",
    patch: config, afterConfigHash: cfgHash, afterEffectiveHash: effHash,
    touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [],
  });
  return { config, cfgHash, effHash, fp, compiled, payloadVersion };
}

async function callInit(client, verseId, a, { expectedBuilderConfig = null, idem = "idem-init-1" } = {}) {
  const res = await client.query(
    `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`,
    [
      verseId, "system", null, JSON.stringify(a.config), a.cfgHash, a.effHash,
      JSON.stringify({ layer: "migration" }), idem, a.fp, JSON.stringify([]),
      expectedBuilderConfig ? JSON.stringify(expectedBuilderConfig) : null,
      JSON.stringify(a.compiled), a.payloadVersion,
    ]
  );
  return res.rows[0];
}

const H = await startConfigCorePg({ applyPhase3: true });
const svc = await H.newClient();

try {
  console.log("Phase 3 PG proof (base + helper + delta)");

  // ── effective_hash atomicity + distinctness ──────────────────────────
  await ok("delta applies clean (schema present)", async () => {
    const cols = await H.admin.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name='verse_configs' AND column_name IN ('effective_hash','compiled_config_revision','compiled_payload_version')`
    );
    assert.equal(cols.rows.length, 3);
    const rev = await H.admin.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name='verse_config_revisions' AND column_name='after_effective_hash'`
    );
    assert.equal(rev.rows.length, 1);
  });

  await ok("pending migrations are repeat-idempotent (re-apply leaves exactly one signature per wrapper — no obsolete overload resurrected)", async () => {
    await H.reapplyPendingMigrations();
    const sigCount = async (name) => (await H.admin.query(
      `SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace nsp ON nsp.oid=p.pronamespace WHERE nsp.nspname='public' AND p.proname=$1`, [name]
    )).rows[0].n;
    for (const name of [
      "apply_verse_config_mutation", "apply_verse_config_rollback", "apply_verse_config_init",
      "apply_verse_config_recipe_migration", "apply_verse_authority_fallback",
      "apply_verse_return_to_canonical", "variant_config_apply_core",
    ]) {
      assert.equal(await sigCount(name), 1, `${name} has exactly one signature after chain re-apply`);
    }
  });

  const v1 = 900301;
  await H.seedVerse({ verseId: v1, ownerUserId: 5000 });
  await H.admin.query(`UPDATE verses SET builder_config = $1 WHERE verse_id=$2`, [JSON.stringify(builderConfig()), v1]);
  const a1 = initArgs(v1, builderConfig());

  await ok("init stores config_hash + effective_hash atomically (distinct)", async () => {
    const row = await H.asRole(svc, "service_role", () => callInit(svc, v1, a1));
    assert.equal(Number(row.revision), 1);
    assert.equal(row.replayed, false);
    const cfg = (await H.admin.query(`SELECT * FROM verse_configs WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(cfg.config_authority, "canonical");
    assert.equal(cfg.config_hash, a1.cfgHash);
    assert.equal(cfg.effective_hash, a1.effHash);
    assert.notEqual(cfg.effective_hash, cfg.config_hash);
    assert.match(cfg.effective_hash, /^[0-9a-f]{64}$/);
  });

  await ok("init stamps compiled projection co-transactionally", async () => {
    const cfg = (await H.admin.query(`SELECT compiled_config_revision, compiled_payload_version FROM verse_configs WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(Number(cfg.compiled_config_revision), 1);
    assert.equal(Number(cfg.compiled_payload_version), 3);
    const verse = (await H.admin.query(`SELECT compiled_payload, payload_version FROM verses WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(verse.compiled_payload.manifest.recipe.key, "discovery_loop");
    assert.equal(Number(verse.payload_version), 3);
  });

  await ok("revision 1 records after_effective_hash", async () => {
    const rev = (await H.admin.query(`SELECT after_effective_hash FROM verse_config_revisions WHERE verse_id=$1 AND revision=1`, [v1])).rows[0];
    assert.equal(rev.after_effective_hash, a1.effHash);
  });

  await ok("init rejects missing effective_hash (VL016)", async () => {
    const v = 900302;
    await H.seedVerse({ verseId: v, ownerUserId: 5000 });
    await expectSqlState(
      () => H.asRole(svc, "service_role", () =>
        svc.query(
          `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11,$12::jsonb,$13)`,
          [v, "system", null, JSON.stringify(a1.config), configHash(a1.config), null,
           JSON.stringify({}), "idem-x", a1.fp, JSON.stringify([]), null, JSON.stringify({}), 1]
        )
      ),
      "VL016"
    );
  });

  // ── mutation updates both hashes ─────────────────────────────────────
  await ok("mutation updates config + effective hash (revision 2)", async () => {
    const after = { ...a1.config, recipeModeKey: "premium" };
    const afterCfgHash = configHash(after);
    const afterEff = computeEffectiveHash(after);
    assert.notEqual(afterEff, a1.effHash); // effective changed
    const fp = computeIdempotencyFingerprint({
      verseId: v1, actorType: "owner", actorId: 5000, mutationClass: "instant",
      patch: { recipeModeKey: "premium" }, afterConfigHash: afterCfgHash, afterEffectiveHash: afterEff,
      touchedPaths: ["/recipeModeKey"], sideEffectClass: "none", rollbackOf: null, events: [],
    });
    const row = (await H.asRole(svc, "service_role", () =>
      svc.query(
        `SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)`,
        [v1, 1, "owner", 5000, "instant", JSON.stringify({ recipeModeKey: "premium" }),
         JSON.stringify(after), afterCfgHash, afterEff, ["/recipeModeKey"], JSON.stringify({}),
         "none", "idem-mut-1", fp, null, JSON.stringify([]), null, null, null, null]
      )
    )).rows[0];
    assert.equal(Number(row.revision), 2);
    const cfg = (await H.admin.query(`SELECT config_hash, effective_hash FROM verse_configs WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(cfg.effective_hash, afterEff);
  });

  // ── D-024 rollback commits a FRESH current-rule effective hash ───────
  // (Supersedes the pre-D-024 historical-effective-hash rollback, whose 10-arg
  // wrapper no longer exists in the combined chain. Under D-024 the service loads
  // the target's configured INTENT — fidelity by config hash — but re-resolves it
  // under CURRENT rules and passes a FRESH effective hash + FRESH projection; the
  // historical effective hash survives ONLY as audit metadata in impact.)
  await ok("D-024 rollback restores target intent but stamps a FRESH current-rule effective hash (rev 3)", async () => {
    const freshEff = "f".repeat(64);            // current-rule resolution differs from a1.effHash
    assert.notEqual(freshEff, a1.effHash);
    const freshProj = { id: v1, previewMode: false, manifest: { recipe: { key: "discovery_loop" } }, routes: {}, __marker: "rb-fresh" };
    const impact = { historicalEffectiveHash: a1.effHash, reason: "d024_current_rule_rollback" };
    const fp = computeIdempotencyFingerprint({
      verseId: v1, actorType: "owner", actorId: 5000, mutationClass: "migration",
      patch: { rollbackTo: 1 }, afterConfigHash: a1.cfgHash, afterEffectiveHash: freshEff,
      touchedPaths: [""], sideEffectClass: "none", rollbackOf: 1, events: [],
    });
    const row = (await H.asRole(svc, "service_role", () =>
      svc.query(
        `SELECT * FROM apply_verse_config_rollback($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11::jsonb,$12,$13::jsonb,$14::jsonb,$15)`,
        [v1, 2, "owner", 5000, 1, JSON.stringify(a1.config), a1.cfgHash, freshEff, "none", "idem-roll-1", JSON.stringify(impact), fp, JSON.stringify([]), JSON.stringify(freshProj), 4]
      )
    )).rows[0];
    assert.equal(Number(row.revision), 3);
    const cfg = (await H.admin.query(`SELECT config_hash, effective_hash FROM verse_configs WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(cfg.config_hash, a1.cfgHash);       // restored configured intent
    assert.equal(cfg.effective_hash, freshEff);      // FRESH current-rule effective (NOT a1.effHash)
    const rev = (await H.admin.query(`SELECT rollback_of, after_effective_hash, impact FROM verse_config_revisions WHERE verse_id=$1 AND revision=3`, [v1])).rows[0];
    assert.equal(Number(rev.rollback_of), 1);
    assert.equal(rev.after_effective_hash, freshEff);
    assert.equal(rev.impact.historicalEffectiveHash, a1.effHash);   // historical survives ONLY as audit
    const v = (await H.admin.query(`SELECT compiled_payload FROM verses WHERE verse_id=$1`, [v1])).rows[0];
    assert.equal(v.compiled_payload.__marker, "rb-fresh");          // fresh projection stamped
  });

  // ── builder_config write-guard trigger ───────────────────────────────
  await ok("canonical builder_config UPDATE rejected (VL018)", async () => {
    await expectSqlState(
      () => H.admin.query(`UPDATE verses SET builder_config = $1 WHERE verse_id=$2`, [JSON.stringify({ hacked: true }), v1]),
      "VL018"
    );
  });

  await ok("canonical compiled_payload / other-field UPDATE still allowed", async () => {
    await H.admin.query(`UPDATE verses SET compiled_payload = $1, status='active' WHERE verse_id=$2`, [JSON.stringify({ ok: 1 }), v1]);
  });

  await ok("legacy (no config row) builder_config UPDATE allowed", async () => {
    const vL = 900303;
    await H.seedVerse({ verseId: vL, ownerUserId: 5000 });
    await H.admin.query(`UPDATE verses SET builder_config = $1 WHERE verse_id=$2`, [JSON.stringify({ any: true }), vL]);
  });

  // ── stale-legacy-source guard ────────────────────────────────────────
  await ok("init rejects stale legacy source (VL017)", async () => {
    const v = 900304;
    await H.seedVerse({ verseId: v, ownerUserId: 5000 });
    await H.admin.query(`UPDATE verses SET builder_config = $1 WHERE verse_id=$2`, [JSON.stringify(builderConfig({ name: "current" })), v]);
    const a = initArgs(v, builderConfig({ name: "current" }));
    // Provide an expected builder_config that DOESN'T match current -> stale.
    await expectSqlState(
      () => H.asRole(svc, "service_role", () => callInit(svc, v, a, { expectedBuilderConfig: builderConfig({ name: "OLD" }), idem: "idem-stale" })),
      "VL017"
    );
    // Matching expected succeeds.
    const row = await H.asRole(svc, "service_role", () => callInit(svc, v, a, { expectedBuilderConfig: builderConfig({ name: "current" }), idem: "idem-ok" }));
    assert.equal(Number(row.revision), 1);
  });

  // ── event cursor RPC ─────────────────────────────────────────────────
  await ok("cursor first-advance inserts; CAS + monotonic enforced", async () => {
    const adv = (exp, nw) => H.asRole(svc, "service_role", () =>
      svc.query(`SELECT * FROM advance_event_consumer_cursor($1,$2,$3)`, ["invalidation", exp, nw])
    );
    let r = (await adv(0, 5)).rows[0];
    assert.equal(Number(r.last_event_id), 5);
    r = (await adv(5, 9)).rows[0];
    assert.equal(Number(r.last_event_id), 9);
    await expectSqlState(() => adv(5, 12), "VL019"); // stale CAS
    await expectSqlState(() => adv(9, 4), "VL019");  // regression
  });

  // ── grant matrix ─────────────────────────────────────────────────────
  await ok("service_role cannot execute internal core (42501)", async () => {
    await expectSqlState(
      () => H.asRole(svc, "service_role", () =>
        svc.query(`SELECT * FROM variant_config_apply_core(1,1,'owner',1,'instant','{}'::jsonb,'{}'::jsonb,'x','y',ARRAY['']::text[],'{}'::jsonb,'none',NULL,NULL,NULL,'[]'::jsonb,NULL,NULL)`)
      ),
      "42501"
    );
  });

  await ok("service_role cannot execute guard trigger fn directly (42501)", async () => {
    await expectSqlState(
      () => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_guard_builder_config()`)),
      "42501"
    );
  });

  await ok("service_role has SELECT-only on cursor table (no direct DML)", async () => {
    // SELECT allowed
    await H.asRole(svc, "service_role", () => svc.query(`SELECT * FROM event_consumer_cursors`));
    // direct INSERT denied
    await expectSqlState(
      () => H.asRole(svc, "service_role", () => svc.query(`INSERT INTO event_consumer_cursors(consumer_name,last_event_id) VALUES ('x',1)`)),
      "42501"
    );
  });

  await ok("anon/authenticated cannot execute any Phase 3 wrapper (42501)", async () => {
    const anonC = await H.newClient();
    try {
      await expectSqlState(
        () => H.asRole(anonC, "anon", () => anonC.query(`SELECT * FROM advance_event_consumer_cursor('x',0,1)`)),
        "42501"
      );
      await expectSqlState(
        () => H.asRole(anonC, "authenticated", () => anonC.query(`SELECT * FROM apply_verse_config_init(1,'system',NULL,'{}'::jsonb,'x','y','{}'::jsonb,NULL,NULL,'[]'::jsonb,NULL,NULL,1)`)),
        "42501"
      );
    } finally {
      await anonC.end();
    }
  });

  await ok("canonical-requires-effective CHECK exists + enforces", async () => {
    // Directly inserting a canonical row with NULL effective_hash must be blocked
    // by the CHECK (defense in depth; the RPC also enforces it).
    await expectSqlState(
      () => H.admin.query(
        `INSERT INTO verse_configs(verse_id, schema_version, config, config_revision, config_hash, effective_hash, config_authority)
         VALUES (900399, 1, '{}'::jsonb, 1, repeat('a',64), NULL, 'canonical')`
      ),
      "23514" // check_violation
    );
  });

  console.log(`\nPhase 3 PG proof: ${passed} passed, ${failed} failed`);
} finally {
  await svc.end();
  await H.stop();
}
if (failed > 0) process.exit(1);
