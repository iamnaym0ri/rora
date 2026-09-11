// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate I canonical provider / reader cutover
// OFFLINE contract
// =====================================================================
//
// PURE-logic proof (NO database, NO network). Two parts:
//
//  A. configProvider.getVerseRuntimeProjection (Gate I, §14 / D-026) — the
//     authority-aware runtime-projection reader, exercised with a fake model +
//     injected compileProjection + onAlert:
//       - canonical + provider ON + valid & revision-matched stored -> STORED
//         (no recompute, no alert);
//       - canonical + provider ON + INVALID stored (wrapper) -> RECOMPUTED from
//         canonical config + operational alert; the recompute uses the CANONICAL
//         config, never builder_config;
//       - canonical + provider ON + STALE (compiled_config_revision mismatch) ->
//         RECOMPUTED + alert;
//       - canonical + provider ON + recompute throws -> typed canonical_runtime_error;
//       - canonical + provider OFF -> stored as-is, NO recompute, and NEVER
//         builder_config (disabling the flag does not reactivate builder_config
//         authority for canonical rows);
//       - legacy / pinned / predefined -> stored payload unchanged;
//       - not_found -> throws;
//       - the alert payload leaks no config content.
//
//  B. Reader-cutover source-gates — lock the verseService entry wiring, the
//     controlOverviewService effective-value cutover, and the getMyVerses
//     hidden-status (provisioning/failed) exclusion.
//
//   node backend-logic/tests/variantLayerCanonicalProviderContract.mjs

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  makeConfigProvider,
  ConfigProviderError,
  PROJECTION_SOURCE,
  CONFIG_LANES,
  classifyEntryFallback,
} from "../verseArch/configCore/configProvider.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";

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

const VID = 910222;

// Canonical config (authoritative) — built from a builder config whose name is
// "CANON". The model's frozen builder_config carries a POISON name that must
// NEVER appear in a served/recomputed projection for a canonical row.
const canonBc = {
  archetype: "editorial_journal", recipe: "reader", name: "CANON", slug: "canon",
  tone: "expressive", privacy: "public", hero: { type: "palette", value: "#111" },
  designProfile: { accent: "sepia" }, behaviorOverrides: {},
};
const ri = { archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, recipe_version: "1" };
const { config: canonicalConfig } = translateLegacyToCanonical({ builderConfig: canonBc, recipeInstance: ri });
const POISON_BUILDER = { name: "POISON_LEGACY", slug: "poison", archetype: "editorial_journal", recipe: "reader" };

const validStored = { id: VID, previewMode: false, manifest: { recipe: { key: "reader" } }, routes: { feed: {} }, name: "CANON" };
const wrapperStored = { valid: true, payload: validStored, warnings: [] }; // the incident shape

// A compileProjection that RECORDS what it compiled from, and returns a valid
// D-026-shaped projection tagged with the compiler input's name so we can prove
// the recompute used canonical config (not builder_config).
function recordingCompiler(record) {
  return ({ templateKey, compilerInput, verseId }) => {
    record.calls.push({ templateKey, name: compilerInput?.name, verseId });
    return { id: verseId, previewMode: false, manifest: { recipe: {} }, routes: {}, __compiledFromName: compilerInput?.name };
  };
}
function throwingCompiler() {
  return () => { const e = new Error("compile blew up"); e.code = "projection_compile_invalid"; throw e; };
}

// Fake model. builderState.builderConfig is the POISON builder_config; storedCompiledPayload
// is whatever the test sets. readVerseConfigFull returns the canonical row.
function fakeModel({ ownership, configFull, stored, pinnedLegacy = false }) {
  return {
    async readVerseOwnership() { return ownership; },
    async readVerseConfigFull() { return configFull; },
    async readVerseBuilderState() {
      return { builderConfig: POISON_BUILDER, recipeInstance: ri, manifest: null, storedCompiledPayload: stored, templateKey: "aesthetic_club", payloadVersion: 1, pinnedLegacy };
    },
  };
}
const canonicalOwnership = { exists: true, isPredefined: false, ownerUserId: 7, status: "active" };
const canonicalRow = (rev = 2, compiledRev = 2) => ({ config_authority: "canonical", config: canonicalConfig, config_revision: rev, compiled_config_revision: compiledRev });

