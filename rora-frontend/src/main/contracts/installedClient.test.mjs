import test from "node:test";
import assert from "node:assert/strict";
import {
  buildInstalledClientHeader, recipeCompatibilityForBuild, SUPPORTED_RECIPE_FAMILIES, SUPPORTED_RECIPE_KEYS, RECIPE_STATE,
} from "./installedClient.js";
import { parseInstalledClient, supportsRecipe } from "../../../../backend-logic/roraArch/contracts/installedClient.js";

// What the template compiler stores as `manifest.recipe.key` for the three
// recipes this bundle renders (compiler.cjs `recipe: 'reader' | 'showcase_wall'
// | 'channel_hub'`), and for the creation-retired ones it does not declare.
const STORED_ACTIVE = ["reader", "showcase_wall", "channel_hub"];
const STORED_RETIRED = ["collection_atlas", "discovery_loop", "hearth", "open_hours"];

test("the keys Reader, Showcase and Channel Hub Verses are stored with are supported by the app", () => {
  for (const key of STORED_ACTIVE) {
    const verdict = recipeCompatibilityForBuild(key, { declared: true });
    assert.equal(verdict.supported, true, key);
    assert.equal(verdict.mutationsAllowed, true, key);
    // Negative control: the families alone never matched these keys (no dot,
    // no family name), which put every such Verse at "Update needed" (8B).
    assert.equal(SUPPORTED_RECIPE_FAMILIES.includes(key) || key.includes("."), false, key);
  }
  assert.deepEqual([...SUPPORTED_RECIPE_KEYS], STORED_ACTIVE);
});

test("creation-retired recipes stay unsupported in the app", () => {
  for (const key of STORED_RETIRED) {
    assert.equal(recipeCompatibilityForBuild(key, { declared: true }).state, RECIPE_STATE.UPDATE_REQUIRED, key);
  }
});

test("the header this build sends is read by the server's own parser to the same verdicts", () => {
  const header = buildInstalledClientHeader({ platform: "android", appVersion: "1.0.0", build: "2" });
  assert.ok(header.length <= 512);
  const client = parseInstalledClient(header);
  assert.equal(client.declared, true);
  for (const key of STORED_ACTIVE) assert.equal(supportsRecipe(client, key), true, key);
  for (const family of SUPPORTED_RECIPE_FAMILIES) assert.equal(supportsRecipe(client, `${family}.anything`), true, family);
  for (const key of STORED_RETIRED) assert.equal(supportsRecipe(client, key), false, key);
  // Negative control: the header as it was (families only) refused all three.
  const before = parseInstalledClient(`platform=android; app=1.0.0+2; contract=1; caps=${SUPPORTED_RECIPE_FAMILIES.join(",")}`);
  for (const key of STORED_ACTIVE) assert.equal(supportsRecipe(before, key), false, key);
});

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
