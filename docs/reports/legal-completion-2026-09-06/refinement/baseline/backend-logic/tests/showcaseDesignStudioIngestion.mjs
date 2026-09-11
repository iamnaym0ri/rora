#!/usr/bin/env node

// End-to-end Showcase ingestion through the existing generic Studio and Config
// Core seams. This is entirely in-memory: no database, live Verse or transport.
import assert from "node:assert/strict";

import { makeDesignStudioService } from "../verseArch/designStudio/designStudioService.js";
import { makeDesignStudioRollbackValidator } from "../verseArch/designStudio/designStudioRollbackValidator.js";
import { encodePresentationConfigRegion } from "../verseArch/designStudio/presentationConfigRegion.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";
import { testingDesignStudioBindingDescriptor } from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import {
  SHOWCASE_CONTRACT_HASH,
  showcaseContractInput,
} from "../verseArch/designStudio/core/recipes/showcase/showcaseShapeContract.mjs";
import { createProductionRegistryCatalogProjection } from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import { isNamedPresetEligible } from "../verseArch/designStudio/core/logic/namedPresetSchema.mjs";
import { expandNamedPreset } from "../../rora-frontend/src/designStudio/core/presetExpansion.mjs";
import { createDesignControlRegistry } from "../../rora-frontend/src/designStudio/registries/controlRegistry.js";
import { createDesignPreviewRegistry } from "../../rora-frontend/src/designStudio/registries/previewRegistry.js";
import { createProductionPreviewLoaderMap } from "../../rora-frontend/src/designStudio/registries/studioPreviewLoaders.js";
import { studioRecipeVocabulary } from "../../rora-frontend/src/designStudio/registries/studioRecipeCopy.js";
import { materializeContract } from "../../rora-frontend/src/designStudio/state/designStudioMaterializer.js";

const contract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(showcaseContractInput().identity);
assert.ok(contract);
const binding = shapeContractBinding(contract);
const descriptor = testingDesignStudioBindingDescriptor(contract);

function baseConfig() {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: "gallery_showcase",
      recipeKey: "showcase_wall",
      recipeVersion: "1",
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "showcase.wall", version: "1" },
  };
}

function boundInstance(overrides = {}) {
  return {
    id: "showcase-design-studio-test",
    status: "active",
    archetype_key: "gallery_showcase",
    recipe_key: "showcase_wall",
    recipe_version: "1",
    runtime_flags: { designStudio: descriptor },
    ...overrides,
  };
}

function harness({ instance = boundInstance(), config, owner } = {}) {
  const state = {
    writes: [],
    config: config || { config_authority: "canonical", config_revision: 9, config: baseConfig() },
  };
  const model = {
    async readVerseOwnership() {
      return owner || { exists: true, isPredefined: false, ownerUserId: 17 };
    },
    async readActiveMembership() { return { status: "active", role: "owner" }; },
    async readActiveRecipeInstance() { return instance; },
    async readVerseConfigFull() { return state.config; },
    async readVerseConfigRevision(_verseId, revision) {
      return revision === state.config.config_revision ? { after_config: state.config.config } : null;
    },
    async readVerseBuilderState() { return { templateKey: "showcase_wall", payloadVersion: 1 }; },
    async readResourceById() { return null; },
    async readResourcesByIds() { return []; },
  };
  const configCoreService = {
    async applyMutation(input) {
      state.writes.push(input);
      return { revision: state.config.config_revision + 1, replayed: false, effectiveHash: "c".repeat(64) };
    },
  };
  const service = makeDesignStudioService({
    model,
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    configCoreService,
    compileProjection: () => ({ id: 1, layout: {}, features: [] }),
  });
  return { service, state };
}

