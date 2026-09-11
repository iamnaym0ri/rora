#!/usr/bin/env node

// Variant Layer — Design Studio DS-R5 — real-contract ingestion, end to end.
//
// The real test is not that the contract parses; it is that the shipped DS-R4
// authority boundary and the shipped DS-R3 Studio materializer consume the REAL
// frozen contract correctly.
//
// Everything below runs against an ISOLATED, test-owned exact binding and a
// fake model/Config Core. It touches no database, stamps nothing, and mutates
// no production data.

import assert from "node:assert/strict";

import { makeDesignStudioService } from "../verseArch/designStudio/designStudioService.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "../verseArch/designStudio/productionContractRegistry.js";
import {
  makeDesignStudioRollbackValidator,
} from "../verseArch/designStudio/designStudioRollbackValidator.js";
import {
  encodePresentationConfigRegion,
} from "../verseArch/designStudio/presentationConfigRegion.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import { testingDesignStudioBindingDescriptor } from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import { parseShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import {
  expandNamedPreset,
} from "../../rora-frontend/src/designStudio/core/presetExpansion.mjs";
import {
  isNamedPresetEligible,
} from "../verseArch/designStudio/core/logic/namedPresetSchema.mjs";
import {
  createDesignStudioRegistryAuthorities,
} from "../verseArch/designStudio/core/logic/registryAuthorities.mjs";
import {
  createProductionRegistryCatalogProjection,
} from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  createDesignControlRegistry,
} from "../../rora-frontend/src/designStudio/registries/controlRegistry.js";
import {
  createDesignPreviewRegistry,
} from "../../rora-frontend/src/designStudio/registries/previewRegistry.js";
import {
  createProductionPreviewLoaderMap,
} from "../../rora-frontend/src/designStudio/registries/studioPreviewLoaders.js";
import {
  studioRecipeVocabulary,
} from "../../rora-frontend/src/designStudio/registries/studioRecipeCopy.js";
import {
  materializeContract,
  propertyAppliesInSelectedFrame,
  selectedPresentationClass,
} from "../../rora-frontend/src/designStudio/state/designStudioMaterializer.js";
import {
  CHANNEL_HUB_AUTHORITIES,
  CHANNEL_HUB_CONTRACT_HASH,
  channelHubContractInput,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";

let passed = 0;
let failed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

process.stdout.write("Design Studio DS-R5 — real-contract ingestion\n");

const contract = parseShapeContract(channelHubContractInput(), CHANNEL_HUB_AUTHORITIES);
const binding = shapeContractBinding(contract);
const persistedDescriptor = testingDesignStudioBindingDescriptor(contract);

// ── Isolated exact binding ──────────────────────────────────────────────────

function baseConfig() {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: "1",
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "channelHub.switchboard", version: "2" },
  };
}

function boundInstance(overrides = {}) {
  return {
    id: "ri-dsr5-test",
    status: "active",
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    recipe_version: "1",
    runtime_flags: { designStudio: persistedDescriptor },
    ...overrides,
  };
}

function harness({ instance = boundInstance(), config = null, owner, membership } = {}) {
  const state = {
    coreCalls: [],
    config: config || { config_authority: "canonical", config_revision: 4, config: baseConfig() },
  };
  const model = {
    async readVerseOwnership() {
      return owner || { exists: true, isPredefined: false, ownerUserId: 7 };
    },
    async readActiveMembership() {
      return membership === undefined ? { status: "active", role: "owner" } : membership;
    },
    async readActiveRecipeInstance() { return instance; },
    async readVerseConfigFull() { return state.config; },
    async readVerseConfigRevision(_id, revision) {
      return revision === state.config.config_revision
        ? { after_config: state.config.config }
        : null;
    },
    async readVerseBuilderState() { return { templateKey: "channel_hub", payloadVersion: 9 }; },
    async readResourceById() { return null; },
    async readResourcesByIds() { return []; },
  };
  const core = {
    async applyMutation(input) {
      state.coreCalls.push(input);
      return { revision: state.config.config_revision + 1, replayed: false, effectiveHash: "b".repeat(64) };
    },
  };
  const service = makeDesignStudioService({
    model,
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    configCoreService: core,
    compileProjection: () => ({ id: 91, layout: {}, features: [] }),
  });
  return { state, service };
}

