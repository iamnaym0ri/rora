#!/usr/bin/env node

import assert from "node:assert/strict";
import { validateConfigL0 } from "../verseArch/configCore/configCoreSchema.js";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { resolveEffectiveConfig } from "../verseArch/configCore/resolverV1.js";
import {
  validateOwnerBuilderPatch,
} from "../verseArch/configCore/mutationCommandRegistry.js";
import {
  encodePresentationConfigRegion,
} from "../verseArch/designStudio/presentationConfigRegion.js";
import {
  makeConfigCoreService,
} from "../verseArch/configCore/configCoreService.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

function baseConfig() {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: "test_minimal",
      recipeKey: "test_recipe",
      recipeVersion: "1",
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "test.layout", version: "1" },
  };
}

process.stdout.write("Design Studio DS-R4 — Config Core typed presentation region\n");

test("existing canonical configs preserve their exact bytes and hash", () => {
  const config = baseConfig();
  const before = configHash(config);
  const validated = validateConfigL0(config);
  assert.equal(validated.canonical, JSON.stringify(JSON.parse(validated.canonical)));
  assert.equal(configHash(JSON.parse(validated.canonical)), before);
});

test("fractional presentation data is stored only as canonical string chunks", () => {
  const document = {
    schemaVersion: 1,
    binding: {
      archetypeKey: "test_minimal",
      recipeKey: "test_recipe",
      recipeVersion: "1",
      contractSchemaVersion: "1.2.0",
      presentationCapabilityVersion: "1.1.0",
      contractHash: "sha256:" + "a".repeat(64),
    },
    layers: {
      verse: {},
      surfaces: {},
      groups: {},
      entities: {
        "image:1": {
          canvas: {
            image: {
              resourceId: "image-1",
              alt: "Example",
              crop: "cover",
              focalPoint: { x: 0.375, y: 0.625 },
            },
          },
        },
      },
    },
  };
  const region = encodePresentationConfigRegion(document);
  const validated = JSON.parse(validateConfigL0({
    ...baseConfig(),
    presentationOverrides: region,
  }).canonical);
  assert.equal(validated.presentationOverrides.encoding, "shape-canonical-json-chunks-v1");
  assert.ok(validated.presentationOverrides.chunks.join("").includes("0.375"));
});

test("raw fractional or arbitrary presentation objects still fail L0", () => {
  assert.throws(() => validateConfigL0({
    ...baseConfig(),
    presentationOverrides: { focalPoint: { x: 0.5, y: 0.5 } },
  }));
});

test("the typed region participates in effective hash without changing the resolver version", () => {
  const plain = resolveEffectiveConfig({ config: baseConfig() });
  const region = encodePresentationConfigRegion({
    schemaVersion: 1,
    binding: {
      archetypeKey: "test_minimal",
      recipeKey: "test_recipe",
      recipeVersion: "1",
      contractSchemaVersion: "1.2.0",
      presentationCapabilityVersion: "1.1.0",
      contractHash: "sha256:" + "b".repeat(64),
    },
    layers: { verse: {}, surfaces: {}, groups: {}, entities: {} },
  });
  const withPresentation = resolveEffectiveConfig({
    config: { ...baseConfig(), presentationOverrides: region },
  });
  assert.equal(plain.effective.resolverVersion, withPresentation.effective.resolverVersion);
  assert.notEqual(plain.effectiveHash, withPresentation.effectiveHash);
  assert.deepEqual(withPresentation.effective.presentationOverrides, region);
});

test("generic owner patches cannot seize the dedicated presentation region", () => {
  const result = validateOwnerBuilderPatch({
    presentationOverrides: { anything: true },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "forbidden_owner_patch_key");
});

{
  let captured = null;
  const service = makeConfigCoreService({
    model: {
      async readVerseOwnership() {
        return {
          exists: true,
          isPredefined: false,
          ownerUserId: 7,
        };
      },
      async rpcApplyMutation(input) {
        captured = input;
        return { revision: 2, replayed: false };
      },
    },
    rateLimit: async () => ({ allowed: true }),
  });
  const binding = {
    archetypeKey: "test_minimal",
    recipeKey: "test_recipe",
    recipeVersion: "1",
    contractSchemaVersion: "1.2.0",
    presentationCapabilityVersion: "1.1.0",
    contractHash: "sha256:" + "a".repeat(64),
  };
  const config = baseConfig();
  await service.applyMutation({
    verseId: 91,
    actorUserId: 7,
    expectedRevision: 1,
    mutationClass: "previewed",
    sideEffectClass: "none",
    patch: { presentationOverrides: encodePresentationConfigRegion({ ok: true }) },
    afterConfig: {
      ...config,
      presentationOverrides: encodePresentationConfigRegion({ ok: true }),
    },
    touchedPaths: ["/presentationOverrides"],
    impactMetadata: {
      concern: "design_studio.presentation",
      binding,
      operationCount: 1,
      changedScopeCount: 1,
      changedPropertyCount: 1,
      resourceReferenceCount: 0,
      presentationDigest: "b".repeat(64),
      affectedSurfaces: ["canvas"],
    },
  });
  assert.equal(
    captured.impact.concernMetadata.concern,
    "design_studio.presentation",
  );
  assert.deepEqual(captured.impact.concernMetadata.binding, binding);
  passed += 1;
  process.stdout.write("  ✓ Config Core history receives bounded server-owned concern metadata\n");
}

process.stdout.write(`\n${passed} passed, 0 failed\n`);
