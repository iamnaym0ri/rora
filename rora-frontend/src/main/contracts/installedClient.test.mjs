import test from "node:test";
import assert from "node:assert/strict";
import { recipeCompatibilityForBuild, SUPPORTED_RECIPE_FAMILIES, RECIPE_STATE } from "./installedClient.js";

test("the web build declares nothing and supports everything", () => {
  for (const key of ["editorial_journal.reader", "discovery_loop.signal_room", "totally_new.recipe", "", null]) {
    const verdict = recipeCompatibilityForBuild(key, { declared: false });
    assert.equal(verdict.supported, true, String(key));
    assert.equal(verdict.state, RECIPE_STATE.SUPPORTED);
    assert.equal(verdict.mutationsAllowed, true);
  }
});

test("a bundled build supports exactly the families it shipped, by family or exact key", () => {
  for (const family of SUPPORTED_RECIPE_FAMILIES) {
    assert.equal(recipeCompatibilityForBuild(`${family}.anything`, { declared: true }).supported, true, family);
    assert.equal(recipeCompatibilityForBuild(family, { declared: true }).supported, true, family);
  }
  const verdict = recipeCompatibilityForBuild("totally_new.recipe", { declared: true });
  assert.equal(verdict.supported, false);
  assert.equal(verdict.state, RECIPE_STATE.UPDATE_REQUIRED);
  assert.equal(verdict.mutationsAllowed, false);
  assert.equal(verdict.recipeKey, "totally_new.recipe", "the real recipe id is kept, never coerced");
});

test("a Verse with no recipe key (predefined, legacy) is always supported", () => {
  assert.equal(recipeCompatibilityForBuild("", { declared: true }).supported, true);
  assert.equal(recipeCompatibilityForBuild(undefined, { declared: true }).supported, true);
});

test("a server verdict wins over the build's own reading, and never widens mutations", () => {
  const refused = recipeCompatibilityForBuild("editorial_journal.reader", {
    declared: true,
    serverVerdict: { supported: false, mutationsAllowed: false, state: "update_required" },
  });
  assert.equal(refused.supported, false);
  assert.equal(refused.source, "server");
  const allowed = recipeCompatibilityForBuild("totally_new.recipe", {
    declared: true,
    serverVerdict: { supported: true, mutationsAllowed: true },
  });
  assert.equal(allowed.supported, true);
  // A malformed verdict is ignored rather than trusted.
  assert.equal(recipeCompatibilityForBuild("totally_new.recipe", { declared: true, serverVerdict: { supported: "yes" } }).supported, false);
});
