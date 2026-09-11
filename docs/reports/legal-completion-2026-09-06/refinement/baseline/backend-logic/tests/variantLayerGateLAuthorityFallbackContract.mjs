// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate L (§17) authority fallback tool (D-032)
// OFFLINE contract
// =====================================================================
//
// PURE-logic proof (NO database, NO network). Two parts:
//
//  A. configAuthorityFallback pure decision core — every §17 refusal
//     (predefined, PINNED_LEGACY-as-target, not-canonical, missing audit, baseline
//     mismatch / stale stamp, unresolved canonical edits, invalid projection) plus
//     the allowed canonical->legacy plan; and the legacy->canonical return plan
//     (refusals + allowed).
//
//  B. configAuthorityFallbackService — plan()/dryRun() are READ-ONLY (no rpc);
//     apply()/returnToCanonical() REQUIRE explicit confirm:true and refuse an
//     unsafe transition; a confirmed safe apply commits through ONE wrapper call
//     carrying the derived legacy builder_config + validated projection; verify()
//     checks authority / projection / preserved history / audit event.
//
//   node backend-logic/tests/variantLayerGateLAuthorityFallbackContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  evaluateFallbackPlan,
  evaluateReturnPlan,
  FALLBACK_REFUSAL,
  FALLBACK_DIRECTION,
  AUTHORITY,
} from "../verseArch/configCore/configAuthorityFallback.js";
import {
  makeConfigAuthorityFallbackService,
  AuthorityFallbackError,
} from "../verseArch/configCore/configAuthorityFallbackService.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
async function expectRefusal(name, fn, reason) {
  const d = await fn();
  if (d && d.allowed === false && d.reason === reason) { pass += 1; console.log(`  ✓ ${name} (${reason})`); }
  else { fail += 1; failures.push(name); console.error(`  ✗ ${name}: got ${JSON.stringify(d)} want refusal ${reason}`); }
}
async function expectThrowCode(name, fn, code) {
  try { await fn(); fail += 1; failures.push(name); console.error(`  ✗ ${name} (expected throw ${code})`); }
  catch (e) { if (e && e.code === code) { pass += 1; console.log(`  ✓ ${name} (${code})`); } else { fail += 1; failures.push(name); console.error(`  ✗ ${name}: got ${e && e.code} want ${code}`); } }
}

const VID = 880440;
const baseBc = {
  archetype: "editorial_journal", recipe: "reader", variant: null, mode: null,
  name: "Journal", slug: "journal", tone: "expressive", privacy: "public",
  hero: { type: "palette", value: "#111" }, designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const canonicalConfig = translateLegacyToCanonical({ builderConfig: baseBc, recipeInstance: ri }).config;

// Deterministic valid projection compiler (D-026-shaped).
const detCompiler = ({ verseId, compilerInput }) => ({
  id: verseId, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} }, __n: compilerInput?.name,
});
// The stored canonical projection == the deterministic recompile of the canonical
// compat surface (so matchesBaseline holds for a clean row).
const storedProjection = detCompiler({ verseId: VID, compilerInput: canonicalToCompilerInput(canonicalConfig) });

console.log("A. Pure decision core");

const canonClass = {
  exists: true, isPredefined: false, pinnedLegacy: false,
  authority: AUTHORITY.CANONICAL, configRevision: 4, compiledConfigRevision: 4, hasEffectiveHash: true,
};
const goodRep = { representable: true, matchesBaseline: true, builderConfig: baseBc };

await ok("A1 canonical + safe -> allowed canonical->legacy plan (single lane, preserves history)", () => {
  const d = evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true });
  assert.equal(d.allowed, true);
  assert.equal(d.plan.direction, FALLBACK_DIRECTION.TO_LEGACY);
  assert.equal(d.plan.fromAuthority, "canonical");
  assert.equal(d.plan.toAuthority, "legacy");
  assert.equal(d.plan.singleWritableLane, true);
  assert.equal(d.plan.preservesRevisionHistory, true);
});

