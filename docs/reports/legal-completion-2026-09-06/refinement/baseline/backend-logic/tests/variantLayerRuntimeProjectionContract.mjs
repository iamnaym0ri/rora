// =====================================================================
// Variant Layer — Phase 3 RECOVERY — Runtime projection boundary (D-026)
// =====================================================================
// Proves the shared persisted-projection boundary: it accepts ONLY a validated
// top-level runtime payload compiled with the real numeric verse id and
// previewMode:false, and rejects every facet of the original incident shape
// (the {valid,payload,warnings} wrapper, preview mode, opaque/absent id).
// Run: node backend-logic/tests/variantLayerRuntimeProjectionContract.mjs

import assert from "node:assert/strict";
import {
  compilePersistedProjection,
  validatePersistedPayload,
  classifyStoredProjection,
  ProjectionError,
} from "../verseArch/configCore/runtimeProjection.js";

let passed = 0;
let failed = 0;
function ok(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
function throwsCode(fn, code) {
  try { fn(); throw new Error(`expected ProjectionError(${code}) but nothing threw`); }
  catch (err) {
    if (err instanceof ProjectionError) { assert.equal(err.code, code, `got code ${err.code}`); return; }
    throw err;
  }
}

const VID = 424242;
const builderConfig = {
  archetype: "chat_community",
  recipe: "channel_hub",
  name: "boundary space",
  slug: "boundary-space",
  tagline: "a place",
  tone: "expressive",
  privacy: "public",
  hero: { type: "palette", value: "#7c5cff" },
  designProfile: { accent: "blue" },
  behaviorOverrides: {},
};

console.log("Runtime projection boundary (D-026)");

let validPayload;
ok("compilePersistedProjection returns a validated top-level runtime payload", () => {
  validPayload = compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: builderConfig, verseId: VID });
  assert.equal(validPayload.id, VID);
  assert.equal(validPayload.previewMode, false);
  assert.ok(validPayload.manifest && typeof validPayload.manifest === "object");
  assert.ok(validPayload.routes && typeof validPayload.routes === "object");
  assert.ok(!("valid" in validPayload && "payload" in validPayload), "must not be the wrapper");
});

ok("missing numeric verseId is rejected", () => {
  throwsCode(() => compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: builderConfig, verseId: null }), "projection_missing_numeric_id");
  throwsCode(() => compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: builderConfig, verseId: "v#slug" }), "projection_missing_numeric_id");
});

ok("invalid compiler input is rejected (projection_compile_invalid)", () => {
  throwsCode(() => compilePersistedProjection({ templateKey: "aesthetic_club", compilerInput: { not: "a real config" }, verseId: VID }), "projection_compile_invalid");
  throwsCode(() => compilePersistedProjection({ templateKey: "unknown_template", compilerInput: builderConfig, verseId: VID }), "projection_compile_invalid");
});

console.log("validatePersistedPayload — rejects every incident facet");

ok("rejects the compiler RESULT WRAPPER", () => {
  throwsCode(() => validatePersistedPayload({ valid: true, warnings: [], payload: validPayload }, VID), "projection_is_wrapper");
});
ok("rejects previewMode=true", () => {
  throwsCode(() => validatePersistedPayload({ ...validPayload, previewMode: true }, VID), "projection_preview_mode");
});
ok("rejects a slug/opaque id (id != numeric verse id)", () => {
  throwsCode(() => validatePersistedPayload({ ...validPayload, id: "some-slug" }, VID), "projection_id_mismatch");
  throwsCode(() => validatePersistedPayload({ ...validPayload, id: VID + 1 }, VID), "projection_id_mismatch");
});
ok("rejects a missing top-level manifest", () => {
  const p = { ...validPayload }; delete p.manifest;
  throwsCode(() => validatePersistedPayload(p, VID), "projection_missing_manifest");
});
ok("rejects a missing top-level routes", () => {
  const p = { ...validPayload }; delete p.routes;
  throwsCode(() => validatePersistedPayload(p, VID), "projection_missing_routes");
});
ok("accepts the correct persisted payload", () => {
  const out = validatePersistedPayload(validPayload, VID);
  assert.equal(out, validPayload);
});

console.log("classifyStoredProjection — non-throwing audit classification");

ok("classifies the incident wrapper shape", () => {
  const c = classifyStoredProjection({ valid: true, warnings: [], payload: { id: "slug", previewMode: true } }, VID);
  assert.equal(c.present, true);
  assert.equal(c.valid, false);
  assert.equal(c.wrapper, true);
  assert.equal(c.shape, "wrapper");
});
ok("classifies a valid runtime payload", () => {
  const c = classifyStoredProjection(validPayload, VID);
  assert.equal(c.valid, true);
  assert.equal(c.shape, "runtime");
  assert.equal(c.idNumericMatch, true);
});
ok("classifies absent / non-object", () => {
  assert.equal(classifyStoredProjection(null, VID).present, false);
  assert.equal(classifyStoredProjection([], VID).present, false);
});

console.log(`\nRuntime projection boundary contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
