#!/usr/bin/env node

// Reader certification at the real Design Studio ingestion/Apply boundary.
// All authority is isolated in memory: the exact production-registered frozen
// successor is bound to a fake recipe instance and Config Core writer. No
// database, instance stamp, transport, or production state is reachable here.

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
import {
  testingDesignStudioBindingDescriptor,
} from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import { parseShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import {
  isNamedPresetEligible,
} from "../verseArch/designStudio/core/logic/namedPresetSchema.mjs";
import {
  createProductionRegistryCatalogProjection,
} from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  READER_AUTHORITIES,
  READER_CONTRACT_HASH,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs";
import {
  READER_V2_CONTRACT_HASH,
  READER_V2_SURFACE_ORDER,
  readerV2ContractInput,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContractV2.mjs";
import {
  READER_PRESETS_V2,
  READER_THEME_COORDINATES_V2,
} from "../verseArch/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs";
import {
  expandNamedPreset,
} from "../../rora-frontend/src/designStudio/core/presetExpansion.mjs";
import {
  createDesignControlRegistry,
} from "../../rora-frontend/src/designStudio/registries/controlRegistry.js";
import {
  createDesignPreviewRegistry,
} from "../../rora-frontend/src/designStudio/registries/previewRegistry.js";
import {
  createStudioControlLoaderMap,
} from "../../rora-frontend/src/designStudio/registries/studioControlLoaders.js";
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

let passed = 0;
let failed = 0;
const failures = [];
async function test(name, run) {
  try {
    await run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

process.stdout.write("Reader — Design Studio certification\n");

const contract = parseShapeContract(readerV2ContractInput(), READER_AUTHORITIES);
const binding = shapeContractBinding(contract);
const persistedDescriptor = testingDesignStudioBindingDescriptor(contract);

function baseConfig() {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: "editorial_journal",
      recipeKey: "reader",
      recipeVersion: "1",
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "reader.inkArchive", version: "1" },
  };
}

function boundInstance(overrides = {}) {
  return {
    id: "ri-reader-certification",
    status: "active",
    archetype_key: "editorial_journal",
    recipe_key: "reader",
    recipe_version: "1",
    runtime_flags: { designStudio: persistedDescriptor },
    ...overrides,
  };
}

function harness({
  instance = boundInstance(),
  config = null,
  owner = { exists: true, isPredefined: false, ownerUserId: 7 },
  membership = { status: "active", role: "owner" },
  replayed = false,
} = {}) {
  const state = {
    coreCalls: [],
    config: config || {
      config_authority: "canonical",
      config_revision: 4,
      config: baseConfig(),
    },
  };
  const model = {
    async readVerseOwnership() { return owner; },
    async readActiveMembership() { return membership; },
    async readActiveRecipeInstance() { return instance; },
    async readVerseConfigFull() { return state.config; },
    async readVerseConfigRevision(_verseId, revision) {
      return revision === state.config.config_revision
        ? { after_config: state.config.config }
        : null;
    },
    async readVerseBuilderState() {
      return { templateKey: "editorial_journal", payloadVersion: 3 };
    },
    async readResourceById() { return null; },
    async readResourcesByIds() { return []; },
  };
  const core = {
    async applyMutation(input) {
      state.coreCalls.push(input);
      return {
        revision: state.config.config_revision + 1,
        replayed,
        effectiveHash: "b".repeat(64),
      };
    },
  };
  const service = makeDesignStudioService({
    model,
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    configCoreService: core,
    compileProjection: () => ({ id: 41, layout: {}, features: [] }),
  });
  return { service, state };
}

function setOperation(surfaceKey, propertyKey, value) {
  return {
    operation: "set",
    scope: { kind: "verse", surfaceKey },
    propertyKey,
    value,
  };
}

await test("the final successor keeps the predecessor immutable and exact", () => {
  assert.notEqual(READER_V2_CONTRACT_HASH, READER_CONTRACT_HASH);
  assert.equal(contract.identity.contractHash, READER_V2_CONTRACT_HASH);
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .filter((entry) => entry.identity.recipeKey === "reader");
  assert.deepEqual(
    registered.map((entry) => entry.identity.contractHash).sort(),
    [READER_CONTRACT_HASH, READER_V2_CONTRACT_HASH].sort(),
  );
});

await test("the ledger is twelve coordinates on seven mutable surfaces plus one protected surface", () => {
  const surfaces = contract.presentation.surfaces;
  const coordinates = surfaces.flatMap((surface) => surface.properties.map((property) =>
    `${surface.surfaceKey}.${property.propertyKey}`)).sort();
  assert.deepEqual(coordinates, READER_THEME_COORDINATES_V2);
  assert.equal(coordinates.length, 12);
  assert.deepEqual([...contract.presentation.surfaceOrder], [...READER_V2_SURFACE_ORDER]);
  assert.deepEqual(
    surfaces.filter((surface) => surface.properties.length > 0)
      .map((surface) => surface.surfaceKey).sort(),
    [
      "archive_identity", "curator_card", "discussion", "reader_shell",
      "top_mast", "topic_rail", "works",
    ],
  );
  assert.equal(
    surfaces.find((surface) => surface.surfaceKey === "featured_work")?.properties.length,
    0,
  );
});

await test("work upload and Reader behavior remain outside presentation state", () => {
  const serialized = JSON.stringify(contract);
  for (const forbidden of [
    "fileUpload", "uploadWork", "fileName", "storagePath", "signedUrl",
    "commentBody", "moderationState", "savedWorks", "readerNotes",
  ]) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
  assert.equal(contract.behavioralMetadata.visualOnly, true);
  assert.equal(contract.behavioralMetadata.logicalMutationCapabilities, "not_implemented");
});

await test("only an exact active owner binding exposes the Command and Bootstrap", async () => {
  const exact = harness();
  const descriptor = await exact.service.commandDescriptor({ verseId: 41, actorUserId: 7 });
  assert.equal(descriptor?.intent?.type, "OPEN_DESIGN_STUDIO");
  assert.deepEqual(descriptor.binding, binding);
  const bootstrap = await exact.service.bootstrap({ verseId: 41, actorUserId: 7 });
  assert.equal(bootstrap.status, "available");
  assert.equal(bootstrap.binding.contractHash, READER_V2_CONTRACT_HASH);
  assert.deepEqual(bootstrap.contract.presentation.surfaceOrder, READER_V2_SURFACE_ORDER);

  const denied = [
    harness({ instance: boundInstance({ runtime_flags: {} }) }),
    harness({ membership: { status: "active", role: "member" } }),
    harness({ instance: boundInstance({ status: "inactive" }) }),
    harness({ instance: boundInstance({ recipe_version: "2" }) }),
    harness({ owner: { exists: true, isPredefined: true, ownerUserId: 7 } }),
    harness({
      instance: boundInstance({
        runtime_flags: {
          designStudio: {
            ...structuredClone(persistedDescriptor),
            bindingLifecycle: {
              ...structuredClone(persistedDescriptor.bindingLifecycle),
              state: "suspended",
              suspendedAt: "2026-08-07T12:00:00.000Z",
              suspendedBy: "operator",
              suspensionReasonCategory: "certification",
            },
          },
        },
      }),
    }),
    harness({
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
    }),
  ];
  for (const candidate of denied) {
    assert.equal(
      await candidate.service.commandDescriptor({ verseId: 41, actorUserId: 7 }),
      null,
    );
  }
  assert.equal(
    await exact.service.commandDescriptor({ verseId: 41, actorUserId: null }),
    null,
  );

  const member = harness({ membership: { status: "active", role: "member" } });
  await assert.rejects(() => member.service.bootstrap({ verseId: 41, actorUserId: 8 }));
  await assert.rejects(() => member.service.apply({
    verseId: 41,
    actorUserId: 8,
    binding,
    expectedRevision: 4,
    operations: [setOperation("discussion", "discussionBackground", "#1B2029")],
    idempotencyKey: "749f4c35-f43f-4cf0-b1f4-b7d6f4d1b099",
  }));
  assert.deepEqual(member.state.coreCalls, []);
});

const catalog = createProductionRegistryCatalogProjection();
const controlRegistry = createDesignControlRegistry({
  catalogProjection: catalog,
  loaderMap: createStudioControlLoaderMap(),
  eligibility: "production",
});
const previewLoaders = createProductionPreviewLoaderMap();
const previewRegistry = createDesignPreviewRegistry({
  catalogProjection: catalog,
  loaderMap: previewLoaders,
  eligibility: "production",
});
const materialized = materializeContract({
  contract,
  controlRegistry,
  previewRegistry,
  targetAuthority: { listTargets: () => [] },
  eligibility: "production",
});

await test("the generic Studio materializes all eight surfaces and twelve controls", () => {
  assert.equal(materialized.state, "valid");
  assert.deepEqual(
    materialized.sections.map((section) => section.surfaceKey),
    READER_V2_SURFACE_ORDER,
  );
  assert.equal(materialized.totalProperties, 12);
  const expected = new Map([
    ["readerBackground", "color.solid.v1"],
    ["interfaceFontFamily", "typography.family.v1"],
    ["mastBackground", "color.solid.v1"],
    ["verseTitleColor", "color.solid.v1"],
    ["displayNameFontFamily", "typography.family.v1"],
    ["displayNameColor", "color.solid.v1"],
    ["displayNameScale", "number.range.v1"],
    ["railBackground", "color.solid.v1"],
    ["cardBackground", "paint.surface.v1"],
    ["curatorNameFontFamily", "typography.family.v1"],
    ["workTitleFontFamily", "typography.family.v1"],
    ["discussionBackground", "color.solid.v1"],
  ]);
  for (const section of materialized.sections) {
    for (const property of section.properties) {
      assert.equal(property.controlKey, expected.get(property.propertyKey));
      assert.equal(property.controlAvailable, true, property.propertyKey);
      assert.equal(property.operationEligible, true, property.propertyKey);
      assert.equal(property.resetCapability, true, property.propertyKey);
      assert.deepEqual(property.diagnostics, [], property.propertyKey);
    }
  }
});

await test("every real surface and the composition have literal lazy preview mappings", () => {
  assert.deepEqual(previewLoaders.invocations(), []);
  for (const section of materialized.sections) {
    assert.equal(section.previewSupported, true, section.surfaceKey);
    assert.match(section.previewKey, /^reader\.preview\./);
    assert.match(section.rendererKey, /^reader\.renderer\./);
    const definition = previewRegistry.get(section.previewKey);
    assert.equal(typeof previewLoaders.get(definition.loaderKey), "function", definition.loaderKey);
  }
  assert.equal(typeof previewLoaders.get("loader.reader.compositionPreview.v1"), "function");
  assert.equal(previewLoaders.get("loader.reader.preview.unknown.v1"), null);
  assert.deepEqual(previewLoaders.invocations(), []);
});

await test("Reader vocabulary resolves every surface, coordinate, preset and offered face", () => {
  const vocabulary = studioRecipeVocabulary("reader");
  assert.equal(vocabulary.dictionary["recipe.reader"], "Reader");
  for (const section of materialized.sections) {
    assert.ok(vocabulary.dictionary[`surface.${section.surfaceKey}`], section.surfaceKey);
    for (const property of section.properties) {
      assert.ok(vocabulary.dictionary[property.labelKey], property.labelKey);
      if (property.valueSchema.kind !== "fontFamily") continue;
      for (const key of property.valueSchema.values) {
        assert.ok(vocabulary.fontStacks[key], `${property.propertyKey}: ${key}`);
        assert.ok(vocabulary.dictionary[`font.${key}`], `font.${key}`);
      }
    }
  }
  for (const preset of materialized.presets) {
    assert.ok(vocabulary.dictionary[preset.labelKey], preset.labelKey);
    assert.ok(vocabulary.dictionary[preset.descriptionKey], preset.descriptionKey);
  }
});

await test("all twelve coordinates apply at every certified frame", () => {
  const frames = [
    "desktop_1440", "desktop_1280", "tablet_1024", "tablet_768",
    "phone_390", "phone_320", "zoom_200",
  ];
  for (const frame of frames) {
    assert.equal(selectedPresentationClass(contract, frame), "all_frames", frame);
    for (const coordinate of READER_THEME_COORDINATES_V2) {
      const [surfaceKey, propertyKey] = coordinate.split(".");
      assert.equal(
        propertyAppliesInSelectedFrame(contract, { surfaceKey, propertyKey }, frame),
        true,
        `${frame}: ${coordinate}`,
      );
    }
  }
});

await test("all six frozen presets account completely and pass authoritative dry-run", async () => {
  assert.equal(materialized.presets.length, 6);
  for (const preset of READER_PRESETS_V2) {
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
    assert.equal(expansion.atomic, true, preset.presetKey);
    assert.equal(
      expansion.operations.length + expansion.inheritedProperties.length,
      12,
      preset.presetKey,
    );
    const { service, state } = harness();
    const review = await service.dryRun({
      verseId: 41,
      actorUserId: 7,
      binding,
      expectedRevision: 4,
      operations: expansion.operations,
    });
    assert.equal(review.status, "ready", preset.presetKey);
    assert.equal(review.blocking, false, preset.presetKey);
    assert.deepEqual(review.diagnostics, [], preset.presetKey);
    assert.deepEqual(state.coreCalls, [], preset.presetKey);
  }
});

await test("dry-run is zero-write and an invalid coordinate fails closed", async () => {
  const ready = harness();
  const review = await ready.service.dryRun({
    verseId: 41,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("discussion", "discussionBackground", "#1B2029")],
  });
  assert.equal(review.status, "ready");
  assert.equal(review.dryRun, true);
  assert.deepEqual(ready.state.coreCalls, []);

  const invalid = harness();
  await assert.rejects(() => invalid.service.dryRun({
    verseId: 41,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("discussion", "commentBody", "not presentation")],
  }));
  assert.deepEqual(invalid.state.coreCalls, []);
});

