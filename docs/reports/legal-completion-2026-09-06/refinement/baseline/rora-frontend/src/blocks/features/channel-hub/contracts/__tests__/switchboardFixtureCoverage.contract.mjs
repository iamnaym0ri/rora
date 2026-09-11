#!/usr/bin/env node
// R1B — vocabulary/scene/viewport/design-spec coverage completeness.

import assert from "node:assert/strict";

import { HUB_FIXTURE_VOCABULARY, validateHubFixtureDescriptor } from "../fixtureVocabulary.js";
import { buildSceneCatalog, RAW_SCENE_SPECS } from "../fixtures/switchboardScenes.js";
import {
  axisCoverageDescriptors,
  REQUIRED_CANONICAL_SCENES,
  REQUIRED_VIEWPORTS,
  DESIGN_SPEC_TRACE,
  VISUAL_ACCEPTANCE_RULES,
  CONTROL_TRUTH_LEDGER,
  CONTROL_TRUTH_CLASS,
  RESPONSIVE_MATRIX,
} from "../fixtures/acceptanceMatrix.js";

let pass = 0;
let fail = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

const catalog = buildSceneCatalog();
const catalogIds = new Set(catalog.map((scene) => scene.id));

console.log("Channel Hub R1B — coverage completeness");

await test("axis-coverage descriptors alone cover every vocabulary value and are valid", () => {
  const descriptors = axisCoverageDescriptors();
  for (const descriptor of descriptors) {
    assert.equal(validateHubFixtureDescriptor(descriptor).ok, true, JSON.stringify(descriptor));
  }
  for (const [axis, values] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    const covered = new Set(descriptors.map((d) => d[axis]));
    for (const value of values) assert.ok(covered.has(value), `axis ${axis} missing ${value}`);
  }
});

await test("scene descriptors ∪ axis descriptors cover every vocabulary value", () => {
  const all = [...RAW_SCENE_SPECS.map((s) => s.descriptor), ...axisCoverageDescriptors()];
  for (const [axis, values] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    const covered = new Set(all.map((d) => d[axis]));
    for (const value of values) assert.ok(covered.has(value), `axis ${axis} missing ${value}`);
  }
});

await test("scene descriptors alone cover every vocabulary value at least once", () => {
  const sceneDescriptors = RAW_SCENE_SPECS.map((s) => s.descriptor);
  for (const [axis, values] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    const covered = new Set(sceneDescriptors.map((d) => d[axis]));
    for (const value of values) assert.ok(covered.has(value), `scene axis ${axis} missing ${value}`);
  }
});

await test("every required canonical scene (§8) exists in the catalog", () => {
  for (const id of REQUIRED_CANONICAL_SCENES) {
    assert.ok(catalogIds.has(id), `missing canonical scene ${id}`);
  }
});

await test("every required viewport (§10) is represented as a scene and a descriptor value", () => {
  const sceneViewports = new Set(catalog.flatMap((scene) => scene.viewports));
  const descriptorResponsive = new Set(catalog.map((scene) => scene.descriptor.responsive));
  for (const viewport of REQUIRED_VIEWPORTS) {
    assert.ok(sceneViewports.has(viewport), `no scene at viewport ${viewport}`);
    assert.ok(descriptorResponsive.has(viewport), `no descriptor.responsive ${viewport}`);
    assert.ok(RESPONSIVE_MATRIX[viewport], `no responsive matrix entry ${viewport}`);
  }
});

await test("every design-spec section maps to ≥1 acceptance rule and ≥1 existing scene", () => {
  const ruleIds = new Set(VISUAL_ACCEPTANCE_RULES.map((r) => r.id));
  for (const entry of DESIGN_SPEC_TRACE) {
    assert.ok(entry.rules.length >= 1, `${entry.section} has no rule`);
    for (const rule of entry.rules) assert.ok(ruleIds.has(rule), `${entry.section} unknown rule ${rule}`);
    assert.ok(entry.scenes.length >= 1, `${entry.section} has no scene`);
    for (const sceneId of entry.scenes) assert.ok(catalogIds.has(sceneId), `${entry.section} unknown scene ${sceneId}`);
  }
});