function setOperation(surfaceKey, propertyKey, value) {
  return { operation: "set", scope: { kind: "verse", surfaceKey }, propertyKey, value };
}

// ── Command + Bootstrap ─────────────────────────────────────────────────────

await test("an exact owner-bound instance exposes exactly one Design Studio launcher", async () => {
  const { service } = harness();
  const descriptor = await service.commandDescriptor({ verseId: 42, actorUserId: 7 });
  assert.ok(descriptor);
  assert.equal(descriptor.owner, "design_studio");
  assert.equal(descriptor.intent.type, "OPEN_DESIGN_STUDIO");
  assert.equal(descriptor.binding.contractHash, CHANNEL_HUB_CONTRACT_HASH);
});

await test("an unbound, non-owner, spoofed-role or inactive lane receives no launcher", async () => {
  const unbound = harness({ instance: boundInstance({ runtime_flags: {} }) });
  assert.equal(await unbound.service.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);

  const nonOwner = harness();
  assert.equal(await nonOwner.service.commandDescriptor({ verseId: 42, actorUserId: 999 }), null);

  const spoofed = harness({ membership: { status: "active", role: "OWNER-ish" } });
  assert.equal(await spoofed.service.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);

  const predefined = harness({ owner: { exists: true, isPredefined: true, ownerUserId: 7 } });
  assert.equal(await predefined.service.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);

  const inactive = harness({ instance: boundInstance({ status: "inactive" }) });
  assert.equal(await inactive.service.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);

  const wrongHash = harness({
    instance: boundInstance({
      runtime_flags: {
        designStudio: {
          ...structuredClone(persistedDescriptor),
          shapeContractBinding: {
            ...persistedDescriptor.shapeContractBinding,
            contractHash: `sha256:${"9".repeat(64)}`,
          },
        },
      },
    }),
  });
  assert.equal(await wrongHash.service.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);
});