await test("wrong value kinds, CSS strings, forbidden scope and layout attempts write nothing", async () => {
  const attempts = [
    setOperation("discussion", "discussionBackground", { color: "#1B2029" }),
    setOperation("reader_shell", "readerBackground", "var(--owner-css)"),
    setOperation("reader_shell", "layoutDensity", "compact"),
    {
      operation: "set",
      scope: {
        kind: "group",
        surfaceKey: "discussion",
        groupKind: "topic",
        groupId: "topic-1",
      },
      propertyKey: "discussionBackground",
      value: "#1B2029",
    },
  ];
  for (const operation of attempts) {
    const current = harness();
    await assert.rejects(() => current.service.dryRun({
      verseId: 41,
      actorUserId: 7,
      binding,
      expectedRevision: 4,
      operations: [operation],
    }));
    assert.deepEqual(current.state.coreCalls, []);
  }
});

await test("contrast failure and stale revision both produce zero writes", async () => {
  const contrast = harness();
  const blocked = await contrast.service.dryRun({
    verseId: 41,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [setOperation("top_mast", "verseTitleColor", "#100E0C")],
  });
  assert.equal(blocked.status, "blocked");
  assert.ok(blocked.diagnostics.some((entry) => entry.code === "contrast_failure"));
  assert.deepEqual(contrast.state.coreCalls, []);

  const stale = harness();
  await assert.rejects(() => stale.service.apply({
    verseId: 41,
    actorUserId: 7,
    binding,
    expectedRevision: 3,
    operations: [setOperation("discussion", "discussionBackground", "#1B2029")],
    idempotencyKey: "749f4c35-f43f-4cf0-b1f4-b7d6f4d1b098",
  }), (error) => error?.code === "stale_revision");
  assert.deepEqual(stale.state.coreCalls, []);
});

