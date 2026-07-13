// =====================================================================
// Variant Layer — Phase 3 — Writer cutover routing contract (offline)
// =====================================================================
// Proves the authority-aware routing decisions for W-1/W-2/W-3 (D-016).
// Run: node backend-logic/tests/variantLayerWriterCutoverContract.mjs

import assert from "node:assert/strict";
import {
  routeAdminPatch, classifyAdminPatchMutation, routeCreation, routeRecipeMigration,
  WRITER_ROUTE, PINNED_LEGACY_RECOVERY_REASON,
} from "../verseArch/configCore/writerCutover.js";

let passed = 0, failed = 0;
function ok(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

console.log("W-1 admin config PATCH routing");
ok("canonical -> Config Core", () => assert.equal(routeAdminPatch({ authority: "canonical" }), WRITER_ROUTE.CONFIG_CORE));
ok("eligible legacy -> legacy (unchanged)", () => assert.equal(routeAdminPatch({ authority: "legacy" }), WRITER_ROUTE.LEGACY));
ok("pinned legacy -> pinned compatibility lane", () => assert.equal(routeAdminPatch({ authority: "legacy", isPinnedLegacy: true }), WRITER_ROUTE.LEGACY_PINNED));
ok("predefined -> predefined isolation", () => assert.equal(routeAdminPatch({ isPredefined: true }), WRITER_ROUTE.LEGACY_PREDEFINED));

console.log("Admin patch mutation classification");
ok("design change -> instant/none", () => assert.deepEqual(classifyAdminPatchMutation({ designProfile: { accent: "b" } }), { mutationClass: "instant", sideEffectClass: "none" }));
ok("behaviorOverrides -> transactional", () => assert.deepEqual(classifyAdminPatchMutation({ behaviorOverrides: {} }), { mutationClass: "transactional", sideEffectClass: "compensable" }));
ok("identity change -> migration", () => assert.deepEqual(classifyAdminPatchMutation({ recipe: "reader" }), { mutationClass: "migration", sideEffectClass: "compensable" }));

console.log("W-2 creation routing");
ok("flag off -> legacy (new verses are legacy until flip)", () => assert.equal(routeCreation({ authorityAwareEnabled: false, hasRecipeIdentity: true }), WRITER_ROUTE.LEGACY));
ok("flag on + recipe identity -> canonical init", () => assert.equal(routeCreation({ authorityAwareEnabled: true, hasRecipeIdentity: true }), WRITER_ROUTE.CONFIG_CORE_INIT));
ok("flag on + no recipe identity -> legacy (never guessed)", () => assert.equal(routeCreation({ authorityAwareEnabled: true, hasRecipeIdentity: false }), WRITER_ROUTE.LEGACY));

console.log("W-3 recipe migration routing");
ok("canonical -> Config Core migration class", () => assert.equal(routeRecipeMigration({ authority: "canonical" }), WRITER_ROUTE.CONFIG_CORE_MIGRATION));
ok("eligible legacy -> legacy (unchanged)", () => assert.equal(routeRecipeMigration({ authority: "legacy" }), WRITER_ROUTE.LEGACY));
ok("pinned legacy -> reject with recovery-required", () => {
  assert.equal(routeRecipeMigration({ authority: "legacy", isPinnedLegacy: true }), WRITER_ROUTE.REJECT_PINNED_RECOVERY);
  assert.equal(PINNED_LEGACY_RECOVERY_REASON, "pinned_legacy_recovery_required");
});
ok("predefined -> isolation (separate behavior)", () => assert.equal(routeRecipeMigration({ isPredefined: true }), WRITER_ROUTE.LEGACY_PREDEFINED));

console.log(`\nWriter cutover contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