await expectRefusal("A2 predefined -> refused", () =>
  evaluateFallbackPlan({ classification: { ...canonClass, isPredefined: true }, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.PREDEFINED);

await expectRefusal("A3 pinned-legacy target -> refused", () =>
  evaluateFallbackPlan({ classification: { ...canonClass, pinnedLegacy: true }, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.PINNED_LEGACY_TARGET);

await expectRefusal("A4 not canonical (already legacy) -> refused", () =>
  evaluateFallbackPlan({ classification: { ...canonClass, authority: AUTHORITY.LEGACY }, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.NOT_CANONICAL);

await expectRefusal("A5 missing audit support -> refused", () =>
  evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: false }),
  FALLBACK_REFUSAL.MISSING_AUDIT);

await expectRefusal("A6 stale projection stamp -> baseline mismatch", () =>
  evaluateFallbackPlan({ classification: { ...canonClass, compiledConfigRevision: 3 }, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.BASELINE_MISMATCH);

await expectRefusal("A7 unresolved canonical edits (not representable) -> refused", () =>
  evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: { representable: false, matchesBaseline: false, builderConfig: baseBc }, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.UNRESOLVED_CANONICAL_EDITS);

await expectRefusal("A8 representable but baseline (served state) changed -> baseline mismatch", () =>
  evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: { representable: true, matchesBaseline: false, builderConfig: baseBc }, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.BASELINE_MISMATCH);

await expectRefusal("A9 invalid projection -> refused", () =>
  evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: goodRep, projectionValid: false, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.INVALID_PROJECTION);

await expectRefusal("A10 projection carries the WRONG numeric id -> invalid projection", () =>
  evaluateFallbackPlan({ classification: canonClass, legacyRepresentation: goodRep, projectionValid: true, projectionId: VID + 1, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.INVALID_PROJECTION);

// Return-to-canonical plan.
const legacyClass = { exists: true, isPredefined: false, pinnedLegacy: false, authority: AUTHORITY.LEGACY, configRevision: 4, hasEffectiveHash: true };

await ok("A11 legacy + safe -> allowed legacy->canonical return plan", () => {
  const d = evaluateReturnPlan({ classification: legacyClass, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true });
  assert.equal(d.allowed, true);
  assert.equal(d.plan.direction, FALLBACK_DIRECTION.TO_CANONICAL);
  assert.equal(d.plan.toAuthority, "canonical");
});

await expectRefusal("A12 return on a canonical row -> not legacy", () =>
  evaluateReturnPlan({ classification: { ...legacyClass, authority: AUTHORITY.CANONICAL }, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.NOT_LEGACY);

await expectRefusal("A13 return without preserved effective hash -> baseline mismatch", () =>
  evaluateReturnPlan({ classification: { ...legacyClass, hasEffectiveHash: false }, projectionValid: true, projectionId: VID, verseId: VID, auditSupported: true }),
  FALLBACK_REFUSAL.BASELINE_MISMATCH);

console.log("\nB. Operator service");

function makeModel(over = {}) {
  const ownership = over.ownership || { exists: true, isPredefined: false, ownerUserId: 7, status: "active" };
  const cfg = over.cfg === undefined
    ? { verse_id: VID, config_authority: "canonical", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 }
    : over.cfg;
  const builder = over.builder || { builderConfig: baseBc, recipeInstance: ri, manifest: null, storedCompiledPayload: storedProjection, templateKey: "aesthetic_club", payloadVersion: 5, pinnedLegacy: false };
  const calls = { fallback: [], ret: [] };
  const model = {
    async readVerseOwnership() { return ownership; },
    async readVerseConfigFull() { return cfg; },
    async readVerseBuilderState() { return builder; },
    async rpcAuthorityFallback(p) { calls.fallback.push(p); return { from_authority: "canonical", to_authority: "legacy", revision: p.expectedRevision }; },
    async rpcReturnToCanonical(p) { calls.ret.push(p); return { from_authority: "legacy", to_authority: "canonical", revision: p.expectedRevision }; },
    async countVerseConfigRevisions() { return over.revisionCount ?? 4; },
    async readLatestVerseEvent(_vid, type) { return over.latestEvent === undefined ? { event_type: type || "config.authority_fallback" } : over.latestEvent; },
  };
  return { model, calls };
}

await ok("B1 plan() on a clean canonical row -> allowed, ZERO rpc writes", async () => {
  const { model, calls } = makeModel();
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const p = await svc.plan({ verseId: VID });
  assert.equal(p.allowed, true);
  assert.equal(p.evidence.representable, true);
  assert.equal(p.evidence.matchesBaseline, true);
  assert.equal(calls.fallback.length, 0, "plan writes nothing");
  assert.equal(calls.ret.length, 0);
});

await ok("B1-float plan() with a FLOAT-carrying projection -> matchesBaseline via float-tolerant compare (configHash would throw on manifest policy weights)", async () => {
  // Regression for the real-prod bug: compiled runtime projections legitimately
  // carry non-integer numbers (e.g. /manifest/behaviors/*/policy/mediaWeight).
  // configHash is integer-only and THROWS on those; the old matchesBaseline used
  // configHash inside a try/catch and therefore forced a spurious baseline_mismatch
  // on EVERY real recipe verse. The fix compares with semanticDiffPaths (float-tolerant).
  const floatProj = {
    id: VID, previewMode: false, routes: { feed: {} },
    manifest: { recipe: { key: "reader" }, behaviors: [{ policy: { mediaWeight: 0.2 } }] },
  };
  const { model, calls } = makeModel({ builder: { builderConfig: baseBc, recipeInstance: ri, manifest: null, storedCompiledPayload: floatProj, templateKey: "aesthetic_club", payloadVersion: 5, pinnedLegacy: false } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: () => floatProj });
  const p = await svc.plan({ verseId: VID });
  assert.equal(p.evidence.matchesBaseline, true, "float in projection must NOT force a baseline mismatch");
  assert.equal(p.allowed, true, "clean canonical row with a float-carrying projection must be an allowed plan");
  assert.equal(calls.fallback.length, 0, "plan writes nothing");
});

await ok("B2 dryRun() -> allowed + dryRun flag, ZERO rpc writes", async () => {
  const { model, calls } = makeModel();
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const p = await svc.dryRun({ verseId: VID });
  assert.equal(p.allowed, true);
  assert.equal(p.dryRun, true);
  assert.equal(calls.fallback.length, 0);
});

await expectThrowCode("B3 apply() without confirm -> confirmation_required, ZERO rpc writes", async () => {
  const { model, calls } = makeModel();
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  try { await svc.apply({ verseId: VID, actorUserId: 7, confirm: false }); }
  finally { assert.equal(calls.fallback.length, 0); }
}, "confirmation_required");

await ok("B4 apply({confirm}) on a safe row -> ONE wrapper call carrying derived legacy config + projection", async () => {
  const { model, calls } = makeModel();
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const r = await svc.apply({ verseId: VID, actorUserId: 7, confirm: true, idempotencyKey: "k1" });
  assert.equal(r.applied, true);
  assert.equal(r.direction, FALLBACK_DIRECTION.TO_LEGACY);
  assert.equal(calls.fallback.length, 1, "exactly one atomic wrapper call");
  const a = calls.fallback[0];
  assert.equal(a.verseId, VID);
  assert.equal(a.expectedRevision, 4, "CAS on the current revision");
  assert.deepEqual(a.builderConfig, canonicalToCompilerInput(canonicalConfig), "server-derived legacy builder_config");
  assert.equal(a.compiledPayload.id, VID, "validated real-id projection");
  assert.equal(a.compiledPayload.previewMode, false);
});

await expectThrowCode("B5 apply() on a predefined verse -> refused (predefined), ZERO writes", async () => {
  const { model, calls } = makeModel({ ownership: { exists: true, isPredefined: true, ownerUserId: null } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  try { await svc.apply({ verseId: VID, actorUserId: 7, confirm: true }); }
  finally { assert.equal(calls.fallback.length, 0); }
}, FALLBACK_REFUSAL.PREDEFINED);

await expectThrowCode("B6 apply() on an already-legacy row -> refused (not_canonical), ZERO writes", async () => {
  const { model, calls } = makeModel({ cfg: { verse_id: VID, config_authority: "legacy", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  try { await svc.apply({ verseId: VID, actorUserId: 7, confirm: true }); }
  finally { assert.equal(calls.fallback.length, 0); }
}, FALLBACK_REFUSAL.NOT_CANONICAL);

await expectThrowCode("B7 apply() when served state would change (stored != recompiled) -> baseline mismatch", async () => {
  const { model, calls } = makeModel({ builder: { builderConfig: baseBc, recipeInstance: ri, manifest: null, storedCompiledPayload: { id: VID, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} }, drifted: true }, templateKey: "aesthetic_club", payloadVersion: 5, pinnedLegacy: false } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  try { await svc.apply({ verseId: VID, actorUserId: 7, confirm: true }); }
  finally { assert.equal(calls.fallback.length, 0); }
}, FALLBACK_REFUSAL.BASELINE_MISMATCH);

await expectThrowCode("B8 returnToCanonical() without confirm -> confirmation_required", async () => {
  const { model } = makeModel({ cfg: { verse_id: VID, config_authority: "legacy", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  await svc.returnToCanonical({ verseId: VID, actorUserId: 7, confirm: false });
}, "confirmation_required");

await ok("B9 returnToCanonical({confirm}) on a legacy row -> ONE return wrapper call, re-stamps projection", async () => {
  const { model, calls } = makeModel({ cfg: { verse_id: VID, config_authority: "legacy", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const r = await svc.returnToCanonical({ verseId: VID, actorUserId: 7, confirm: true, idempotencyKey: "k2" });
  assert.equal(r.applied, true);
  assert.equal(r.direction, FALLBACK_DIRECTION.TO_CANONICAL);
  assert.equal(calls.ret.length, 1);
  assert.equal(calls.ret[0].compiledPayload.id, VID);
});

await ok("B10 verify() after a fallback -> ok when authority/projection/history/audit all check out", async () => {
  const { model } = makeModel({ cfg: { verse_id: VID, config_authority: "legacy", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 }, latestEvent: { event_type: "config.authority_fallback" } });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const v = await svc.verify({ verseId: VID, expectedAuthority: "legacy", minRevisionCount: 4, auditEventType: "config.authority_fallback" });
  assert.equal(v.ok, true);
  assert.equal(v.checks.authorityMatches, true);
  assert.equal(v.checks.auditEventPresent, true);
  assert.equal(v.checks.historyPreserved, true);
});

await ok("B11 verify() fails when the audit event is missing", async () => {
  const { model } = makeModel({ cfg: { verse_id: VID, config_authority: "legacy", config: canonicalConfig, config_revision: 4, effective_hash: "e".repeat(64), compiled_config_revision: 4 }, latestEvent: null });
  const svc = makeConfigAuthorityFallbackService({ model, compileProjection: detCompiler });
  const v = await svc.verify({ verseId: VID, expectedAuthority: "legacy", minRevisionCount: 4, auditEventType: "config.authority_fallback" });
  assert.equal(v.ok, false);
  assert.equal(v.checks.auditEventPresent, false);
});

console.log("\nC. Migration + model source-gates");
const sqlSrc = fs.readFileSync(new URL("../scripts/sql/2026-07-15_variant_layer_phase3_gate_l_authority_fallback.sql", import.meta.url), "utf8");
const modelSrc = fs.readFileSync(new URL("../verseArch/configCore/configCoreModel.js", import.meta.url), "utf8");

await ok("C1 both wrappers are SECURITY DEFINER, service_role-only, and additive", () => {
  assert.ok(sqlSrc.includes("apply_verse_authority_fallback"), "fallback wrapper defined");
  assert.ok(sqlSrc.includes("apply_verse_return_to_canonical"), "return wrapper defined");
  assert.ok((sqlSrc.match(/SECURITY DEFINER/g) || []).length >= 2, "both SECURITY DEFINER");
  assert.ok(sqlSrc.includes("SET search_path = pg_catalog, public"), "search_path pinned");
  assert.ok(sqlSrc.includes("GRANT EXECUTE ON FUNCTION public.%s TO service_role"), "service_role only grant");
  assert.ok(sqlSrc.includes("REVOKE ALL ON FUNCTION public.%s FROM PUBLIC"), "revoke PUBLIC");
  assert.ok(sqlSrc.includes("config.authority_fallback") && sqlSrc.includes("config.authority_return"), "audit events appended");
  assert.ok(sqlSrc.includes("config_authority = 'legacy'") && sqlSrc.includes("config_authority         = 'canonical'"), "flips authority both directions");
});

await ok("C2 model exposes the two authority-transition RPCs", () => {
  assert.ok(modelSrc.includes("rpcAuthorityFallback"), "rpcAuthorityFallback present");
  assert.ok(modelSrc.includes("rpcReturnToCanonical"), "rpcReturnToCanonical present");
  assert.ok(modelSrc.includes("apply_verse_authority_fallback"), "calls the fallback RPC");
  assert.ok(modelSrc.includes("apply_verse_return_to_canonical"), "calls the return RPC");
});

console.log(`\nGATE L AUTHORITY FALLBACK CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