await test("accepted Apply and idempotent replay each delegate one canonical mutation", async () => {
  for (const replayed of [false, true]) {
    const current = harness({ replayed });
    const result = await current.service.apply({
      verseId: 41,
      actorUserId: 7,
      binding,
      expectedRevision: 4,
      operations: [setOperation("discussion", "discussionBackground", "#1B2029")],
      idempotencyKey: replayed
        ? "749f4c35-f43f-4cf0-b1f4-b7d6f4d1b002"
        : "749f4c35-f43f-4cf0-b1f4-b7d6f4d1b001",
    });
    assert.equal(result.status, replayed ? "replayed" : "accepted");
    assert.equal(current.state.coreCalls.length, 1);
    const call = current.state.coreCalls[0];
    assert.equal(call.mutationClass, "previewed");
    assert.equal(call.sideEffectClass, "none");
    assert.deepEqual(call.touchedPaths, ["/presentationOverrides"]);
    assert.equal(call.impactMetadata.binding.contractHash, READER_V2_CONTRACT_HASH);
  }
});

await test("the next canonical read resolves the applied value for the Reader renderer", async () => {
  const applied = harness();
  await applied.service.apply({
    verseId: 41,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [
      setOperation("discussion", "discussionBackground", "#1B2029"),
      setOperation("reader_shell", "interfaceFontFamily", "spaceMono"),
    ],
    idempotencyKey: "749f4c35-f43f-4cf0-b1f4-b7d6f4d1b003",
  });
  const reloaded = harness({
    config: {
      config_authority: "canonical",
      config_revision: 5,
      config: applied.state.coreCalls[0].afterConfig,
    },
  });
  const presentation = await reloaded.service.runtimePresentation({ verseId: 41 });
  assert.equal(presentation.binding.contractHash, READER_V2_CONTRACT_HASH);
  assert.equal(presentation.surfaces.discussion.discussionBackground, "#1B2029");
  assert.equal(presentation.surfaces.reader_shell.interfaceFontFamily, "spaceMono");
  assert.equal(presentation.surfaces.top_mast.mastBackground, "#100E0C");
});

await test("unbound Reader runtime projection is absent", async () => {
  const unbound = harness({ instance: boundInstance({ runtime_flags: {} }) });
  assert.equal(await unbound.service.runtimePresentation({ verseId: 41 }), null);
});

await test("rollback revalidates the Reader successor under current authority", async () => {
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
  const outcome = await validate({
    verseId: 41,
    actorUserId: 7,
    targetConfig: safeConfig,
    currentConfig: safeConfig,
  });
  assert.equal(outcome.concern, "design_studio.presentation");

  const preset = READER_PRESETS_V2[0];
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
    verseId: 41,
    actorUserId: 7,
    targetConfig: {
      ...baseConfig(),
      presentationOverrides: encodePresentationConfigRegion(presetDocument),
    },
    currentConfig: safeConfig,
  });
  assert.equal(presetOutcome.concern, "design_studio.presentation");
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