function set(surfaceKey, propertyKey, value) {
  return { operation: "set", scope: { kind: "verse", surfaceKey }, propertyKey, value };
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

test("generic Bootstrap materializes exactly the Showcase map", async () => {
  const { service } = harness();
  const bootstrap = await service.bootstrap({ verseId: 51, actorUserId: 17 });
  assert.equal(bootstrap.binding.contractHash, SHOWCASE_CONTRACT_HASH);
  assert.equal(bootstrap.contract.identity.recipeKey, "showcase_wall");
  assert.equal(bootstrap.contract.presentation.surfaceOrder.length, 15);

  const catalog = createProductionRegistryCatalogProjection();
  const loaderMap = createProductionPreviewLoaderMap();
  const materialized = materializeContract({
    contract: bootstrap.contract,
    controlRegistry: createDesignControlRegistry({
      catalogProjection: catalog,
      loaderMap: { get: () => null },
      eligibility: "production",
    }),
    previewRegistry: createDesignPreviewRegistry({
      catalogProjection: catalog,
      loaderMap,
      eligibility: "production",
    }),
    targetAuthority: { listTargets: () => [] },
    eligibility: "production",
  });
  assert.equal(materialized.state, "valid");
  assert.equal(materialized.sections.length, 15);
  assert.equal(materialized.totalProperties, 13);
  assert.equal(materialized.presets.length, 8);
  assert.equal(materialized.sections.every((section) => section.previewSupported), true);
  assert.equal(materialized.sections.every((section) => section.declaredScopeIds.join() === "verse"), true);
  assert.deepEqual(loaderMap.invocations(), []);
});

test("recipe copy, fonts and curated colour shortcuts are complete", () => {
  const vocabulary = studioRecipeVocabulary("showcase_wall");
  assert.equal(vocabulary.colorSwatches.length, 12);
  for (const surface of contract.presentation.surfaces) {
    assert.ok(vocabulary.dictionary[`surface.${surface.surfaceKey}`], surface.surfaceKey);
    for (const property of surface.properties) {
      assert.ok(vocabulary.dictionary[property.labelKey], property.labelKey);
      if (property.valueSchema.kind === "fontFamily") {
        for (const key of property.valueSchema.values) assert.ok(vocabulary.fontStacks[key], key);
      }
    }
  }
  for (const preset of contract.presentation.namedPresets) {
    assert.ok(vocabulary.dictionary[preset.labelKey], preset.labelKey);
    assert.ok(vocabulary.dictionary[preset.descriptionKey], preset.descriptionKey);
  }
});

test("all eight presets expand and dry-run with zero writes", async () => {
  for (const preset of contract.presentation.namedPresets) {
    const expansion = expandNamedPreset({
      contract,
      presetKey: preset.presetKey,
      target: { authorityValidated: true, scopeKind: "verse" },
      parseLocalDraft: parseLocalPresentationDraft,
      eligibility: "production",
      expectedBinding: binding,
      isPresetEligible: isNamedPresetEligible,
    });
    assert.equal(expansion.ok, true, preset.presetKey);
    assert.equal(expansion.operations.length, 13, preset.presetKey);
    const { service, state } = harness();
    const result = await service.dryRun({
      verseId: 51,
      actorUserId: 17,
      binding,
      expectedRevision: 9,
      operations: expansion.operations,
    });
    assert.equal(result.status, "ready", `${preset.presetKey}: ${JSON.stringify(result.diagnostics)}`);
    assert.equal(result.blocking, false, preset.presetKey);
    assert.deepEqual(state.writes, [], preset.presetKey);
  }
});

test("a real title/background collision blocks before Config Core", async () => {
  const { service, state } = harness();
  const result = await service.dryRun({
    verseId: 51,
    actorUserId: 17,
    binding,
    expectedRevision: 9,
    operations: [set("verse_identity", "verseTitleColor", "#0D0D10")],
  });
  assert.equal(result.status, "blocked");
  assert.ok(result.diagnostics.some((entry) => entry.code === "contrast_failure"));
  assert.deepEqual(state.writes, []);
});

test("confirmed Apply is one generic Config Core CAS mutation", async () => {
  const { service, state } = harness();
  const result = await service.apply({
    verseId: 51,
    actorUserId: 17,
    binding,
    expectedRevision: 9,
    operations: [
      set("wall_canvas", "wallBackground", "#091225"),
      set("verse_identity", "verseTitleColor", "#F2F6FF"),
    ],
    idempotencyKey: "5e4d3c2b-1a09-4786-9123-aabbccddeeff",
  });
  assert.equal(result.status, "accepted");
  assert.equal(result.configRevision, 10);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0].expectedRevision, 9);
  assert.deepEqual(state.writes[0].touchedPaths, ["/presentationOverrides"]);
  assert.equal(state.writes[0].impactMetadata.binding.contractHash, SHOWCASE_CONTRACT_HASH);
});

