#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  createDesignStudioRegistryAuthorities,
} from "../verseArch/designStudio/core/logic/registryAuthorities.mjs";
import {
  createEmptyPresentationOverrides,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import {
  rawSyntheticSwitchboardOrderedContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";
import { sealShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import { testingDesignStudioBindingDescriptor } from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import {
  createProductionShapeContractRegistry,
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "../verseArch/designStudio/productionContractRegistry.js";
import { makeDesignStudioService } from "../verseArch/designStudio/designStudioService.js";
import { createTargetAuthorityFactory } from "../verseArch/designStudio/targetAuthorities.js";
import { createResourceImageAuthority } from "../verseArch/designStudio/resourceImageAuthority.js";
import {
  projectRuntimePresentation,
} from "../verseArch/designStudio/runtimePresentationProjection.js";
import {
  makeDesignStudioRollbackValidator,
} from "../verseArch/designStudio/designStudioRollbackValidator.js";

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

const registryAuthorities = createDesignStudioRegistryAuthorities({ eligibility: "test" });
const parserAuthorities = {
  controlKeyAuthority: registryAuthorities.controlKeyAuthority,
  previewKeyAuthority: registryAuthorities.previewKeyAuthority,
  rendererKeyAuthority: registryAuthorities.rendererKeyAuthority,
  profilePayloadAuthority: registryAuthorities.profilePayloadAuthority,
  safeProfileVocabulary: registryAuthorities.safeProfileVocabulary,
};
const raw = rawSyntheticSwitchboardOrderedContract();
raw.identity.status = "frozen";
raw.metadata = {
  sourceRevision: "test.synthetic.dsr4.production-shaped",
  testOnly: false,
  freezeState: { canonicalEligible: true, newInstanceEligible: true },
};
const contract = sealShapeContract(raw, parserAuthorities);
const binding = shapeContractBinding(contract);
const persistedDescriptor = testingDesignStudioBindingDescriptor(contract);
const registry = createProductionShapeContractRegistry([contract], { registryAuthorities });

function baseConfig() {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: contract.identity.archetypeKey,
      recipeKey: contract.identity.recipeKey,
      recipeVersion: contract.identity.recipeVersion,
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "test.switchboard", version: "1" },
  };
}

function recipeInstance(overrides = {}) {
  return {
    id: "ri-dsr4",
    status: "active",
    archetype_key: contract.identity.archetypeKey,
    recipe_key: contract.identity.recipeKey,
    recipe_version: contract.identity.recipeVersion,
    runtime_flags: {
      designStudio: persistedDescriptor,
    },
    ...overrides,
  };
}

function operation(value = 12) {
  return {
    operation: "set",
    scope: { kind: "verse", surfaceKey: "channel_node" },
    propertyKey: "nodeRadius",
    value,
  };
}

function harness(overrides = {}) {
  const state = {
    owner: { exists: true, isPredefined: false, ownerUserId: 7 },
    membership: { status: "active", role: "owner" },
    instance: recipeInstance(),
    config: {
      config_authority: "canonical",
      config_revision: 4,
      config: baseConfig(),
    },
    coreCalls: [],
    modelCalls: {
      ownership: 0,
      membership: 0,
      instance: 0,
      config: 0,
      historical: 0,
      builder: 0,
    },
    ...overrides,
  };
  const model = {
    async readVerseOwnership() {
      state.modelCalls.ownership += 1;
      return state.owner;
    },
    async readActiveMembership() {
      state.modelCalls.membership += 1;
      return state.membership;
    },
    async readActiveRecipeInstance() {
      state.modelCalls.instance += 1;
      return state.instance;
    },
    async readVerseConfigFull() {
      state.modelCalls.config += 1;
      return state.config;
    },
    async readVerseConfigRevision(_verseId, revision) {
      state.modelCalls.historical += 1;
      return revision === 4 ? { after_config: state.config.config } : null;
    },
    async readVerseBuilderState() {
      state.modelCalls.builder += 1;
      return { templateKey: "test", payloadVersion: 9 };
    },
    async readResourceById() { return null; },
  };
  const core = {
    async applyMutation(input) {
      state.coreCalls.push(input);
      return { revision: 5, replayed: false, effectiveHash: "a".repeat(64) };
    },
  };
  const service = makeDesignStudioService({
    model,
    contractRegistry: registry,
    configCoreService: core,
    compileProjection: () => ({ id: 91, layout: {}, features: [] }),
  });
  return { state, service, model };
}

process.stdout.write("Design Studio DS-R4 — authority, dry-run, and Apply\n");

// DS-R5 registered the first real frozen contract, so the production registry
// is no longer empty. What must still hold — and is what this assertion is
// actually for — is that registration activates NOTHING: an instance without an
// exact stamped binding resolves to no contract, so no Studio command is issued
// and ordinary navigation pays no Studio query cost beyond the eligibility
// reads the service already had to make.
//
// The creative-freedom review added a reviewed successor, so the registry now
// holds more than one row. That changes nothing about what is asserted here:
// EVERY registered contract must be frozen, non-test, and activate nothing on
// its own, which is checked across all of them rather than on a single row.
await test("registration alone activates no Verse and issues no Studio command", async () => {
  // A second REAL recipe (the Reader) now shares the registry, so the check is
  // "every registered contract belongs to a reviewed recipe and activates
  // nothing" rather than "there is only Channel Hub". The safety property this
  // test exists for — frozen, non-test, activates nothing — is unchanged and is
  // still asserted across ALL of them.
  const REVIEWED_RECIPE_KEYS = new Set(["channel_hub", "reader"]);
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list();
  assert.ok(registered.length >= 1);
  for (const contract of registered) {
    assert.ok(REVIEWED_RECIPE_KEYS.has(contract.identity.recipeKey), contract.identity.recipeKey);
    assert.equal(contract.identity.status, "frozen");
    assert.equal(contract.metadata.testOnly, false);
  }
  // Both reviewed recipes are present, so this can never silently decay into a
  // one-recipe assertion again.
  assert.deepEqual(
    [...new Set(registered.map((entry) => entry.identity.recipeKey))].sort(),
    ["channel_hub", "reader"],
  );

  // An unbound, otherwise perfectly eligible Channel Hub instance.
  const unbound = {
    id: 5,
    status: "active",
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    recipe_version: "1",
    runtime_flags: {},
  };
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(unbound), null);

  const service = makeDesignStudioService({
    model: {
      readVerseOwnership: async () => ({ exists: true, isPredefined: false, ownerUserId: 7 }),
      readActiveMembership: async () => ({ status: "active", role: "owner" }),
      readActiveRecipeInstance: async () => unbound,
      readVerseConfigFull: async () => null,
      readResourceById: async () => null,
      readResourcesByIds: async () => [],
    },
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
  });
  assert.equal(await service.commandDescriptor({ verseId: 1, actorUserId: 7 }), null);
});

await test("only an exact active binding resolves", async () => {
  assert.equal(registry.resolveForRecipeInstance(recipeInstance()), contract);
  assert.equal(registry.resolveForRecipeInstance(recipeInstance({
    runtime_flags: {},
  })), null);
  assert.equal(registry.resolveForRecipeInstance(recipeInstance({
    recipe_version: "2",
  })), null);
});

await test("owner descriptor and bootstrap are exact, private, and URL-free", async () => {
  const { service, state } = harness();
  const descriptor = await service.commandDescriptor({ verseId: 91, actorUserId: 7 });
  assert.deepEqual(descriptor.binding, binding);
  assert.equal(descriptor.intent.type, "OPEN_DESIGN_STUDIO");
  const bootstrap = await service.bootstrap({ verseId: 91, actorUserId: 7 });
  assert.equal(bootstrap.version, "design_studio_bootstrap_v1");
  assert.equal(bootstrap.configRevision, 4);
  assert.deepEqual(bootstrap.overrideDocument, createEmptyPresentationOverrides(contract));
  const serialized = JSON.stringify(bootstrap);
  assert.doesNotMatch(serialized, /signedUrl|storagePath|email|https?:/i);
  assert.deepEqual(state.modelCalls, {
    ownership: 2,
    membership: 2,
    instance: 2,
    config: 2,
    historical: 0,
    builder: 0,
  });
});

await test("client role spoof, inactive membership, and predefined Verse fail closed", async () => {
  for (const changed of [
    { membership: { status: "active", role: "member" } },
    { membership: { status: "inactive", role: "owner" } },
    { owner: { exists: true, isPredefined: true, ownerUserId: 7 } },
  ]) {
    const { service } = harness(changed);
    assert.equal(await service.commandDescriptor({ verseId: 91, actorUserId: 7 }), null);
  }
});

await test("target authority is bounded, cursor-scoped, and adapter-owned", async () => {
  let batchResolutions = 0;
  const authority = createTargetAuthorityFactory({
    adapters: {
      [contract.identity.recipeKey]: {
        async listTargets() {
          return [
            { kind: "group", entityKind: "room", id: "r1", labelText: "Room" },
            {
              kind: "entity",
              entityKind: "channel",
              id: "c1",
              labelText: "Channel",
              parentGroup: { kind: "room", id: "r1" },
            },
          ];
        },
        async resolveScope({ scope }) {
          return {
            validated: scope.entityId === "c1",
            entity: { kind: "channel", id: "c1", active: true },
            groups: [{ kind: "room", id: "r1", active: true }],
          };
        },
        async resolveScopes({ targets, actorUserId }) {
          batchResolutions += 1;
          assert.equal(actorUserId, 7);
          return targets.map(({ scope }) => ({
            validated: true,
            entity: scope.kind === "entity"
              ? { kind: scope.entityKind, id: scope.entityId, active: true }
              : null,
            groups: [{ kind: "room", id: "r1", active: true }],
          }));
        },
      },
    },
  });
  const page = await authority.listTargets({
    contract,
    verseId: 91,
    surfaceKey: "channel_node",
    limit: 2,
  });
  assert.equal(page.items.length, 2);
  assert.ok(page.nextCursor);
  const next = await authority.listTargets({
    contract,
    verseId: 91,
    surfaceKey: "channel_node",
    cursor: page.nextCursor,
    limit: 2,
  });
  assert.ok(next.items.some((item) => item.scope.entityId === "c1"));
  const resolved = await authority.resolveScopes({
    contract,
    verseId: 91,
    actorUserId: 7,
    scopes: [
      {
        kind: "group",
        surfaceKey: "channel_node",
        groupKind: "room",
        groupId: "r1",
      },
      {
        kind: "entity",
        surfaceKey: "channel_node",
        entityKind: "channel",
        entityId: "c1",
      },
    ],
  });
  assert.equal(batchResolutions, 1);
  assert.equal(resolved.length, 2);
  await assert.rejects(() => authority.listTargets({
    contract,
    verseId: 91,
    surfaceKey: "channel_node",
    cursor: "not-a-valid-cursor",
  }), (error) => error.code === "invalid_request");
  await assert.rejects(() => authority.listTargets({
    contract,
    verseId: 92,
    surfaceKey: "channel_node",
    cursor: page.nextCursor,
  }), (error) => error.code === "invalid_request");
});

await test("dry-run is zero-mutation and returns authoritative review data", async () => {
  const { state, service } = harness();
  const result = await service.dryRun({
    verseId: 91,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [operation()],
  });
  assert.equal(result.status, "ready");
  assert.equal(result.operationCount, 1);
  assert.deepEqual(result.affectedSurfaces, ["channel_node"]);
  assert.equal(state.coreCalls.length, 0);
});

await test("dry-run rejects stale binding and stale revision without mutation", async () => {
  const { state, service } = harness();
  await assert.rejects(() => service.dryRun({
    verseId: 91,
    actorUserId: 7,
    binding: { ...binding, contractHash: "sha256:" + "0".repeat(64) },
    expectedRevision: 4,
    operations: [operation()],
  }), (error) => error.code === "stale_binding");
  await assert.rejects(() => service.dryRun({
    verseId: 91,
    actorUserId: 7,
    binding,
    expectedRevision: 3,
    operations: [operation()],
  }), (error) => error.code === "stale_revision");
  assert.equal(state.coreCalls.length, 0);
});

await test("Apply delegates one canonical mutation to Config Core", async () => {
  const { state, service } = harness();
  const result = await service.apply({
    verseId: 91,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [operation(13)],
    idempotencyKey: "9f130d0c-f7ea-4d95-8a7b-86f16dfc0bbb",
  });
  assert.equal(result.status, "accepted");
  assert.equal(result.configRevision, 5);
  assert.equal(state.coreCalls.length, 1);
  const call = state.coreCalls[0];
  assert.equal(call.expectedRevision, 4);
  assert.equal(call.mutationClass, "previewed");
  assert.deepEqual(call.touchedPaths, ["/presentationOverrides"]);
  assert.deepEqual(call.impactMetadata.binding, binding);
  assert.equal(call.impactMetadata.operationCount, 1);
  assert.equal(call.impactMetadata.concern, "design_studio.presentation");
  assert.equal(call.events.length, 1);
  assert.ok(call.afterConfig.presentationOverrides);
});

await test("Config Core rollback concern revalidates the current binding and authority", async () => {
  const { state, service, model } = harness();
  await service.apply({
    verseId: 91,
    actorUserId: 7,
    binding,
    expectedRevision: 4,
    operations: [operation(13)],
    idempotencyKey: "51ca79aa-e630-4a48-8db3-0b1aba846540",
  });
  const targetConfig = state.coreCalls[0].afterConfig;
  const validateRollback = makeDesignStudioRollbackValidator({
    model,
    contractRegistry: registry,
    targetAuthorities: createTargetAuthorityFactory(),
  });
  const result = await validateRollback({
    verseId: 91,
    actorUserId: 7,
    targetConfig,
    currentConfig: state.config.config,
  });
  assert.equal(result.concern, "design_studio.presentation");
  assert.deepEqual(result.binding, binding);
  assert.equal(result.validatedScopeCount, 1);
  const tampered = {
    ...targetConfig,
    presentationOverrides: {
      ...targetConfig.presentationOverrides,
      chunks: ["{}"],
    },
  };
  await assert.rejects(() => validateRollback({
    verseId: 91,
    actorUserId: 7,
    targetConfig: tampered,
    currentConfig: targetConfig,
  }), (error) => error.code === "invalid_config");
});

await test("Resource authority accepts only active same-Verse image IDs and returns no URL", async () => {
  const authority = createResourceImageAuthority({
    async readResourceById({ verseId, resourceId }) {
      if (verseId !== 91 || resourceId !== "image-1") return null;
      return {
        id: "image-1",
        verse_id: 91,
        resource_type: "image",
        status: "active",
        moderation_status: "clean",
        storage_public_url: "https://must-not-leak.example",
      };
    },
  });
  const accepted = await authority.validate({
    verseId: 91,
    actorUserId: 7,
    membership: { status: "active", role: "owner", user_id: 7 },
    descriptor: {
      resourceId: "image-1",
      alt: "Example",
      crop: "cover",
      focalPoint: { x: 0.5, y: 0.5 },
    },
  });
  assert.deepEqual(accepted, {
    resourceId: "image-1",
    resourceType: "image",
    status: "active",
  });
  assert.doesNotMatch(JSON.stringify(accepted), /url|storage/i);
  await assert.rejects(() => authority.validate({
    verseId: 92,
    actorUserId: 7,
    membership: { status: "active", role: "owner", user_id: 7 },
    descriptor: { resourceId: "image-1" },
  }), (error) => error.code === "invalid_resource");
});

await test("Resource authority batches stable-ID validation without leaking URLs", async () => {
  let batchReads = 0;
  let singleReads = 0;
  const authority = createResourceImageAuthority({
    async readResourceById() {
      singleReads += 1;
      return null;
    },
    async readResourcesByIds({ verseId, resourceIds }) {
      batchReads += 1;
      assert.equal(verseId, 91);
      assert.deepEqual(resourceIds, ["image-1", "image-2"]);
      return resourceIds.map((id) => ({
        id,
        verse_id: 91,
        resource_type: "image",
        status: "active",
        moderation_status: "clean",
        storage_public_url: "https://must-not-leak.example",
      }));
    },
  });
  const accepted = await authority.validateMany({
    verseId: 91,
    actorUserId: 7,
    membership: { status: "active", role: "owner", user_id: 7 },
    descriptors: [
      { resourceId: "image-1" },
      { resourceId: "image-2" },
      { resourceId: "image-1" },
    ],
  });
  assert.equal(batchReads, 1);
  assert.equal(singleReads, 0);
  assert.deepEqual(accepted.map((entry) => entry.resourceId), [
    "image-1",
    "image-2",
    "image-1",
  ]);
  assert.doesNotMatch(JSON.stringify(accepted), /url|storage/i);
});

await test("semantic runtime projection is absent when ineligible and never emits CSS", async () => {
  const targetAuthority = createTargetAuthorityFactory();
  const context = await targetAuthority.resolveScope({
    contract,
    verseId: 91,
    scope: { kind: "verse", surfaceKey: "channel_node" },
  });
  assert.equal(projectRuntimePresentation({
    eligibility: { status: "unavailable" },
  }), null);
  const projected = projectRuntimePresentation({
    eligibility: { status: "available", contract },
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: context,
    targetAuthority: targetAuthority.resolverAuthority(context),
  });
  assert.equal(projected.surfaceKey, "channel_node");
  assert.ok(projected.properties.nodeRadius != null);
  assert.doesNotMatch(JSON.stringify(projected), /css|className|--[a-z]/i);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
