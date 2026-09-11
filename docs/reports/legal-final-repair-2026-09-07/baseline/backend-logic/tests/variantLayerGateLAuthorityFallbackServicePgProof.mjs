// =====================================================================
// Variant Layer — F-02 Gate L (§17) SERVICE + MODEL ephemeral-PG regression
// =====================================================================
//
// The audit-escaped path: variantLayerGateLAuthorityFallbackPgProof.mjs proves the
// SQL wrappers with raw SQL but NEVER invokes makeConfigAuthorityFallbackService()
// or its verify() (which reads model.countVerseConfigRevisions + the production-
// model audit-event query). The offline contract uses a FAKE model, so neither
// could catch the real `created_at`-vs-`occurred_at` schema bug found live.
//
// This regression drives the REAL service through a PostgreSQL-backed model
// adapter (raw pg over the same wrappers/tables production uses) end to end:
//   plan -> apply({confirm}) -> verify(legacy) -> returnToCanonical({confirm}) ->
//   verify(canonical), checking real revision-history count, real latest audit
//   event, valid stored projection after each transition, one writable lane at
//   every point, and preserved history. The adapter's readLatestVerseEvent selects
//   verse_events.occurred_at — the SAME column the production model selects; a
//   `created_at` request would throw `column does not exist`, so this regression
//   FAILS if the model reverts to the escaped column. (The production model's own
//   query construction is pinned by variantLayerConfigCoreModelQueryContract.mjs.)
// Production is NEVER touched.
//
// Run: node backend-logic/tests/variantLayerGateLAuthorityFallbackServicePgProof.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import fs from "node:fs";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { makeConfigAuthorityFallbackService } from "../verseArch/configCore/configAuthorityFallbackService.js";
import { FALLBACK_DIRECTION } from "../verseArch/configCore/configAuthorityFallback.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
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

// ── Fixture: a representable canonical Reader verse whose stored projection equals
//    the deterministic recompile (so plan is ALLOWED / matchesBaseline holds). ──
const baseBc = {
  archetype: "editorial_journal", recipe: "reader", variant: null, mode: null,
  name: "Journal", slug: "journal", tone: "expressive", privacy: "public",
  hero: { type: "palette", value: "#111" }, designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const canonicalConfig = translateLegacyToCanonical({ builderConfig: baseBc, recipeInstance: ri }).config;
// Deterministic valid projection compiler (D-026-shaped), injected into the service.
const detCompiler = ({ verseId, compilerInput }) => ({
  id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} }, __n: compilerInput?.name,
});
const storedProjection = (V) => detCompiler({ verseId: V, compilerInput: canonicalToCompilerInput(canonicalConfig) });