console.log("A. getVerseRuntimeProjection");

await ok("A1 canonical + ON + valid & revision-matched -> STORED (no recompute, no alert)", async () => {
  const rec = { calls: [] }; const alerts = [];
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: validStored }),
    { compileProjection: recordingCompiler(rec), onAlert: (i) => alerts.push(i) });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.lane, CONFIG_LANES.CANONICAL);
  assert.equal(v.source, PROJECTION_SOURCE.STORED);
  assert.equal(v.projection, validStored);
  assert.equal(v.alerted, false);
  assert.equal(rec.calls.length, 0, "no recompile");
  assert.equal(alerts.length, 0, "no alert");
});

await ok("A2 canonical + ON + INVALID (wrapper) stored -> RECOMPUTED from CANONICAL config + alert", async () => {
  const rec = { calls: [] }; const alerts = [];
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler(rec), onAlert: (i) => alerts.push(i) });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.source, PROJECTION_SOURCE.RECOMPUTED);
  assert.equal(v.alerted, true);
  assert.equal(rec.calls.length, 1);
  assert.equal(rec.calls[0].name, "CANON", "recompute used CANONICAL config input, not builder_config");
  assert.equal(v.projection.__compiledFromName, "CANON");
  assert.notEqual(v.projection.__compiledFromName, "POISON_LEGACY"); // never builder_config
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].reason, "invalid_projection");
});

await ok("A3 canonical + ON + STALE (compiled_config_revision != config_revision) -> RECOMPUTED + alert", async () => {
  const rec = { calls: [] }; const alerts = [];
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(3, 2), stored: validStored }),
    { compileProjection: recordingCompiler(rec), onAlert: (i) => alerts.push(i) });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.source, PROJECTION_SOURCE.RECOMPUTED);
  assert.equal(v.alerted, true);
  assert.equal(alerts[0].reason, "stale_projection");
});

await expectCode("A4 canonical + ON + recompute THROWS + no valid last-known-good -> canonical_runtime_error", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: throwingCompiler(), onAlert: () => {} });
  await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
}, "canonical_runtime_error");

await ok("A5 canonical + OFF + VALID & revision-matched stored -> STORED (no recompute, never builder_config)", async () => {
  const rec = { calls: [] };
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: validStored }),
    { compileProjection: recordingCompiler(rec), onAlert: () => {} });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } });
  assert.equal(v.source, PROJECTION_SOURCE.STORED);
  assert.equal(v.providerActive, false);
  assert.equal(v.projection, validStored);           // valid stored, served as-is
  assert.equal(rec.calls.length, 0, "OFF never recompiles");
  // The served projection is NOT the builder_config under any circumstances.
  assert.notDeepEqual(v.projection, POISON_BUILDER);
});

// Carried invariant #1: a canonical stored projection used as fallback (flag OFF
// OR provider error) is served ONLY when it passes persisted-payload validation,
// carries the numeric verse id, previewMode=false, AND a current revision stamp.
// With recompute-on-read disabled, an INVALID canonical projection has no safe
// source, so the provider fails closed with canonical_runtime_error — it MUST NOT
// serve the wrapper and MUST NOT fall through to builder_config.
await expectCode("A5b canonical + OFF + INVALID (wrapper) stored -> canonical_runtime_error (never served, never builder_config)", async () => {
  const rec = { calls: [] };
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler(rec), onAlert: () => {} });
  await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } });
}, "canonical_runtime_error");

// STALE (compiled_config_revision != config_revision) is likewise refused when
// the flag is OFF — a stale-but-shape-valid stored projection is not a current
// last-known-good, so it cannot be served without the recompute path.
await expectCode("A5c canonical + OFF + STALE stored -> canonical_runtime_error", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(3, 2), stored: validStored }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } });
}, "canonical_runtime_error");