await test("every control-truth ledger row uses a valid classification", () => {
  const classes = new Set(Object.values(CONTROL_TRUTH_CLASS));
  const required = [
    "select/open channel", "send message", "retry", "mark read", "pin / reference",
    "open People / member profile", "presence display", "open/attach Resource",
    "search / navigation (Command)", "invite", "report / moderate",
    "create/edit/archive channel", "access request", "access approval (unsupported)",
    "owner setup", "visual edit / identity media", "universal Command", "Exit Verse",
    "active dock", "reactions", "slow mode", "mute", "roles / capabilities", "notices / inbox",
  ];
  const present = new Set(CONTROL_TRUTH_LEDGER.map((row) => row.control));
  for (const row of CONTROL_TRUTH_LEDGER) assert.ok(classes.has(row.class), `bad class ${row.control}`);
  for (const control of required) assert.ok(present.has(control), `missing control ${control}`);
});

await test("each R2 adapter family has a positive fixture and an omission/denial-safe fixture", () => {
  const families = ["wall", "stage", "material", "references"];
  for (const family of families) {
    const positive = catalog.some((scene) => scene.adapters[family]);
    assert.ok(positive, `no positive ${family} fixture`);
  }
  // People/presence/command exist in both frontend and backend shapes.
  assert.ok(catalog.some((s) => s.adapters.peopleFrontend) && catalog.some((s) => s.adapters.peopleBackend), "people both shapes");
  assert.ok(catalog.some((s) => s.adapters.presenceFrontend) && catalog.some((s) => s.adapters.presenceBackend), "presence both shapes");
  assert.ok(catalog.some((s) => s.adapters.commandFrontend) && catalog.some((s) => s.adapters.commandBackend), "command both shapes");
  // Omission/denial-safe: a wall with a content-free locked node.
  const outsider = catalog.find((scene) => scene.id === "SB-POLICY-PRIVATE-OUTSIDER");
  const locked = outsider.adapters.wall.rooms.flatMap((r) => r.channels).filter((c) => c.access === "locked");
  assert.ok(locked.length >= 1, "no locked placeholder present");
});

await test("People separates membership from active presence", () => {
  const scene = catalog.find((s) => s.id === "SB-CTX-PEOPLE");
  // Backend shape: membership list separate from activePresence.
  assert.ok(scene.adapters.peopleBackend.membership.members.length >= 1);
  assert.ok(scene.adapters.peopleBackend.activePresence.activeCount >= 0);
  assert.notEqual(scene.adapters.peopleBackend.membership.count, undefined);
  // Frontend shape: each member carries membershipState AND presenceState.
  for (const m of scene.adapters.peopleFrontend.members) {
    assert.ok("membershipState" in m && "presenceState" in m);
  }
});

await test("Material and Reference remain distinct concepts", () => {
  const scene = catalog.find((s) => s.id === "SB-CTX-REFERENCE");
  assert.ok(scene.adapters.references && scene.adapters.material);
  assert.notEqual(scene.adapters.references.kind, scene.adapters.material.kind);
  // References carry a `kind` enum (message/resource/rule/policy) distinct from a resource item.
  assert.ok(scene.adapters.references.references.every((r) => ["message", "resource", "rule", "policy"].includes(r.kind)));
});

await test("all active Channel Hub presentation inputs resolve to the canonical key", () => {
  for (const id of [
    "SB-PRES-NO-METADATA",
    "SB-PRES-UNKNOWN-METADATA",
    "SB-PRES-OBSOLETE-ENV",
    "SB-PRES-CANONICAL",
  ]) {
    assert.equal(
      catalog.find((scene) => scene.id === id)?.presentation.expectedKey,
      "channel_hub_switchboard_v2",
      id,
    );
  }
});

await test("deferred R7 dock scene is reference-only, never a runtime adapter fixture", () => {
  const dock = catalog.find((s) => s.id === "SB-DEFERRED-R7-DOCK-REFERENCE");
  assert.equal(dock.reference, true);
  assert.equal(Object.keys(dock.adapters).length, 0, "deferred dock must not build runtime adapters");
  assert.ok(dock.dockReference);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