await test("Bootstrap returns the exact frozen binding and the ordered real surfaces", async () => {
  const { service } = harness();
  const bootstrap = await service.bootstrap({ verseId: 42, actorUserId: 7 });
  assert.equal(bootstrap.version, "design_studio_bootstrap_v1");
  assert.equal(bootstrap.status, "available");
  assert.equal(bootstrap.binding.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(bootstrap.contract.identity.recipeKey, "channel_hub");
  assert.deepEqual([...bootstrap.contract.presentation.surfaceOrder], [
    "verse_shell", "domain_mast", "floor", "channel_node",
    "stage", "composer", "context_pane", "profile_overlay",
  ]);
  assert.equal(bootstrap.registryCompatibility.controlRegistryVersion, "1");
  assert.equal(bootstrap.registryCompatibility.previewRegistryVersion, "1");
});

// ── Studio materialization ──────────────────────────────────────────────────

const catalog = createProductionRegistryCatalogProjection();
const controlRegistry = createDesignControlRegistry({
  catalogProjection: catalog,
  loaderMap: { get: () => null },
  eligibility: "production",
});
const previewRegistry = createDesignPreviewRegistry({
  catalogProjection: catalog,
  loaderMap: createProductionPreviewLoaderMap(),
  eligibility: "production",
});
const materialized = materializeContract({
  contract,
  controlRegistry,
  previewRegistry,
  targetAuthority: { listTargets: () => [] },
  eligibility: "production",
});

await test("the Studio lists only contract-declared surfaces, in reviewed order", () => {
  assert.equal(materialized.state, "valid");
  assert.deepEqual(materialized.sections.map((section) => section.surfaceKey), [
    "verse_shell", "domain_mast", "floor", "channel_node",
    "stage", "composer", "context_pane", "profile_overlay",
  ]);
  assert.equal(materialized.totalProperties, 14);
});

await test("every property selects the correct existing control and every control is available", () => {
  const expected = new Map([
    ["hubBackground", "paint.surface.v1"],
    ["floorBackground", "paint.surface.v1"],
    ["cardBackground", "paint.surface.v1"],
    ["stageBackground", "paint.surface.v1"],
    ["interfaceFontFamily", "typography.family.v1"],
    ["verseTitleFontFamily", "typography.family.v1"],
    ["channelTitleFontFamily", "typography.family.v1"],
    ["cardTitleFontFamily", "typography.family.v1"],
    ["cardTitleSize", "length.range.v1"],
    ["compactBackground", "color.solid.v1"],
    ["verseTitleColor", "color.solid.v1"],
    ["channelTitleColor", "color.solid.v1"],
    ["cardTitleColor", "color.solid.v1"],
    ["islandBackground", "color.solid.v1"],
  ]);
  let seen = 0;
  for (const section of materialized.sections) {
    for (const property of section.properties) {
      seen += 1;
      assert.equal(property.controlKey, expected.get(property.propertyKey), property.propertyKey);
      assert.equal(property.controlAvailable, true, property.propertyKey);
      assert.equal(property.operationEligible, true, property.propertyKey);
      assert.equal(property.resetCapability, true, property.propertyKey);
      assert.deepEqual(property.diagnostics, [], property.propertyKey);
    }
  }
  assert.equal(seen, 14);
});

await test("every declared surface has a supported real preview", () => {
  for (const section of materialized.sections) {
    assert.equal(section.previewSupported, true, section.surfaceKey);
    assert.match(section.previewKey, /^channelHub\.preview\./, section.surfaceKey);
    assert.match(section.rendererKey, /^channelHub\.renderer\./, section.surfaceKey);
  }
  // The profile overlay is marked as the recipe-owned profile surface.
  assert.equal(
    materialized.sections.find((section) => section.surfaceKey === "profile_overlay")
      .recipeOwnedProfile,
    true,
  );
});

await test("preview construction invokes no loader and every real surface is mapped", () => {
  // Construction is side-effect free: building the registry and the loader map
  // imports no preview chunk. (The chunks themselves are JSX, so the *module*
  // resolution is proven by the frontend build and the bundle gate, not by a
  // bare-Node import here.)
  const loaderMap = createProductionPreviewLoaderMap();
  createDesignPreviewRegistry({ catalogProjection: catalog, loaderMap, eligibility: "production" });
  assert.deepEqual(loaderMap.invocations(), []);

  // Every production-eligible preview the contract references has exactly one
  // literal loader, and asking for one yields one function — one chunk.
  for (const section of materialized.sections) {
    const definition = previewRegistry.get(section.previewKey);
    assert.equal(typeof loaderMap.get(definition.loaderKey), "function", definition.loaderKey);
  }
  assert.equal(
    typeof loaderMap.get("loader.channelHub.compositionPreview.v1"),
    "function",
  );
  // An unmapped key degrades rather than guessing.
  assert.equal(loaderMap.get("loader.channelHub.preview.nope.v1"), null);
  assert.deepEqual(loaderMap.invocations(), []);
});

await test("the Studio understands responsive applicability from contract metadata alone", () => {
  assert.deepEqual(
    materialized.responsiveClasses.map((entry) => entry.classKey),
    ["compact", "wide_desktop"],
  );
  const wide = { surfaceKey: "channel_node", propertyKey: "cardTitleSize" };
  const compactOnly = { surfaceKey: "verse_shell", propertyKey: "compactBackground" };
  const always = { surfaceKey: "context_pane", propertyKey: "islandBackground" };

  for (const frame of ["desktop_1440", "desktop_1280"]) {
    assert.equal(selectedPresentationClass(contract, frame), "wide_desktop", frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, wide, frame), true, frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, compactOnly, frame), false, frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, always, frame), true, frame);
  }
  for (const frame of ["tablet_1024", "tablet_768", "phone_390", "phone_320", "zoom_200"]) {
    assert.equal(selectedPresentationClass(contract, frame), "compact", frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, wide, frame), false, frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, compactOnly, frame), true, frame);
    assert.equal(propertyAppliesInSelectedFrame(contract, always, frame), true, frame);
  }
  // An unsupported frame applies nothing rather than everything.
  assert.equal(propertyAppliesInSelectedFrame(contract, always, "watch_120"), false);
});