// The OFF fail-closed path never recomputes and never touches builder_config: the
// throw carries only safe metadata (a reason), no config/name content.
await ok("A5d canonical + OFF + INVALID stored -> the thrown error leaks no config content and never compiled", async () => {
  const rec = { calls: [] };
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler(rec), onAlert: () => {} });
  let threw = null;
  try { await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } }); }
  catch (e) { threw = e; }
  assert.ok(threw instanceof ConfigProviderError && threw.code === "canonical_runtime_error");
  assert.equal(rec.calls.length, 0, "OFF fail-closed never recompiles");
  const blob = JSON.stringify({ m: threw.message, d: threw.detail });
  assert.ok(!blob.includes("CANON") && !blob.includes("POISON"), "no config/name content in the thrown error");
});

await ok("A6 legacy authority -> LEGACY_STORED stored payload (unchanged)", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: { config_authority: "legacy" }, stored: validStored }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.lane, CONFIG_LANES.TRANSLATED_LEGACY);
  assert.equal(v.source, PROJECTION_SOURCE.LEGACY_STORED);
  assert.equal(v.projection, validStored);
});

await ok("A7 pinned-legacy -> PINNED_LEGACY stored payload", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: null, stored: validStored, pinnedLegacy: true }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.lane, CONFIG_LANES.PINNED_LEGACY);
  assert.equal(v.source, PROJECTION_SOURCE.LEGACY_STORED);
});

await ok("A8 predefined -> PREDEFINED stored payload (isolated)", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: { exists: true, isPredefined: true, ownerUserId: null }, configFull: null, stored: validStored }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.lane, CONFIG_LANES.PREDEFINED);
  assert.equal(v.source, PROJECTION_SOURCE.LEGACY_STORED);
});

await expectCode("A9 not_found -> throws", async () => {
  const provider = makeConfigProvider(fakeModel({ ownership: { exists: false }, configFull: null, stored: null }), {});
  await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
}, "not_found");

await ok("A10 alert payload carries only safe metadata (no config content)", async () => {
  const alerts = [];
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: (i) => alerts.push(i) });
  await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  const keys = Object.keys(alerts[0]).sort();
  assert.deepEqual(keys, ["compiledConfigRevision", "configRevision", "reason", "storedShape", "verseId"]);
  const blob = JSON.stringify(alerts[0]);
  assert.ok(!blob.includes("CANON") && !blob.includes("POISON"), "no config/name content in the alert");
});

console.log("\nB. Reader-cutover source-gates");

const svcSrc = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const covSrc = fs.readFileSync(new URL("../verseArch/controlPlane/controlOverviewService.js", import.meta.url), "utf8");

await ok("B1 verse entry consults the provider in BOTH flag states; canonical runtime error fails closed (503)", () => {
  assert.ok(svcSrc.includes("configProvider.getVerseRuntimeProjection("), "entry calls the provider");
  // Carried invariant #1: entry passes the live flags to the provider (which
  // decides recompute-on-read vs strict-validate-only) rather than gating the
  // provider call itself on the flag — the provider is the single canonical gate.
  assert.ok(svcSrc.includes("getVerseRuntimeProjection(verseId, { flags: getRolloutFlags() })"), "entry passes flags to the provider");
  assert.ok(svcSrc.includes("...entryProjection,"), "response spreads the provider-derived projection");
  assert.ok(/canonical_runtime_error/.test(svcSrc), "canonical runtime error fails closed (503), not a legacy/builder fallback");
  // Carried item #2: an UNEXPECTED provider error no longer blindly serves the
  // stored column — it classifies authority+revision (classifyEntryFallback) and
  // fails closed for an unsafe canonical projection / unknown authority.
  assert.ok(svcSrc.includes("classifyEntryFallback("), "unexpected provider error classifies the entry fallback");
  assert.ok(svcSrc.includes("canonicalRuntimeProjectionFailClosed"), "unsafe canonical fallback / unknown authority fails closed (503)");
  assert.ok(svcSrc.includes("verse.canonicalRuntimeProjectionSoftClassified"), "classified soft-fall serves the stored column only when safe, never builder_config");
});

