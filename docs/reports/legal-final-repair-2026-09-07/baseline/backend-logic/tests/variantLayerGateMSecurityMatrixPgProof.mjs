// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate M SECURITY + MIGRATION matrix
// EPHEMERAL-POSTGRES proof (over the FULL combined chain)
// =====================================================================
//
// The single Gate M (§18) security & signature artifact. Proves the WHOLE
// prod-after-Gate-O function set against a REAL ephemeral PostgreSQL running the
// full combined migration chain (base -> helper -> resolver_cutover -> d024 ->
// w1_twin -> verse_recipe_instances schema source -> gate_h -> gate_l). It:
//
//   1. inventories every Config Core function by EXACT identity signature;
//   2. proves obsolete overloads are ABSENT (the old 18-arg mutation after the
//      20-arg replacement; every superseded rollback signature; the 9-arg init;
//      the 15-arg private core);
//   3. proves the D-033 privilege matrix — service_role executes ONLY the seven
//      approved wrappers; the private core + helpers + trigger fns are inaccessible
//      to service_role; PUBLIC/anon/authenticated get no execute anywhere;
//   4. proves search_path is pinned on every function;
//   5. proves Supabase default grants CANNOT reopen the private core (the
//      migration's explicit REVOKE overrides the modelled default-privilege grant);
//   6. proves service_role isolation at runtime (direct core/helper/trigger calls
//      are 42501) AND wrapper continuity (a wrapper reaches the sealed core);
//   7. proves RLS, append-only history, no direct service-role table DML, the
//      canonical builder freeze, protected-lane isolation, and no secret/private
//      leak in events/errors;
//   8. proves migration hygiene: every pending migration is BEGIN/COMMIT-wrapped
//      with lock_timeout + statement_timeout, and records every file's checksum;
//   9. proves clean-install + repeat-idempotency of the pending chain.
//
// Production is NEVER touched. Run:
//   node backend-logic/tests/variantLayerGateMSecurityMatrixPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";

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

// The final, prod-after-Gate-O approved SERVICE-ROLE wrappers (D-033, 7 total).
const WRAPPERS = [
  { name: "apply_verse_config_mutation", nargs: 20, must: ["p_relational_slug", "p_relational_visibility", "p_compiled_payload"] },
  { name: "apply_verse_config_rollback", nargs: 15, must: ["p_after_config", "p_compiled_payload", "p_effective_hash"] },
  { name: "apply_verse_config_init", nargs: 13, must: ["p_config_hash", "p_compiled_payload"] },
  { name: "apply_verse_config_recipe_migration", nargs: 17, must: ["p_recipe_instance"] },
  { name: "advance_event_consumer_cursor", nargs: 3, must: ["p_consumer_name"] },
  { name: "apply_verse_authority_fallback", nargs: 8, must: ["p_builder_config", "p_compiled_payload"] },
  { name: "apply_verse_return_to_canonical", nargs: 7, must: ["p_compiled_payload"] },
];
// Private internals — service_role (and every API role) must NOT execute these.
const PRIVATE = [
  { name: "variant_config_apply_core", nargs: 18 },
  { name: "variant_config_escape_string", nargs: 1 },
  { name: "variant_config_canonical_json", nargs: 1 },
  { name: "variant_config_hash", nargs: 1 },
  { name: "variant_config_rate_backstop_per_minute", nargs: 0 },
  { name: "variant_config_reject_mutation", nargs: 0 },
  { name: "variant_config_guard_builder_config", nargs: 0 },
];
// Obsolete signatures that MUST be absent after the combined chain.
const OBSOLETE = [
  ["apply_verse_config_mutation(15-arg base)", "public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb)"],
  ["apply_verse_config_mutation(18-arg pre-twin)", "public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer)"],
  ["apply_verse_config_rollback(10-arg pre-D024)", "public.apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb)"],
  ["apply_verse_config_init(9-arg base)", "public.apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb)"],
  ["variant_config_apply_core(15-arg base)", "public.variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb)"],
];