await test("the ten real presets are listed in reviewed order and describe safely", () => {
  assert.equal(materialized.hasPresets, true);
  assert.equal(materialized.presets.length, 10);
  for (const preset of materialized.presets) {
    assert.equal(preset.status, "frozen");
    assert.equal(preset.setProperties.length + preset.inheritedProperties.length
      + preset.excludedProperties.length, 14, preset.presetKey);
    assert.deepEqual(preset.allowedScopes, [{ kind: "verse" }]);
  }
});

await test("recipe copy resolves every contract key to reviewed human text", () => {
  const vocabulary = studioRecipeVocabulary(contract.identity.recipeKey);
  for (const section of materialized.sections) {
    assert.ok(vocabulary.dictionary[`surface.${section.surfaceKey}`], section.surfaceKey);
    for (const property of section.properties) {
      assert.ok(vocabulary.dictionary[property.labelKey], property.labelKey);
    }
  }
  for (const preset of materialized.presets) {
    assert.ok(vocabulary.dictionary[preset.labelKey], preset.labelKey);
    assert.ok(vocabulary.dictionary[preset.descriptionKey], preset.descriptionKey);
  }
  // Every font key the contract offers has a real installed stack.
  for (const section of materialized.sections) {
    for (const property of section.properties) {
      if (property.valueSchema.kind !== "fontFamily") continue;
      for (const value of property.valueSchema.values) {
        assert.ok(vocabulary.fontStacks[value], `${property.propertyKey}: ${value}`);
      }
    }
  }
  // An unknown recipe gets empty vocabularies rather than another recipe's.
  assert.deepEqual(studioRecipeVocabulary("hearth").dictionary, {});
});

// ── Preset expansion ────────────────────────────────────────────────────────

await test("a preset expands atomically into ordinary Verse-scope operations", () => {
  const result = expandNamedPreset({
    contract,
    presetKey: "channelHub.preset.porcelain.v1",
    target: { authorityValidated: true, scopeKind: "verse" },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "production",
    expectedBinding: binding,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, true);
  assert.equal(result.atomic, true);
  assert.equal(result.persisted, false);
  assert.equal(result.operations.length, 13); // 14 minus the one inherited measure
  for (const operation of result.operations) {
    assert.equal(operation.operation, "set");
    assert.equal(operation.scope.kind, "verse");
  }
  assert.deepEqual(result.inheritedProperties, ["channel_node:cardTitleSize"]);
});

await test("all ten presets survive real server review with zero blocking diagnostics", async () => {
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
    const { service, state } = harness();
    const review = await service.dryRun({
      verseId: 42,
      actorUserId: 7,
      binding,
      expectedRevision: 4,
      operations: expansion.operations,
    });
    assert.equal(review.status, "ready", `${preset.presetKey}: ${JSON.stringify(review.diagnostics)}`);
    assert.equal(review.blocking, false, preset.presetKey);
    assert.deepEqual(review.diagnostics, [], preset.presetKey);
    // Review writes nothing.
    assert.deepEqual(state.coreCalls, [], preset.presetKey);
  }
});

await test("a stale binding or an unknown preset yields zero operations", () => {
  const stale = expandNamedPreset({
    contract,
    presetKey: "channelHub.preset.kiosk.v1",
    target: { authorityValidated: true, scopeKind: "verse" },
    parseLocalDraft: parseLocalPresentationDraft,
    expectedBinding: { ...binding, contractHash: `sha256:${"3".repeat(64)}` },
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.operations, []);

  const unknown = expandNamedPreset({
    contract,
    presetKey: "switchboard.preset.midnight.v1",
    target: { authorityValidated: true, scopeKind: "verse" },
    parseLocalDraft: parseLocalPresentationDraft,
    expectedBinding: binding,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(unknown.ok, false);
  assert.deepEqual(unknown.operations, []);
});

// ── Dry-run and Apply ───────────────────────────────────────────────────────

await test("dry-run is zero-write and reports a safe diff", async () => {
  const { service, state } = harness();
  const review = await service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("context_pane", "islandBackground", "#1E1E24")],
  });
  assert.equal(review.status, "ready");
  assert.equal(review.dryRun, true);
  assert.equal(review.blocking, false);
  assert.deepEqual(state.coreCalls, []);
  assert.deepEqual(review.safeDiff.changedProperties, ['{"kind":"verse","surfaceKey":"context_pane"}:islandBackground']);
});