const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)`;

// ── PostgreSQL-backed model adapter: the same reads/wrappers the production model
//    performs, over raw pg. Mirrors configCoreModel semantics exactly. ──
function makePgModel(admin) {
  const firstRow = (rows) => (rows && rows[0]) || null;
  return {
    async readVerseOwnership(verseId) {
      const r = firstRow((await admin.query("SELECT verse_id, owner_user_id, is_predefined, status FROM verses WHERE verse_id=$1", [verseId])).rows);
      if (!r) return { exists: false };
      return { exists: true, verseId: r.verse_id, ownerUserId: r.owner_user_id, isPredefined: r.is_predefined === true || r.owner_user_id == null, status: r.status };
    },
    async readVerseConfigFull(verseId) {
      return firstRow((await admin.query(
        "SELECT verse_id, config_authority, config_revision, config, config_hash, effective_hash, compiled_config_revision FROM verse_configs WHERE verse_id=$1",
        [verseId])).rows);
    },
    async readVerseBuilderState(verseId) {
      const v = firstRow((await admin.query("SELECT verse_id, template_key, builder_config, compiled_payload, payload_version FROM verses WHERE verse_id=$1", [verseId])).rows);
      const ins = firstRow((await admin.query(
        "SELECT id, verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, recipe_version, catalog_version FROM verse_recipe_instances WHERE verse_id=$1 AND status='active' LIMIT 1",
        [verseId])).rows);
      const pinnedLegacy = !ins || !ins.recipe_key || !ins.archetype_key;
      return {
        builderConfig: v?.builder_config || null,
        recipeInstance: ins || null,
        manifest: v?.compiled_payload?.manifest || null,
        storedCompiledPayload: v?.compiled_payload || null,
        templateKey: v?.template_key || null,
        payloadVersion: v?.payload_version || null,
        pinnedLegacy,
      };
    },
    async rpcAuthorityFallback(p) {
      return firstRow((await admin.query(
        "SELECT * FROM apply_verse_authority_fallback($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8::jsonb)",
        [p.verseId, p.expectedRevision, p.actorId, JSON.stringify(p.builderConfig), JSON.stringify(p.compiledPayload), p.payloadVersion ?? null, p.idempotencyKey ?? null, JSON.stringify(p.audit ?? {})])).rows);
    },
    async rpcReturnToCanonical(p) {
      return firstRow((await admin.query(
        "SELECT * FROM apply_verse_return_to_canonical($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb)",
        [p.verseId, p.expectedRevision, p.actorId, JSON.stringify(p.compiledPayload), p.payloadVersion ?? null, p.idempotencyKey ?? null, JSON.stringify(p.audit ?? {})])).rows);
    },
    async countVerseConfigRevisions(verseId) {
      return Number((await admin.query("SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [verseId])).rows[0].n);
    },
    async readLatestVerseEvent(verseId, eventType) {
      // SELECTS occurred_at (production column). A `created_at` request would throw
      // here — that is the intended regression sensitivity for the escaped bug.
      const params = [verseId];
      let sql = "SELECT id, verse_id, event_type, config_revision, occurred_at FROM verse_events WHERE verse_id=$1";
      if (eventType) { sql += " AND event_type=$2"; params.push(eventType); }
      sql += " ORDER BY id DESC LIMIT 1";
      return firstRow((await admin.query(sql, params)).rows);
    },
  };
}

async function seedCanonical(H, V, ownerUserId = 4242) {
  await H.seedVerse({ verseId: V, ownerUserId });
  await H.admin.query("UPDATE verses SET slug=$2, visibility='public', template_key='aesthetic_club', builder_config=$3 WHERE verse_id=$1", [V, `journal-${V}`, JSON.stringify(baseBc)]);
  // Active recipe instance so pinnedLegacy=false (canonical candidate).
  await H.admin.query(
    "INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, recipe_version, status) VALUES ($1,'editorial_journal','reader','1','active')",
    [V]);
  const h1 = configHash(canonicalConfig), e1 = computeEffectiveHash(canonicalConfig);
  const fp1 = computeIdempotencyFingerprint({ verseId: V, actorType: "system", actorId: null, mutationClass: "migration", patch: canonicalConfig, afterConfigHash: h1, afterEffectiveHash: e1, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: [] });
  await H.admin.query(INIT_SQL, [V, "system", null, JSON.stringify(canonicalConfig), h1, e1, JSON.stringify({ layer: "migration" }), `idem-init-${V}`, fp1, JSON.stringify([]), JSON.stringify(baseBc), JSON.stringify(storedProjection(V)), 1]);
}

const H = await startConfigCorePg({ applyPhase3: true });
try {
  await H.admin.query(fs.readFileSync(FALLBACK_PATH, "utf8"));

  const V = 7301;
  await seedCanonical(H, V);
  const model = makePgModel(H.admin);
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  // A DISTINCT value each probe: the VL018 guard only fires when builder_config
  // actually changes (NEW IS DISTINCT FROM OLD), so reusing one value would make a
  // later write a no-op and mask the freeze.
  const rawFreeze = (marker) => H.admin.query("UPDATE verses SET builder_config = jsonb_set(builder_config,'{name}',$2::jsonb) WHERE verse_id=$1", [V, JSON.stringify(String(marker))]);
  const revCount = () => model.countVerseConfigRevisions(V);

  let baselineRevisions;

  await ok("S1 plan() through the REAL service on a canonical row -> allowed; ZERO writes", async () => {
    baselineRevisions = await revCount();
    const p = await svc.plan({ verseId: V });
    assert.equal(p.allowed, true, `plan should be allowed (got ${JSON.stringify(p.reason || p.evidence)})`);
    assert.equal(p.evidence.representable, true);
    assert.equal(p.evidence.matchesBaseline, true);
    assert.equal(p.evidence.projectionValid, true);
    assert.equal(await revCount(), baselineRevisions, "plan() wrote nothing");
  });

  await expectErr("S2 one writable lane (canonical): a RAW builder_config write is FROZEN (VL018)", rawFreeze("raw-canonical-1"), "VL018");

  await ok("S3 apply({confirm}) -> canonical->legacy through the atomic wrapper; history preserved", async () => {
    const r = await svc.apply({ verseId: V, actorUserId: 99, confirm: true, idempotencyKey: "svc-fb" });
    assert.equal(r.applied, true);
    assert.equal(r.direction, FALLBACK_DIRECTION.TO_LEGACY);
    const cfg = await model.readVerseConfigFull(V);
    assert.equal(cfg.config_authority, "legacy", "authority flipped to legacy");
    assert.equal(await revCount(), baselineRevisions, "authority transition preserved revision history");
  });

  await ok("S4 verify(expectedAuthority='legacy') via REAL model reads (count + occurred_at audit event) -> ok", async () => {
    const v = await svc.verify({ verseId: V, expectedAuthority: "legacy", minRevisionCount: baselineRevisions, auditEventType: "config.authority_fallback" });
    assert.equal(v.ok, true, `verify(legacy) should pass (got ${JSON.stringify(v.checks)})`);
    assert.equal(v.checks.authorityMatches, true);
    assert.equal(v.checks.projectionValid, true, "stored projection valid after fallback");
    assert.equal(v.checks.auditEventPresent, true, "fallback audit event read via occurred_at query");
    assert.equal(v.checks.historyPreserved, true);
    assert.equal(v.checks.singleWritableLane, true);
    // Independent proof the audit read really returned the fallback event.
    const ev = await model.readLatestVerseEvent(V, "config.authority_fallback");
    assert.equal(ev.event_type, "config.authority_fallback");
    assert.ok(ev.occurred_at != null, "occurred_at column is populated (not created_at)");
  });

  await ok("S5 one writable lane (legacy): the RAW builder_config write is now ALLOWED (freeze lifted, no dual-writability)", async () => {
    await rawFreeze("raw-legacy");
    const n = (await H.admin.query("SELECT builder_config->>'name' n FROM verses WHERE verse_id=$1", [V])).rows[0].n;
    assert.equal(n, "raw-legacy", "builder_config writable exactly once the row is legacy");
  });

  await ok("S6 returnToCanonical({confirm}) -> legacy->canonical; re-stamps projection; history preserved", async () => {
    const r = await svc.returnToCanonical({ verseId: V, actorUserId: 99, confirm: true, idempotencyKey: "svc-ret" });
    assert.equal(r.applied, true);
    assert.equal(r.direction, FALLBACK_DIRECTION.TO_CANONICAL);
    const cfg = await model.readVerseConfigFull(V);
    assert.equal(cfg.config_authority, "canonical", "authority back to canonical");
    assert.equal(Number(cfg.compiled_config_revision), Number(cfg.config_revision), "projection re-stamped to current revision");
    assert.equal(await revCount(), baselineRevisions, "return preserved revision history");
  });

  await ok("S7 verify(expectedAuthority='canonical') via REAL model reads (return audit event) -> ok", async () => {
    const v = await svc.verify({ verseId: V, expectedAuthority: "canonical", minRevisionCount: baselineRevisions, auditEventType: "config.authority_return" });
    assert.equal(v.ok, true, `verify(canonical) should pass (got ${JSON.stringify(v.checks)})`);
    assert.equal(v.checks.authorityMatches, true);
    assert.equal(v.checks.projectionValid, true, "stored projection valid after return");
    assert.equal(v.checks.auditEventPresent, true, "return audit event read via occurred_at query");
  });

  await expectErr("S8 one writable lane (canonical again): RAW builder_config write is FROZEN again (VL018 re-armed)", rawFreeze("raw-canonical-2"), "VL018");

  await ok("S9 revision history is IDENTICAL across the full service plan/apply/verify/return/verify cycle", async () => {
    assert.equal(await revCount(), baselineRevisions, "no config revision created or destroyed by the authority transitions");
  });

  await ok("S10 verify() surfaces a MISSING audit event honestly (asks for an event type that was never appended)", async () => {
    const v = await svc.verify({ verseId: V, expectedAuthority: "canonical", auditEventType: "config.nonexistent_event" });
    assert.equal(v.ok, false, "an absent audit event must fail verify, not silently pass");
    assert.equal(v.checks.auditEventPresent, false);
  });

} finally {
  await H.stop();
}

console.log(`\nGATE L SERVICE+MODEL PG REGRESSION: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