test("reload projects applied values and every untouched base surface", async () => {
  const applied = harness();
  await applied.service.apply({
    verseId: 51,
    actorUserId: 17,
    binding,
    expectedRevision: 9,
    operations: [
      set("home_rail", "railBackground", "#14251C"),
      set("rail_sections", "sectionBackground", "#1C3527"),
      set("rail_sections", "sectionTitleColor", "#EDF6EE"),
    ],
    idempotencyKey: "5e4d3c2b-1a09-4786-9123-aabbccddee00",
  });
  const reloaded = harness({
    config: {
      config_authority: "canonical",
      config_revision: 10,
      config: applied.state.writes[0].afterConfig,
    },
  });
  const presentation = await reloaded.service.runtimePresentation({ verseId: 51 });
  assert.ok(presentation);
  assert.equal(presentation.binding.contractHash, SHOWCASE_CONTRACT_HASH);
  assert.equal(Object.keys(presentation.surfaces).length, 15);
  assert.equal(presentation.surfaces.home_rail.railBackground, "#14251C");
  assert.equal(presentation.surfaces.rail_sections.sectionBackground, "#1C3527");
  assert.equal(presentation.surfaces.wall_canvas.wallBackground, "#0D0D10");
  assert.deepEqual(presentation.surfaces.composition, {});
});

test("rollback revalidates a Showcase base document under the frozen contract", async () => {
  const validate = makeDesignStudioRollbackValidator({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    model: {
      async readActiveRecipeInstance() { return boundInstance(); },
      async readActiveMembership() { return { status: "active", role: "owner" }; },
      async readResourceById() { return null; },
      async readResourcesByIds() { return []; },
    },
  });
  const safe = {
    ...baseConfig(),
    presentationOverrides: encodePresentationConfigRegion(createEmptyPresentationOverrides(contract)),
  };
  const result = await validate({
    verseId: 51,
    actorUserId: 17,
    targetConfig: safe,
    currentConfig: safe,
  });
  assert.equal(result.concern, "design_studio.presentation");
});

test("unbound, inactive and predefined lanes expose no Studio authority", async () => {
  const unbound = harness({ instance: boundInstance({ runtime_flags: {} }) });
  assert.equal(await unbound.service.commandDescriptor({ verseId: 51, actorUserId: 17 }), null);
  assert.equal(await unbound.service.runtimePresentation({ verseId: 51 }), null);
  const inactive = harness({ instance: boundInstance({ status: "inactive" }) });
  assert.equal(await inactive.service.commandDescriptor({ verseId: 51, actorUserId: 17 }), null);
  const predefined = harness({ owner: { exists: true, isPredefined: true, ownerUserId: 17 } });
  assert.equal(await predefined.service.commandDescriptor({ verseId: 51, actorUserId: 17 }), null);
});

let failed = 0;
process.stdout.write("Showcase Design Studio generic ingestion\n");
for (const { name, fn } of tests) {
  try {
    await fn();
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n    ${error?.stack || error}\n`);
  }
}
process.stdout.write(`\n${tests.length - failed}/${tests.length} passed\n`);
if (failed) process.exitCode = 1;