await ok("B2 controlOverview uses effective canonical values (not frozen builder_config) for canonical rows", () => {
  assert.ok(covSrc.includes("effectiveBuilder"), "buildControlsView takes an effectiveBuilder");
  assert.ok(covSrc.includes("canonicalToCompilerInput(cfg.config)"), "derives effective values from canonical config");
  assert.ok(/canonicalProviderEnabled/.test(covSrc), "flag-gated");
});

await ok("B3 getMyVerses excludes provisioning/failed hidden-status rows from the owner list", () => {
  assert.ok(svcSrc.includes("ID_FIRST_HIDDEN_STATUSES"), "imports the hidden-status set");
  assert.ok(/isHiddenStatus/.test(svcSrc), "filters owned/joined by hidden status");
});

console.log("\nC. classifyEntryFallback — transient-provider-error entry fallback (carried item #2)");
// The entry path calls this ONLY after an UNEXPECTED provider error (not
// canonical_runtime_error). It decides whether the row's already-loaded stored
// compiled_payload may be served, from authority + revision — never builder_config.

const canonRowFull = (rev = 2, compiledRev = 2) => ({ config_authority: "canonical", config_revision: rev, compiled_config_revision: compiledRev });

await ok("C1 predefined -> serve stored (isolated, deliberate)", () => {
  const d = classifyEntryFallback({ isPredefined: true, configRow: undefined, storedPayload: wrapperStored, verseId: VID });
  assert.equal(d.serveStored, true);
  assert.equal(d.reason, "predefined");
});

await ok("C2 legacy authority (configRow=null, no canonical row) -> serve stored", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: null, storedPayload: validStored, verseId: VID });
  assert.equal(d.serveStored, true);
  assert.equal(d.reason, "legacy_authority");
});

await ok("C2b explicit legacy authority (config_authority='legacy') -> serve stored", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: { config_authority: "legacy" }, storedPayload: wrapperStored, verseId: VID });
  assert.equal(d.serveStored, true);
  assert.equal(d.reason, "legacy_authority");
});

await ok("C3 canonical + VALID revision-matched stored -> serve stored (last-known-good)", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: validStored, verseId: VID });
  assert.equal(d.serveStored, true);
  assert.equal(d.reason, "canonical_last_known_good");
});

await ok("C4 canonical + INVALID (wrapper) stored -> FAIL CLOSED", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: wrapperStored, verseId: VID });
  assert.equal(d.serveStored, false);
  assert.equal(d.reason, "canonical_invalid_projection");
});

await ok("C5 canonical + STALE (compiled_config_revision mismatch) stored -> FAIL CLOSED", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(3, 2), storedPayload: validStored, verseId: VID });
  assert.equal(d.serveStored, false);
  assert.equal(d.reason, "canonical_stale_projection");
});

await ok("C5b canonical + WRONG numeric id stored -> FAIL CLOSED (invalid projection)", () => {
  const wrongId = { ...validStored, id: VID + 1 };
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: wrongId, verseId: VID });
  assert.equal(d.serveStored, false);
  assert.equal(d.reason, "canonical_invalid_projection");
});

await ok("C6 canonical + MISSING stored payload (null) -> FAIL CLOSED (missing)", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: null, verseId: VID });
  assert.equal(d.serveStored, false);
  assert.equal(d.reason, "canonical_missing_projection");
});

await ok("C7 unknown authority (configRow=undefined, read failed) -> FAIL CLOSED", () => {
  // Even with a shape-valid stored projection, an unresolved authority cannot
  // prove the row is legacy, so it must not be served.
  const d = classifyEntryFallback({ isPredefined: false, configRow: undefined, storedPayload: validStored, verseId: VID });
  assert.equal(d.serveStored, false);
  assert.equal(d.reason, "unknown_authority");
});