await test("an inaccessible combination is refused, and a preset changing both is accepted", async () => {
  const { service, state } = harness();
  // A title that cannot be read on its own bed is blocked at review time.
  const blocked = await service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("channel_node", "cardTitleColor", "#101011")],
  });
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.blocking, true);
  assert.ok(blocked.diagnostics.some((entry) => entry.code === "contrast_failure"));
  assert.deepEqual(state.coreCalls, []);

  // The SAME foreground is fine when the background moves with it — the
  // resolver judges the final combined candidate, not one property against a
  // stale sibling.
  const together = await service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [
      setOperation("channel_node", "cardTitleColor", "#101011"),
      setOperation("channel_node", "cardBackground", { mode: "solid", color: "#FFFFFF" }),
    ],
  });
  assert.equal(together.status, "ready");
});

await test("a compact-only accessibility failure is caught by the class-specific pair", async () => {
  const { service } = harness();
  // White-on-white ONLY in the compact class: the wide stage bed is untouched,
  // so `accessibility.contrastAgainst` alone would pass this.
  const review = await service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("verse_shell", "compactBackground", "#EAEDF3")],
  });
  assert.equal(review.status, "blocked");
  assert.ok(review.diagnostics.some((entry) => entry.code === "contrast_failure"));
});

await test("an invalid coordinate in a batch emits zero operations", async () => {
  const { service, state } = harness();
  await assert.rejects(() => service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [
      setOperation("context_pane", "islandBackground", "#1E1E24"),
      // Out of the declared 13–17px bound.
      setOperation("channel_node", "cardTitleSize", 24),
    ],
  }));
  assert.deepEqual(state.coreCalls, []);
});

await test("a wide-only value cannot be written under a compact-only coordinate", async () => {
  const { service } = harness();
  // `compactBackground` is a solid colour: a gradient is refused outright.
  await assert.rejects(() => service.dryRun({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("verse_shell", "compactBackground", {
      mode: "linear_gradient",
      angle: 180,
      stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#111111" }],
    })],
  }));
});

await test("confirmed Apply performs exactly one CAS/idempotent Config Core mutation", async () => {
  const { service, state } = harness();
  const result = await service.apply({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("context_pane", "islandBackground", "#1E1E24")],
    idempotencyKey: "6f1c1a2e-6d0a-4d1f-9a2b-1f2c3d4e5f60",
  });
  assert.equal(result.status, "accepted");
  assert.equal(result.configRevision, 5);
  assert.equal(state.coreCalls.length, 1);
  const call = state.coreCalls[0];
  assert.equal(call.expectedRevision, 4);
  assert.equal(call.mutationClass, "previewed");
  assert.equal(call.sideEffectClass, "none");
  assert.deepEqual(call.touchedPaths, ["/presentationOverrides"]);
  assert.equal(call.impactMetadata.binding.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  // No profile content or member canvas can reach Config Core.
  const serialized = JSON.stringify(call);
  for (const forbidden of ["chCanvas", "chMusic", "displayName", "bio", "avatar"]) {
    assert.ok(!serialized.includes(forbidden), forbidden);
  }
});

await test("a stale binding or stale revision is refused before any write", async () => {
  const stale = harness();
  await assert.rejects(
    () => stale.service.apply({
      verseId: 42,
      actorUserId: 7,
      binding: { ...binding, contractHash: `sha256:${"4".repeat(64)}` },
      expectedRevision: 4,
      operations: [setOperation("context_pane", "islandBackground", "#1E1E24")],
      idempotencyKey: "6f1c1a2e-6d0a-4d1f-9a2b-1f2c3d4e5f61",
    }),
    (error) => error.code === "stale_binding",
  );
  assert.deepEqual(stale.state.coreCalls, []);

  const revision = harness();
  await assert.rejects(
    () => revision.service.dryRun({
      verseId: 42,
      actorUserId: 7,
      binding,
      expectedRevision: 2,
      operations: [setOperation("context_pane", "islandBackground", "#1E1E24")],
    }),
    (error) => error.code === "stale_revision",
  );
  assert.deepEqual(revision.state.coreCalls, []);
});

// ── Reload and rollback ─────────────────────────────────────────────────────