async function fnRows(db, name) {
  return (await db.query(
    `SELECT p.oid, pg_get_function_identity_arguments(p.oid) args, p.prosecdef secdef,
            (SELECT string_agg(pc.setting,',') FROM unnest(p.proconfig) pc(setting)) proconfig,
            has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
            has_function_privilege('anon', p.oid, 'EXECUTE') anon,
            has_function_privilege('authenticated', p.oid, 'EXECUTE') authd,
            COALESCE((SELECT bool_or(a.privilege_type='EXECUTE')
                       FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                      WHERE a.grantee=0), false) pub
       FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname=$1
      ORDER BY args`, [name])).rows;
}
const nargsOf = (args) => (args && args.trim() ? args.split(",").length : 0);

// ── arg builders (mirror configCoreService derivations) ─────────────────
const bc = (o = {}) => ({ archetype: "editorial_journal", recipe: "reader", variant: null, mode: null, name: "J", slug: "j", privacy: "invite_only", designProfile: { accent: "sepia" }, behaviorOverrides: {}, ...o });
const ri = () => ({ archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" });
const projection = (v, m) => ({ id: v, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: {}, __marker: m });
const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;
const MUT20_SQL = `SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)`;

async function seedCanonical(H, client, V, over = {}) {
  await H.seedVerse({ verseId: V, ownerUserId: 4242 });
  await H.admin.query(`UPDATE verses SET slug=$2, visibility='invite_only', builder_config=$3 WHERE verse_id=$1`, [V, `slug-${V}`, JSON.stringify(bc(over))]);
  const cfg = translateLegacyToCanonical({ builderConfig: bc(over), recipeInstance: ri() }).config;
  const h = configHash(cfg), e = computeEffectiveHash(cfg);
  const fp = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: cfg, afterConfigHash: h, afterEffectiveHash: e, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await client.query(INIT_SQL, [V, "system", null, JSON.stringify(cfg), h, e, JSON.stringify({ layer: "migration" }), `init-${V}`, fp, JSON.stringify([]), JSON.stringify(bc(over)), JSON.stringify(projection(V, "rev1")), 1]);
  return { cfg, h, e };
}

const H = await startConfigCorePg({ applyPhase3: true });
const svc = await H.newClient();
try {
  const db = H.admin;
  console.log("Gate M security + migration matrix (full combined chain)\n");

  // ── §1. Function/signature inventory ────────────────────────────────
  await ok("§1 all 7 D-033 wrappers exist with exactly one identity signature + expected arity", async () => {
    for (const w of WRAPPERS) {
      const rows = await fnRows(db, w.name);
      assert.equal(rows.length, 1, `${w.name}: exactly one signature (found ${rows.length})`);
      assert.equal(nargsOf(rows[0].args), w.nargs, `${w.name}: ${w.nargs} args (got ${nargsOf(rows[0].args)})`);
      for (const m of w.must) assert.ok((rows[0].args || "").includes(m), `${w.name}: carries ${m}`);
      assert.equal(rows[0].secdef, true, `${w.name}: SECURITY DEFINER`);
    }
  });
  await ok("§1 private core + helpers + trigger fns exist (single signature each)", async () => {
    for (const p of PRIVATE) {
      const rows = await fnRows(db, p.name);
      assert.equal(rows.length, 1, `${p.name}: exactly one signature`);
      assert.equal(nargsOf(rows[0].args), p.nargs, `${p.name}: ${p.nargs} args`);
    }
  });

  // ── §2. Obsolete overloads ABSENT ───────────────────────────────────
  await ok("§2 every superseded/obsolete signature is ABSENT (no overload survives the chain)", async () => {
    for (const [label, sig] of OBSOLETE) {
      const exists = (await db.query(`SELECT to_regprocedure($1) IS NOT NULL e`, [sig])).rows[0].e;
      assert.equal(exists, false, `obsolete ${label} must not exist`);
    }
    // and the single mutation/rollback are the FINAL signatures.
    assert.ok((await db.query(`SELECT to_regprocedure('public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text)') IS NOT NULL e`)).rows[0].e, "20-arg mutation present");
    assert.ok((await db.query(`SELECT to_regprocedure('public.apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,jsonb,text,text,text,text,jsonb,text,jsonb,jsonb,integer)') IS NOT NULL e`)).rows[0].e, "15-arg rollback present");
  });

  // ── §3. Privilege matrix (D-033) ────────────────────────────────────
  await ok("§3 service_role executes ONLY the 7 wrappers; PUBLIC/anon/authenticated execute NONE", async () => {
    for (const w of WRAPPERS) {
      const r = (await fnRows(db, w.name))[0];
      assert.equal(r.svc, true, `${w.name}: service_role EXECUTE`);
      assert.equal(r.anon, false, `${w.name}: anon no execute`);
      assert.equal(r.authd, false, `${w.name}: authenticated no execute`);
      assert.equal(r.pub, false, `${w.name}: PUBLIC no execute`);
    }
  });
  await ok("§3 private core + helpers + trigger fns: NO execute for service_role/anon/authenticated/PUBLIC", async () => {
    for (const p of PRIVATE) {
      const r = (await fnRows(db, p.name))[0];
      assert.equal(r.svc, false, `${p.name}: service_role NO execute`);
      assert.equal(r.anon, false, `${p.name}: anon NO execute`);
      assert.equal(r.authd, false, `${p.name}: authenticated NO execute`);
      assert.equal(r.pub, false, `${p.name}: PUBLIC NO execute`);
    }
  });

  // ── §4. search_path pinned ──────────────────────────────────────────
  await ok("§4 search_path is pinned on every wrapper + private function", async () => {
    for (const f of [...WRAPPERS, ...PRIVATE]) {
      const r = (await fnRows(db, f.name))[0];
      assert.ok(r.proconfig && /search_path=/.test(r.proconfig), `${f.name}: search_path pinned (got ${r.proconfig})`);
    }
  });

  // ── §5. Supabase default grants cannot reopen private functions ─────
  await ok("§5 modelled Supabase default-privilege grant is ACTIVE (positive control) yet the private core stays sealed", async () => {
    // positive control: a brand-new function is auto-granted EXECUTE to service_role
    // by the harness's ALTER DEFAULT PRIVILEGES (mirrors Supabase).
    await db.query(`CREATE FUNCTION public._gm_default_grant_probe() RETURNS int LANGUAGE sql AS 'SELECT 1'`);
    const probe = (await db.query(`SELECT has_function_privilege('service_role','public._gm_default_grant_probe()','EXECUTE') e`)).rows[0].e;
    assert.equal(probe, true, "default privileges DO auto-grant new functions to service_role (control)");
    await db.query(`DROP FUNCTION public._gm_default_grant_probe()`);
    // yet the private core — created under the SAME default privileges — is NOT
    // service_role-executable, because the migration REVOKEd it. Default grants
    // cannot reopen it.
    const core = (await fnRows(db, "variant_config_apply_core"))[0];
    assert.equal(core.svc, false, "private core sealed despite active default-privilege auto-grant");
  });

  // ── §6. service_role isolation at runtime + wrapper continuity ──────
  await ok("§6 service_role CANNOT directly call the private core", () =>
    expectErrInline(() => H.asRole(svc, "service_role", () =>
      svc.query(`SELECT * FROM variant_config_apply_core(1,1,'owner',1,'instant','{}'::jsonb,'{}'::jsonb,'x','y',ARRAY['']::text[],'{}'::jsonb,'none',NULL,NULL,NULL,'[]'::jsonb,NULL,NULL)`)), "42501"));
  await ok("§6 service_role CANNOT directly call the hash/canonical/escape/rate helpers or the trigger fns", async () => {
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_hash('{}'::jsonb)`)), "42501");
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_canonical_json('{}'::jsonb)`)), "42501");
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_escape_string('x')`)), "42501");
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_rate_backstop_per_minute()`)), "42501");
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_guard_builder_config()`)), "42501");
    await expectErrInline(() => H.asRole(svc, "service_role", () => svc.query(`SELECT variant_config_reject_mutation()`)), "42501");
  });
  await ok("§6 wrapper continuity: service_role runs init + a 20-arg twin mutation that reaches the sealed core and mirrors the relational column", async () => {
    const V = 950001;
    const s = await seedCanonical(H, svc, V);
    const cfg2 = translateLegacyToCanonical({ builderConfig: bc({ slug: "j2", privacy: "public", designProfile: { accent: "gold" } }), recipeInstance: ri() }).config;
    const h2 = configHash(cfg2), e2 = computeEffectiveHash(cfg2);
    const fp2 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { slug: "j2", privacy: "public" }, afterConfigHash: h2, afterEffectiveHash: e2, touchedPaths: ["/slug", "/privacy"], sideEffectClass: "none", rollbackOf: null, events: [] });
    const row = (await H.asRole(svc, "service_role", () => svc.query(MUT20_SQL,
      [V, 1, "owner", 4242, "instant", JSON.stringify({ slug: "j2", privacy: "public" }), JSON.stringify(cfg2), h2, e2, ["/slug", "/privacy"], JSON.stringify({}), "none", "gm-mut", fp2, null, JSON.stringify([]), JSON.stringify(projection(V, "rev2")), 2, "j2", "public"]))).rows[0];
    assert.equal(Number(row.revision), 2, "wrapper committed rev2 through the sealed core");
    const v = (await db.query(`SELECT slug, visibility FROM verses WHERE verse_id=$1`, [V])).rows[0];
    assert.equal(v.slug, "j2"); assert.equal(v.visibility, "public");
    void s;
  });

  // ── §7. RLS + append-only + no direct DML + freeze + protected lanes ─
  await ok("§7 RLS enabled on all four Config Core tables", async () => {
    const n = (await db.query(`SELECT count(*)::int n FROM pg_class WHERE relrowsecurity=true AND relname = ANY($1)`,
      [["verse_configs", "verse_config_revisions", "verse_events", "event_consumer_cursors"]])).rows[0].n;
    assert.equal(n, 4);
  });
  await ok("§7 revision/event history is append-only (UPDATE + DELETE rejected VL099)", async () => {
    const V = 950002; await seedCanonical(H, db, V);
    // A mutation carrying an event so verse_events has a protected row (the init
    // above emits none) — the row-level append-only trigger only fires on matched
    // rows, so both tables must contain a row for the guard to bite.
    const cfg2 = translateLegacyToCanonical({ builderConfig: bc({ designProfile: { accent: "z" } }), recipeInstance: ri() }).config;
    const h2 = configHash(cfg2), e2 = computeEffectiveHash(cfg2);
    const ev = [{ eventType: "config.applied", subjectType: "verse", subjectId: String(V), privacyClass: "internal", payload: {} }];
    const fp2 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { designProfile: {} }, afterConfigHash: h2, afterEffectiveHash: e2, touchedPaths: ["/designProfile"], sideEffectClass: "none", rollbackOf: null, events: ev });
    await db.query(MUT20_SQL, [V, 1, "owner", 4242, "instant", JSON.stringify({ designProfile: {} }), JSON.stringify(cfg2), h2, e2, ["/designProfile"], JSON.stringify({}), "none", "ao-mut", fp2, null, JSON.stringify(ev), JSON.stringify(projection(V, "rev2")), 2, null, null]);
    assert.ok((await db.query(`SELECT count(*)::int n FROM verse_events WHERE verse_id=$1`, [V])).rows[0].n > 0, "event row exists to protect");
    await expectErrInline(() => db.query(`UPDATE verse_config_revisions SET mutation_class='instant' WHERE verse_id=$1`, [V]), "VL099");
    await expectErrInline(() => db.query(`DELETE FROM verse_config_revisions WHERE verse_id=$1`, [V]), "VL099");
    await expectErrInline(() => db.query(`UPDATE verse_events SET event_type='x' WHERE verse_id=$1`, [V]), "VL099");
    await expectErrInline(() => db.query(`DELETE FROM verse_events WHERE verse_id=$1`, [V]), "VL099");
  });
  await ok("§7 service_role has NO direct DML on the Config Core tables (RPCs are the only writers)", async () => {
    await H.asRole(svc, "service_role", async () => {
      await svc.query(`SELECT * FROM verse_configs LIMIT 1`); // SELECT allowed (backend reads)
      await expectErrInline(() => svc.query(`INSERT INTO verse_configs(verse_id,schema_version,config,config_revision,config_hash,effective_hash,config_authority) VALUES (1,1,'{}',1,repeat('a',64),repeat('b',64),'canonical')`), "42501");
      await expectErrInline(() => svc.query(`UPDATE verse_configs SET config_revision=99`), "42501");
      await expectErrInline(() => svc.query(`INSERT INTO verse_config_revisions(verse_id,revision,actor_type,mutation_class,after_config,after_config_hash,side_effect_class) VALUES (1,1,'owner','instant','{}','x','none')`), "42501");
      await expectErrInline(() => svc.query(`INSERT INTO verse_events(verse_id,event_type,privacy_class) VALUES (1,'x','internal')`), "42501");
      await expectErrInline(() => svc.query(`INSERT INTO event_consumer_cursors(consumer_name,last_event_id) VALUES ('x',1)`), "42501");
    });
  });
  await ok("§7 canonical builder freeze (VL018) + slug/compiled_payload still writable", async () => {
    const V = 950003; await seedCanonical(H, db, V);
    await expectErrInline(() => db.query(`UPDATE verses SET builder_config = jsonb_set(builder_config,'{name}','"HACK"') WHERE verse_id=$1`, [V]), "VL018");
    await db.query(`UPDATE verses SET compiled_payload='{"ok":1}'::jsonb, slug='ok-slug', status='active' WHERE verse_id=$1`, [V]); // allowed
  });
  await ok("§7 protected-lane isolation: predefined init VL012, predefined fallback VL021, pinned (no config) mutation VL010", async () => {
    // predefined init rejected
    const VP = 950004; await H.seedVerse({ verseId: VP, isPredefined: true });
    const pc = translateLegacyToCanonical({ builderConfig: bc(), recipeInstance: ri() }).config;
    const ph = configHash(pc), pe = computeEffectiveHash(pc);
    const pfp = computeIdempotencyFingerprint({ verseId: VP, actorType: "system", actorId: null, mutationClass: "migration", patch: pc, afterConfigHash: ph, afterEffectiveHash: pe, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
    await expectErrInline(() => db.query(INIT_SQL, [VP, "system", null, JSON.stringify(pc), ph, pe, JSON.stringify({}), "p-init", pfp, JSON.stringify([]), JSON.stringify(bc()), JSON.stringify(projection(VP, "x")), 1]), "VL012");
    // canonical verse flipped predefined -> fallback refused VL021 (defensive)
    const VF = 950005; const sf = await seedCanonical(H, db, VF);
    await db.query(`UPDATE verses SET is_predefined=true WHERE verse_id=$1`, [VF]);
    await expectErrInline(() => db.query(`SELECT * FROM apply_verse_authority_fallback($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8::jsonb)`,
      [VF, 1, 99, JSON.stringify(canonicalToCompilerInput(sf.cfg)), JSON.stringify(projection(VF, "l")), 2, "p-fb", JSON.stringify({})]), "VL021");
    await db.query(`UPDATE verses SET is_predefined=false WHERE verse_id=$1`, [VF]);
    // pinned-legacy (owned, no config row) mutation refused VL010
    const VPIN = 950006; await H.seedVerse({ verseId: VPIN, ownerUserId: 4242 });
    const pcfg = translateLegacyToCanonical({ builderConfig: bc(), recipeInstance: ri() }).config;
    const pch = configHash(pcfg), pce = computeEffectiveHash(pcfg);
    const pcfp = computeIdempotencyFingerprint({ verseId: VPIN, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: {}, afterConfigHash: pch, afterEffectiveHash: pce, touchedPaths: ["/x"], sideEffectClass: "none", rollbackOf: null, events: [] });
    await expectErrInline(() => db.query(MUT20_SQL, [VPIN, 1, "owner", 4242, "instant", JSON.stringify({}), JSON.stringify(pcfg), pch, pce, ["/x"], JSON.stringify({}), "none", "pin-mut", pcfp, null, JSON.stringify([]), JSON.stringify(projection(VPIN, "x")), 1, null, null]), "VL010");
  });

  // ── §8. No secret/private leak (aggregate-safe) ─────────────────────
  await ok("§8 event verse_id/revision are transaction-owned (caller payload cannot inject) + fallback audit payload carries no config content", async () => {
    const V = 950007; await seedCanonical(H, db, V);
    // mutation with a malicious event payload trying to inject a different verse/rev
    const cfg2 = translateLegacyToCanonical({ builderConfig: bc({ designProfile: { accent: "x" } }), recipeInstance: ri() }).config;
    const h2 = configHash(cfg2), e2 = computeEffectiveHash(cfg2);
    const ev = [{ eventType: "config.applied", subjectType: "verse", subjectId: String(V), privacyClass: "internal", payload: { verse_id: 999999, config_revision: 777 } }];
    const fp2 = computeIdempotencyFingerprint({ verseId: V, actorType: "owner", actorId: 4242, mutationClass: "instant", patch: { designProfile: {} }, afterConfigHash: h2, afterEffectiveHash: e2, touchedPaths: ["/designProfile"], sideEffectClass: "none", rollbackOf: null, events: ev });
    await db.query(MUT20_SQL, [V, 1, "owner", 4242, "instant", JSON.stringify({ designProfile: {} }), JSON.stringify(cfg2), h2, e2, ["/designProfile"], JSON.stringify({}), "none", "leak-mut", fp2, null, JSON.stringify(ev), JSON.stringify(projection(V, "rev2")), 2, null, null]);
    const injected = (await db.query(`SELECT verse_id, config_revision FROM verse_events WHERE verse_id=$1 ORDER BY id DESC LIMIT 1`, [V])).rows[0];
    assert.equal(Number(injected.verse_id), V, "event verse_id is transaction-owned, not caller payload");
    assert.equal(Number(injected.config_revision), 2);
    // authority fallback audit event carries only the aggregate-safe {reason} payload.
    const s2 = translateLegacyToCanonical({ builderConfig: bc(), recipeInstance: ri() });
    void s2;
    const legacyBuilder = canonicalToCompilerInput(cfg2);
    await db.query(`SELECT * FROM apply_verse_authority_fallback($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8::jsonb)`,
      [V, 2, 99, JSON.stringify(legacyBuilder), JSON.stringify(projection(V, "legacy")), 3, "gm-fb", JSON.stringify({ reason: "phase3_authority_fallback" })]);
    const aud = (await db.query(`SELECT payload FROM verse_events WHERE verse_id=$1 AND event_type='config.authority_fallback' ORDER BY id DESC LIMIT 1`, [V])).rows[0];
    const keys = Object.keys(aud.payload || {});
    assert.ok(keys.every((k) => k === "reason"), `audit payload aggregate-safe (keys=${keys.join(",")})`);
  });

  // ── §9. Migration hygiene: timeouts + txn markers + checksums ────────
  await ok("§9 every PENDING migration is BEGIN/COMMIT-wrapped with lock_timeout + statement_timeout", async () => {
    for (const m of H.pendingMigrations) {
      const src = fs.readFileSync(m.path, "utf8");
      assert.ok(/^BEGIN;/m.test(src), `${m.name}: BEGIN;`);
      assert.ok(/^COMMIT;/m.test(src), `${m.name}: COMMIT;`);
      assert.ok(/SET LOCAL lock_timeout/.test(src), `${m.name}: lock_timeout`);
      assert.ok(/SET LOCAL statement_timeout/.test(src), `${m.name}: statement_timeout`);
    }
  });
  await ok("§9 checksum manifest recorded for every migration in the chain", async () => {
    console.log("      -- MIGRATION CHECKSUM MANIFEST (sha256) --");
    for (const m of H.manifest) {
      const sum = createHash("sha256").update(fs.readFileSync(m.path)).digest("hex");
      console.log(`      ${m.prod.padEnd(12)} ${sum}  ${m.path.split("/scripts/sql/")[1]}`);
      assert.match(sum, /^[0-9a-f]{64}$/);
    }
  });

  // ── §10. Clean-install already booted; repeat-idempotency of pending ─
  await ok("§10 pending chain is repeat-idempotent (re-apply leaves exactly one signature per wrapper)", async () => {
    await H.reapplyPendingMigrations();
    for (const w of WRAPPERS) assert.equal((await fnRows(db, w.name)).length, 1, `${w.name}: single signature after re-apply`);
    for (const p of PRIVATE) assert.equal((await fnRows(db, p.name)).length, 1, `${p.name}: single signature after re-apply`);
  });

  console.log(`\nGATE M SECURITY MATRIX PG PROOF: ${pass} passed, ${fail} failed`);
  if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
} finally {
  await svc.end();
  await H.stop();
}
if (fail > 0) process.exit(1);

// Inline error asserter: returns on the expected SQLSTATE, throws otherwise so
// the enclosing ok() records the pass/fail.
async function expectErrInline(fn, code) {
  let threw = null;
  try { await fn(); } catch (e) { threw = e; }
  if (!threw) throw new Error(`expected SQLSTATE ${code}, got success`);
  if (threw.code !== code) throw new Error(`expected SQLSTATE ${code}, got ${threw.code}: ${threw.message}`);
}
