// =====================================================================
// Variant Layer — Phase 3 — D-023 mutation-command registry contract (offline)
// =====================================================================
// Proves the server-owned owner-patch allowlist: forbidden authority/document/
// envelope keys are rejected, unknown keys are rejected, allowlisted owner
// commands are accepted, the live `designProfile` surface is preserved, and
// mutation-class / relational-twin derivation is correct.
// Run: node backend-logic/tests/variantLayerMutationCommandRegistryContract.mjs

import assert from "node:assert/strict";
import {
  validateOwnerBuilderPatch,
  FORBIDDEN_OWNER_PATCH_KEYS,
  ALLOWED_OWNER_PATCH_KEYS,
  OWNER_COMMAND_MAP,
  getOwnerCommand,
  summarizeMutationCommandRegistry,
} from "../verseArch/configCore/mutationCommandRegistry.js";

let passed = 0, failed = 0;
function ok(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

// ── Established live surfaces are preserved ─────────────────────────
ok("designProfile remains allowlisted as an established /admin/config sender", () => {
  assert.ok(ALLOWED_OWNER_PATCH_KEYS.includes("designProfile"));
  const r = validateOwnerBuilderPatch({ designProfile: { accent: "sepia", preset: "ink" } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.keys, ["designProfile"]);
});

ok("empty designProfile reset is accepted (RESET_DESIGN_TO_DEFAULT)", () => {
  const r = validateOwnerBuilderPatch({ designProfile: {} });
  assert.equal(r.ok, true);
});

ok("showcase content (moderated in W-1) is allowlisted", () => {
  const r = validateOwnerBuilderPatch({ showcase: { title: "Atrium", description: "wall" } });
  assert.equal(r.ok, true);
});

ok("public Verse author copy is an explicit owner command", () => {
  const r = validateOwnerBuilderPatch({ authorDescription: "I build quiet study spaces." });
  assert.equal(r.ok, true);
  assert.deepEqual(r.keys, ["authorDescription"]);
  assert.equal(getOwnerCommand("authorDescription").source, "explicit_identity");
});

// ── Forbidden authority/document/envelope keys are rejected ──────────
ok("direct builderSurface patch is rejected (D-023 immutable envelope)", () => {
  const r = validateOwnerBuilderPatch({ builderSurface: { archetype: "x" } });
  assert.equal(r.ok, false);
  assert.equal(r.code, "forbidden_owner_patch_key");
  assert.ok(r.forbiddenKeys.includes("builderSurface"));
});

ok("whole-document afterConfig injection is rejected", () => {
  const r = validateOwnerBuilderPatch({ afterConfig: { schemaVersion: 1 } });
  assert.equal(r.ok, false);
  assert.equal(r.code, "forbidden_owner_patch_key");
});

ok("recipe identity keys are rejected (migration-only, fail-closed)", () => {
  for (const k of ["archetype", "recipe", "identity", "recipeVersion"]) {
    const r = validateOwnerBuilderPatch({ [k]: "anything" });
    assert.equal(r.ok, false, `${k} must be forbidden`);
    assert.equal(r.code, "forbidden_owner_patch_key");
  }
});

ok("projection / hash / version authority keys are rejected", () => {
  for (const k of ["compiled_payload", "compiledPayload", "config_hash", "effective_hash", "payload_version"]) {
    const r = validateOwnerBuilderPatch({ [k]: "x" });
    assert.equal(r.ok, false, `${k} must be forbidden`);
    assert.equal(r.code, "forbidden_owner_patch_key");
  }
});

ok("structured canonical roots (layoutProfile/origin/participationPolicy) rejected", () => {
  for (const k of ["layoutProfile", "origin", "participationPolicy", "relationshipContractKey", "overrides"]) {
    const r = validateOwnerBuilderPatch({ [k]: {} });
    assert.equal(r.ok, false, `${k} must be forbidden`);
  }
});

// ── Unknown / arbitrary legacy keys are rejected ─────────────────────
ok("arbitrary legacy builder key is rejected (not silently persisted)", () => {
  const r = validateOwnerBuilderPatch({ hackerKey: true, name: "ok" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "unknown_owner_patch_key");
  assert.deepEqual(r.unknownKeys, ["hackerKey"]);
});

ok("forbidden key takes precedence over unknown key in the typed error", () => {
  const r = validateOwnerBuilderPatch({ builderSurface: {}, hackerKey: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.code, "forbidden_owner_patch_key");
});

// ── Allowlisted taxonomy controls are accepted ───────────────────────
ok("taxonomy owner controls (name/tagline/privacy/features) accepted", () => {
  const r = validateOwnerBuilderPatch({ name: "N", tagline: "T", privacy: "public", features: { boards: true } });
  assert.equal(r.ok, true);
  assert.equal(r.keys.length, 4);
});

// ── Mutation class + relational twins ────────────────────────────────
ok("features toggle classifies as transactional; design as instant", () => {
  assert.equal(validateOwnerBuilderPatch({ features: { chat_room: false } }).mutationClass, "transactional");
  assert.equal(validateOwnerBuilderPatch({ designProfile: {} }).mutationClass, "instant");
});

ok("slug + privacy carry relational twins", () => {
  const r = validateOwnerBuilderPatch({ slug: "new-slug", privacy: "unlisted" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.relationalTwins.sort(), ["privacy", "slug"]);
  assert.equal(getOwnerCommand("slug").relationalTwin, "slug");
  assert.equal(getOwnerCommand("privacy").relationalTwin, "visibility");
});

// ── Shape / edge cases ───────────────────────────────────────────────
ok("null/undefined patch is a no-op accept", () => {
  assert.equal(validateOwnerBuilderPatch(null).ok, true);
  assert.equal(validateOwnerBuilderPatch(undefined).ok, true);
});

ok("array / non-object patch is rejected", () => {
  assert.equal(validateOwnerBuilderPatch([]).ok, false);
  assert.equal(validateOwnerBuilderPatch("x").ok, false);
});

ok("no forbidden key is ever also allowlisted", () => {
  for (const k of FORBIDDEN_OWNER_PATCH_KEYS) {
    assert.ok(!ALLOWED_OWNER_PATCH_KEYS.includes(k), `${k} must not be allowlisted`);
    assert.equal(OWNER_COMMAND_MAP.has(k), false, `${k} must not be a command`);
  }
});

ok("registry summary is aggregate-safe and lists commands", () => {
  const s = summarizeMutationCommandRegistry();
  assert.ok(Array.isArray(s.allowedKeys) && s.allowedKeys.includes("designProfile"));
  assert.ok(Array.isArray(s.commands) && s.commands.length === s.allowedKeys.length);
  assert.ok(s.forbiddenKeys.includes("builderSurface"));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