await test("reload resolves applied values into the real Switchboard renderer", async () => {
  const applied = harness();
  await applied.service.apply({
    verseId: 42,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [
      setOperation("context_pane", "islandBackground", "#1E1E24"),
      setOperation("verse_shell", "interfaceFontFamily", "inter"),
    ],
    idempotencyKey: "6f1c1a2e-6d0a-4d1f-9a2b-1f2c3d4e5f62",
  });
  // The next read serves the mutated config, exactly as a reload would.
  const after = applied.state.coreCalls[0].afterConfig;
  const reloaded = harness({
    config: { config_authority: "canonical", config_revision: 5, config: after },
  });
  const presentation = await reloaded.service.runtimePresentation({ verseId: 42 });
  assert.ok(presentation);
  assert.equal(presentation.version, "channel_hub_runtime_presentation_v1");
  assert.equal(presentation.binding.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(presentation.surfaces.context_pane.islandBackground, "#1E1E24");
  assert.equal(presentation.surfaces.verse_shell.interfaceFontFamily, "inter");
  // Untouched coordinates resolve to the recipe base.
  assert.deepEqual(presentation.surfaces.stage.stageBackground, { mode: "solid", color: "#101011" });
});

await test("an unbound instance yields no runtime presentation at all", async () => {
  const unbound = harness({ instance: boundInstance({ runtime_flags: {} }) });
  assert.equal(await unbound.service.runtimePresentation({ verseId: 42 }), null);
});

await test("rollback revalidates the prior document under the current frozen contract", async () => {
  const validate = makeDesignStudioRollbackValidator({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    model: {
      async readActiveRecipeInstance() { return boundInstance(); },
      async readActiveMembership() { return { status: "active", role: "owner" }; },
      async readResourceById() { return null; },
      async readResourcesByIds() { return []; },
    },
  });
  const safeConfig = {
    ...baseConfig(),
    presentationOverrides: encodePresentationConfigRegion(
      createEmptyPresentationOverrides(contract),
    ),
  };
  // Rolling back to the recipe base is always safe under the frozen contract.
  const outcome = await validate({
    verseId: 42,
    actorUserId: 7,
    targetConfig: safeConfig,
    currentConfig: safeConfig,
  });
  assert.equal(outcome.concern, "design_studio.presentation");

  // The all-surface gate must not create false positives for any reviewed
  // production preset that the same current contract accepts during dry-run.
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
    const presetDocument = applyPresentationOverrideOperations(
      createEmptyPresentationOverrides(contract),
      expansion.operations,
      contract,
    );
    const presetOutcome = await validate({
      verseId: 42,
      actorUserId: 7,
      targetConfig: {
        ...baseConfig(),
        presentationOverrides: encodePresentationConfigRegion(presetDocument),
      },
      currentConfig: safeConfig,
    });
    assert.equal(presetOutcome.concern, "design_studio.presentation", preset.presetKey);
  }

  // This historical delta is locally valid on Verse shell, but it lowers the
  // compact surface used behind Stage text below the frozen contrast floor.
  // Rollback must judge the complete restored composition just like dry-run.
  const crossSurfaceUnsafeConfig = {
    ...baseConfig(),
    presentationOverrides: encodePresentationConfigRegion({
      schemaVersion: 1,
      binding,
      deltas: [{
        scope: { kind: "verse", surfaceKey: "verse_shell" },
        values: { compactBackground: "#EAEDF3" },
      }],
    }),
  };
  await assert.rejects(
    () => validate({
      verseId: 42,
      actorUserId: 7,
      targetConfig: crossSurfaceUnsafeConfig,
      currentConfig: safeConfig,
    }),
    (error) => error?.code === "invalid_config",
  );

  // A non-owner can never roll a design back.
  const denied = makeDesignStudioRollbackValidator({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    model: {
      async readActiveRecipeInstance() { return boundInstance(); },
      async readActiveMembership() { return { status: "active", role: "member" }; },
      async readResourceById() { return null; },
      async readResourcesByIds() { return []; },
    },
  });
  await assert.rejects(() => denied({
    verseId: 42,
    actorUserId: 8,
    targetConfig: safeConfig,
    currentConfig: safeConfig,
  }));
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