await ok("C8 fail-closed decisions never leak config content in the reason", () => {
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: wrapperStored, verseId: VID });
  const blob = JSON.stringify(d);
  assert.ok(!blob.includes("CANON") && !blob.includes("POISON"), "reason is a stable classification, not config content");
});

console.log("\nD. Runtime fallback (Gate L §17) — consolidated last-known-good invariants");
// The three §17 runtime-fallback bullets, asserted directly over the provider +
// the entry classifier so the closure report can cite ONE runtime-fallback proof.

await ok("D1 a VALID revision-matched canonical projection MAY serve as last-known-good (both flag states)", async () => {
  for (const flag of [true, false]) {
    const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: validStored }),
      { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
    const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: flag } });
    assert.equal(v.source, PROJECTION_SOURCE.STORED, `flag=${flag} serves the validated last-known-good`);
    assert.equal(v.projection, validStored);
  }
  // The entry classifier agrees: a validated revision-matched canonical row is safe.
  const d = classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: validStored, verseId: VID });
  assert.equal(d.serveStored, true);
});

await ok("D2 a MALFORMED or STALE canonical projection may NOT be served as last-known-good", async () => {
  // provider ON: recomputed (never the stored malformed/stale value).
  for (const stored of [wrapperStored /*malformed*/]) {
    const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored }),
      { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
    const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
    assert.notEqual(v.source, PROJECTION_SOURCE.STORED, "malformed stored is NOT served");
  }
  // provider OFF: no recompute -> fail closed (never serve the malformed/stale value).
  const providerOff = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(3, 2), stored: validStored /*stale stamp*/ }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  await assert.rejects(() => providerOff.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } }), (e) => e && e.code === "canonical_runtime_error");
  // The entry classifier likewise refuses malformed + stale canonical fallbacks.
  assert.equal(classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(2, 2), storedPayload: wrapperStored, verseId: VID }).serveStored, false);
  assert.equal(classifyEntryFallback({ isPredefined: false, configRow: canonRowFull(3, 2), storedPayload: validStored, verseId: VID }).serveStored, false);
});

await ok("D3 canonical provider failure NEVER reactivates builder_config authority", async () => {
  // Recompute path uses CANONICAL config, never the POISON builder_config.
  const rec = { calls: [] };
  const provider = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler(rec), onAlert: () => {} });
  const v = await provider.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: true } });
  assert.equal(v.projection.__compiledFromName, "CANON");
  assert.notEqual(v.projection.__compiledFromName, "POISON_LEGACY");
  // OFF + malformed fails closed rather than reading builder_config.
  const providerOff = makeConfigProvider(fakeModel({ ownership: canonicalOwnership, configFull: canonicalRow(2, 2), stored: wrapperStored }),
    { compileProjection: recordingCompiler({ calls: [] }), onAlert: () => {} });
  await assert.rejects(() => providerOff.getVerseRuntimeProjection(VID, { flags: { canonicalProviderEnabled: false } }), (e) => e && e.code === "canonical_runtime_error");
  // Source-gate: the entry soft-fall classifies AUTHORITY (readVerseConfigFull,
  // which selects the canonical config — not builder_config) and serves the
  // verses.compiled_payload column. It NEVER calls readVerseBuilderState (the only
  // reader that would surface builder_config), so builder authority cannot reactivate.
  const softFallRegion = svcSrc.slice(svcSrc.indexOf("canonicalRuntimeProjectionFallbackAuthority") - 500, svcSrc.indexOf("canonicalRuntimeProjectionSoftClassified") + 260);
  assert.ok(softFallRegion.includes("configCoreModel.readVerseConfigFull"), "entry fallback classifies authority via readVerseConfigFull");
  assert.ok(softFallRegion.includes("storedPayload: verseRow.compiled_payload"), "fallback classifies the verses.compiled_payload column");
  assert.ok(!softFallRegion.includes("readVerseBuilderState"), "entry fallback NEVER reads builder state (no builder_config reactivation)");
});

console.log(`\nGATE I CANONICAL PROVIDER CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
