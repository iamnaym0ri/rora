import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import {
  DESIGN_STUDIO_BINDING_STATES,
  designStudioBindingDescriptorForInstance,
  persistedShapeContractBinding,
  testingDesignStudioBindingDescriptor,
} from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import { DesignStudioBindingError } from "../verseArch/designStudio/designStudioBindingErrors.js";
import { makeDesignStudioBindingService } from "../verseArch/designStudio/designStudioBindingService.js";
import { makeDesignStudioService } from "../verseArch/designStudio/designStudioService.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "../verseArch/designStudio/productionContractRegistry.js";
import { encodePresentationConfigRegion } from "../verseArch/designStudio/presentationConfigRegion.js";

const FINAL_HASH = "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c";
const NEXT_HASH = `sha256:${"b".repeat(64)}`;
const PROVISIONAL_HASH = `sha256:${"1".repeat(64)}`;
const realContract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()[0];

function fakeContract(hash, overrides = {}) {
  return {
    identity: {
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: "1",
      contractSchemaVersion: overrides.contractSchemaVersion || "1.3.0",
      presentationCapabilityVersion: overrides.presentationCapabilityVersion || "1.1.0",
      contractHash: hash,
      status: overrides.status || "frozen",
    },
    metadata: {
      testOnly: overrides.testOnly === true,
      freezeState: {
        canonicalEligible: overrides.canonicalEligible !== false,
        newInstanceEligible: overrides.newInstanceEligible !== false,
      },
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
    },
  };
}

function canonicalBinding(contract) {
  return {
    archetypeKey: contract.identity.archetypeKey,
    recipeKey: contract.identity.recipeKey,
    recipeVersion: contract.identity.recipeVersion,
    contractSchemaVersion: contract.identity.contractSchemaVersion,
    presentationCapabilityVersion: contract.identity.presentationCapabilityVersion,
    contractHash: contract.identity.contractHash,
  };
}

function persistedBinding(contract) {
  return { ...canonicalBinding(contract), recipeVersion: Number(contract.identity.recipeVersion) };
}

function testingDescriptor(binding) {
  return {
    schemaVersion: 1,
    shapeContractBinding: binding,
    bindingLifecycle: {
      schemaVersion: 1,
      state: "testing",
      sealedAt: null,
      sealedBy: null,
      certificationRef: null,
      releaseRef: null,
      suspendedAt: null,
      suspendedBy: null,
      suspensionReasonCategory: null,
    },
  };
}

function makeRegistry(contracts) {
  function getExact(binding) {
    return contracts.find((contract) => {
      const expected = canonicalBinding(contract);
      return Object.keys(expected).every((key) => expected[key] === binding?.[key]);
    }) || null;
  }
  return {
    list: () => contracts,
    getExact,
    resolveForRecipeInstance(instance) {
      if (instance?.status !== "active") return null;
      const descriptor = designStudioBindingDescriptorForInstance(instance);
      if (!descriptor || descriptor.lifecycle.state === DESIGN_STUDIO_BINDING_STATES.SUSPENDED) return null;
      const contract = getExact(descriptor.binding);
      return contract
        && contract.identity.archetypeKey === instance.archetype_key
        && contract.identity.recipeKey === instance.recipe_key
        && contract.identity.recipeVersion === String(instance.recipe_version)
        ? contract
        : null;
    },
  };
}

function sealedLifecycle(lifecycle, operatorId, certificationRef, releaseRef) {
  return {
    ...lifecycle,
    state: "sealed",
    sealedAt: "2026-08-01T12:00:00.000Z",
    sealedBy: operatorId,
    certificationRef,
    releaseRef,
    suspendedAt: null,
    suspendedBy: null,
    suspensionReasonCategory: null,
  };
}

function makeFakeModel({
  contracts = [fakeContract(FINAL_HASH), fakeContract(NEXT_HASH)],
  descriptor = null,
  runtimeSiblings = { channelHub: { retained: true }, unrelated: [1, 2, 3] },
  presentationOverrides,
  verse = {},
  instance = {},
  config = {},
  failAudit = false,
  ambiguous = false,
} = {}) {
  const state = {
    verse: {
      verse_id: 42,
      slug: "binding-canary",
      owner_user_id: 7,
      is_predefined: false,
      status: "active",
      ...verse,
    },
    instance: {
      id: "11111111-1111-4111-8111-111111111111",
      verse_id: 42,
      archetype_key: "chat_community",
      recipe_key: "channel_hub",
      recipe_version: "1",
      status: "active",
      runtime_flags: {
        ...structuredClone(runtimeSiblings),
        ...(descriptor ? { designStudio: structuredClone(descriptor) } : {}),
      },
      ...instance,
    },
    config: {
      verse_id: 42,
      config_authority: "canonical",
      config_revision: 4,
      config: {
        schemaVersion: 1,
        identity: {
          archetypeKey: "chat_community",
          recipeKey: "channel_hub",
          recipeVersion: "1",
        },
        ...(presentationOverrides === undefined ? {} : { presentationOverrides }),
      },
      ...config,
    },
    audits: [],
    writes: 0,
    contracts,
    failAudit,
  };

  const model = {
    async readVerseOwnership() { return structuredClone(state.verse); },
    async readActiveRecipeInstances() {
      if (state.instance.status !== "active") return [];
      return ambiguous
        ? [structuredClone(state.instance), { ...structuredClone(state.instance), id: "99999999-9999-4999-8999-999999999999" }]
        : [structuredClone(state.instance)];
    },
    async readCanonicalConfig() { return structuredClone(state.config); },
    async applyBindingLifecycle(params) {
      const current = designStudioBindingDescriptorForInstance(state.instance);
      const currentState = current?.lifecycle.state || "unbound";
      let next = current ? structuredClone(state.instance.runtime_flags.designStudio) : null;
      let replayed = false;
      if (params.action === "bind") {
        if (currentState === "testing" && current.persistedBinding.contractHash === params.nextBinding.contractHash) replayed = true;
        else if (currentState !== "unbound") throw Object.assign(new Error("transition"), { code: "DSB04" });
        else next = testingDescriptor(structuredClone(params.nextBinding));
      } else if (params.action === "unbind") {
        if (currentState !== "testing") throw Object.assign(new Error("transition"), { code: "DSB04" });
        next = null;
      } else if (params.action === "seal") {
        if (currentState === "sealed"
          && current.lifecycle.certificationRef === params.certificationRef
          && current.lifecycle.releaseRef === params.releaseRef) replayed = true;
        else if (currentState !== "testing") throw Object.assign(new Error("transition"), { code: "DSB04" });
        else next.bindingLifecycle = sealedLifecycle(next.bindingLifecycle, params.operatorId, params.certificationRef, params.releaseRef);
      } else if (params.action === "suspend") {
        if (currentState === "suspended") replayed = true;
        else if (currentState !== "sealed") throw Object.assign(new Error("transition"), { code: "DSB04" });
        else next.bindingLifecycle = {
          ...next.bindingLifecycle,
          state: "suspended",
          suspendedAt: "2026-08-01T12:05:00.000Z",
          suspendedBy: params.operatorId,
          suspensionReasonCategory: "operator_emergency",
        };
      } else if (params.action === "resume") {
        if (currentState !== "suspended") throw Object.assign(new Error("transition"), { code: "DSB04" });
        next.bindingLifecycle = {
          ...next.bindingLifecycle,
          state: "sealed",
          suspendedAt: null,
          suspendedBy: null,
          suspensionReasonCategory: null,
        };
      } else if (params.action === "rotate") {
        if (currentState !== "sealed" && currentState !== "suspended") {
          throw Object.assign(new Error("transition"), { code: "DSB04" });
        }
        next = testingDescriptor(structuredClone(params.nextBinding));
      }

      if (replayed) return { replayed: true };
      if (state.failAudit) throw Object.assign(new Error("audit refused"), { code: "23514" });
      const nextFlags = structuredClone(state.instance.runtime_flags);
      if (next) nextFlags.designStudio = next;
      else delete nextFlags.designStudio;
      state.instance.runtime_flags = nextFlags;
      state.writes += 1;
      state.audits.push({ action: params.action, reason: params.reason || null });
      return { replayed: false };
    },
  };
  return { state, model };
}

function serviceFor(harness, contracts = harness.state.contracts) {
  const registry = makeRegistry(contracts);
  return {
    registry,
    service: makeDesignStudioBindingService({
      model: harness.model,
      contractRegistry: registry,
      persistedBindingForContract: persistedBinding,
      canonicalBindingForContract: canonicalBinding,
    }),
  };
}

async function expectCode(promise, code) {
  await assert.rejects(promise, (error) => error instanceof DesignStudioBindingError && error.code === code);
}

test("inspect is public-safe and reports an eligible unbound canary", async () => {
  const harness = makeFakeModel({ contracts: [fakeContract(FINAL_HASH)] });
  const { service } = serviceFor(harness);
  const result = await service.inspect({ verseId: 42 });
  assert.equal(result.bound, false);
  assert.equal(result.lifecycleState, "unbound");
  assert.equal(result.ownerCommandEligible, false);
  assert.equal(result.registryRecognized, false);
  assert.equal(result.presentationStateCompatible, true);
  assert.equal(Object.hasOwn(result, "runtime_flags"), false);
  assert.equal(JSON.stringify(result).includes("operatorId"), false);
  assert.equal(JSON.stringify(result).includes("owner_user_id"), false);
});

test("bind derives the exact final contract, preserves sibling flags, and replays once", async () => {
  const harness = makeFakeModel();
  const { service, registry } = serviceFor(harness);
  const dry = await service.mutate({ action: "bind", verseId: 42, expectedContractHash: FINAL_HASH });
  assert.equal(dry.dryRun, true);
  assert.equal(harness.state.writes, 0);

  const first = await service.mutate({
    action: "bind", verseId: 42, expectedContractHash: FINAL_HASH,
    operatorId: "release-operator", dryRun: false,
  });
  assert.equal(first.inspect.lifecycleState, "testing");
  assert.equal(first.inspect.binding.recipeVersion, 1);
  assert.equal(first.inspect.binding.contractHash, FINAL_HASH);
  assert.deepEqual(harness.state.instance.runtime_flags.channelHub, { retained: true });
  assert.deepEqual(harness.state.instance.runtime_flags.unrelated, [1, 2, 3]);
  assert.equal(registry.resolveForRecipeInstance(harness.state.instance)?.identity.contractHash, FINAL_HASH);

  const replay = await service.mutate({
    action: "bind", verseId: 42, expectedContractHash: FINAL_HASH,
    operatorId: "release-operator", dryRun: false,
  });
  assert.equal(replay.replayed, true);
  assert.equal(harness.state.writes, 1);
  assert.equal(harness.state.audits.length, 1);
});

test("unknown, provisional, wrong-schema, draft, deprecated, and test-only contracts fail closed", async () => {
  const badContracts = [
    fakeContract(`sha256:${"2".repeat(64)}`, { status: "draft" }),
    fakeContract(`sha256:${"3".repeat(64)}`, { status: "deprecated" }),
    fakeContract(`sha256:${"4".repeat(64)}`, { testOnly: true }),
    fakeContract(`sha256:${"5".repeat(64)}`, { contractSchemaVersion: "9.0.0", canonicalEligible: false }),
  ];
  const harness = makeFakeModel({ contracts: [fakeContract(FINAL_HASH), ...badContracts] });
  const { service } = serviceFor(harness);
  for (const hash of [PROVISIONAL_HASH, `sha256:${"9".repeat(64)}`, ...badContracts.map((c) => c.identity.contractHash)]) {
    await expectCode(service.mutate({ action: "bind", verseId: 42, expectedContractHash: hash }), "unknown_contract");
  }
  assert.equal(harness.state.writes, 0);
});

test("wrong Verse classes and recipe identities refuse before mutation", async () => {
  const cases = [
    [{ verse: { verse_id: 99 } }, "not_found"],
    [{ verse: { is_predefined: true } }, "predefined_verse"],
    [{ verse: { status: "archived" } }, "inactive_verse"],
    [{ config: { config_authority: "legacy" } }, "pinned_legacy"],
    [{ instance: { status: "archived" } }, "missing_recipe_instance"],
    [{ instance: { recipe_key: "reader" } }, "incompatible_recipe_instance"],
    [{ instance: { recipe_version: "2" } }, "incompatible_recipe_instance"],
    [{ ambiguous: true }, "ambiguous_recipe_instance"],
  ];
  for (const [overrides, code] of cases) {
    const harness = makeFakeModel(overrides);
    const { service } = serviceFor(harness);
    await expectCode(service.mutate({ action: "bind", verseId: 42, expectedContractHash: FINAL_HASH }), code);
    assert.equal(harness.state.writes, 0);
  }
});

test("compatible dormant values require acknowledgement; unbind preserves their Config Core region", async () => {
  const document = applyPresentationOverrideOperations(
    createEmptyPresentationOverrides(realContract),
    [{
      operation: "set",
      scope: { kind: "verse", surfaceKey: "context_pane" },
      propertyKey: "islandBackground",
      value: "#1E1E24",
    }],
    realContract,
  );
  const region = encodePresentationConfigRegion(document);
  const harness = makeFakeModel({
    contracts: [realContract],
    presentationOverrides: region,
  });
  const registry = PRODUCTION_SHAPE_CONTRACT_REGISTRY;
  const service = makeDesignStudioBindingService({ model: harness.model, contractRegistry: registry });
  await expectCode(service.mutate({ action: "bind", verseId: 42, expectedContractHash: FINAL_HASH }), "dormant_overrides_ack_required");
  await service.mutate({
    action: "bind", verseId: 42, expectedContractHash: FINAL_HASH,
    acknowledgeDormantOverrides: true, operatorId: "release-operator", dryRun: false,
  });
  await service.mutate({
    action: "unbind", verseId: 42, expectedContractHash: FINAL_HASH,
    reason: "canary rollback", operatorId: "release-operator", dryRun: false,
  });
  assert.deepEqual(harness.state.config.config.presentationOverrides, region);
  assert.equal(harness.state.instance.runtime_flags.designStudio, undefined);
  assert.deepEqual(harness.state.instance.runtime_flags.channelHub, { retained: true });
});

test("seal, suspend, and resume preserve coordinates and seal lineage; ordinary unbind stays forbidden", async () => {
  const contract = fakeContract(FINAL_HASH);
  const harness = makeFakeModel({ descriptor: testingDescriptor(persistedBinding(contract)) });
  const { service, registry } = serviceFor(harness);
  const sealed = await service.mutate({
    action: "seal", verseId: 42, expectedContractHash: FINAL_HASH,
    certificationRef: "cert/dsr5/canary-42", releaseRef: "2c030330",
    operatorId: "release-operator", dryRun: false,
  });
  assert.equal(sealed.inspect.lifecycleState, "sealed");
  assert.equal(sealed.inspect.certificationRef, "cert/dsr5/canary-42");
  assert.equal(sealed.inspect.releaseRef, "2c030330");
  assert.equal(sealed.inspect.binding.contractHash, FINAL_HASH);
  const sealedReplay = await service.mutate({
    action: "seal", verseId: 42, expectedContractHash: FINAL_HASH,
    certificationRef: "cert/dsr5/canary-42", releaseRef: "2c030330",
    operatorId: "release-operator", dryRun: false,
  });
  assert.equal(sealedReplay.replayed, true);
  assert.equal(harness.state.audits.filter((entry) => entry.action === "seal").length, 1);
  await expectCode(service.mutate({
    action: "unbind", verseId: 42, expectedContractHash: FINAL_HASH,
    reason: "not allowed", operatorId: "release-operator", dryRun: false,
  }), "transition_forbidden");

  const sealSnapshot = structuredClone(harness.state.instance.runtime_flags.designStudio.bindingLifecycle);
  const suspended = await service.mutate({
    action: "suspend", verseId: 42, reason: "renderer incident",
    operatorId: "incident-operator", dryRun: false,
  });
  assert.equal(suspended.inspect.lifecycleState, "suspended");
  assert.equal(suspended.inspect.ownerCommandEligible, false);
  assert.equal(suspended.inspect.suspensionReasonCategory, "operator_emergency");
  assert.equal(registry.resolveForRecipeInstance(harness.state.instance), null);
  assert.equal(suspended.inspect.binding.contractHash, FINAL_HASH);

  const resumed = await service.mutate({
    action: "resume", verseId: 42, operatorId: "incident-operator", dryRun: false,
  });
  assert.equal(resumed.inspect.lifecycleState, "sealed");
  assert.equal(resumed.inspect.sealedAt, sealSnapshot.sealedAt);
  assert.equal(resumed.inspect.certificationRef, sealSnapshot.certificationRef);
  assert.equal(resumed.inspect.releaseRef, sealSnapshot.releaseRef);
  assert.equal(registry.resolveForRecipeInstance(harness.state.instance)?.identity.contractHash, FINAL_HASH);
  assert.deepEqual(harness.state.instance.runtime_flags.unrelated, [1, 2, 3]);
});

test("rotation is sealed-only, stale-safe, successor-registered, and returns to testing", async () => {
  const current = fakeContract(FINAL_HASH);
  const successor = fakeContract(NEXT_HASH);
  const descriptor = testingDescriptor(persistedBinding(current));
  descriptor.bindingLifecycle = sealedLifecycle(descriptor.bindingLifecycle, "op", "cert-a", "release-a");
  const harness = makeFakeModel({ contracts: [current, successor], descriptor });
  const { service } = serviceFor(harness);
  await expectCode(service.mutate({
    action: "rotate", verseId: 42, expectedContractHash: PROVISIONAL_HASH,
    nextContractHash: NEXT_HASH, reason: "architecture successor",
  }), "stale_contract");
  await expectCode(service.mutate({
    action: "rotate", verseId: 42, expectedContractHash: FINAL_HASH,
    nextContractHash: `sha256:${"c".repeat(64)}`, reason: "architecture successor",
  }), "unknown_contract");
  const rotated = await service.mutate({
    action: "rotate", verseId: 42, expectedContractHash: FINAL_HASH,
    nextContractHash: NEXT_HASH, reason: "architecture successor",
    operatorId: "architecture-operator", dryRun: false,
  });
  assert.equal(rotated.inspect.lifecycleState, "testing");
  assert.equal(rotated.inspect.binding.contractHash, NEXT_HASH);
  assert.equal(rotated.inspect.sealedAt, null);
  assert.deepEqual(harness.state.instance.runtime_flags.unrelated, [1, 2, 3]);
});

test("incompatible durable overrides block rotation with zero mutation", async () => {
  const current = fakeContract(FINAL_HASH);
  const successor = fakeContract(NEXT_HASH);
  const descriptor = testingDescriptor(persistedBinding(current));
  descriptor.bindingLifecycle = sealedLifecycle(descriptor.bindingLifecycle, "op", "cert-a", "release-a");
  const harness = makeFakeModel({
    contracts: [current, successor],
    descriptor,
    presentationOverrides: { schemaVersion: 999, encoding: "invalid", chunks: ["{}"] },
  });
  const { service } = serviceFor(harness);
  const before = structuredClone(harness.state.instance.runtime_flags);
  await expectCode(service.mutate({
    action: "rotate", verseId: 42, expectedContractHash: FINAL_HASH,
    nextContractHash: NEXT_HASH, reason: "architecture successor",
    operatorId: "architecture-operator", dryRun: false,
  }), "incompatible_presentation_state");
  assert.deepEqual(harness.state.instance.runtime_flags, before);
  assert.equal(harness.state.audits.length, 0);
});

test("concurrent changed seal contenders produce one winner", async () => {
  const current = fakeContract(FINAL_HASH);
  const harness = makeFakeModel({ descriptor: testingDescriptor(persistedBinding(current)) });
  const { service } = serviceFor(harness);
  const settled = await Promise.allSettled([
    service.mutate({
      action: "seal", verseId: 42, expectedContractHash: FINAL_HASH,
      certificationRef: "cert-one", releaseRef: "release-one",
      operatorId: "operator-one", dryRun: false,
    }),
    service.mutate({
      action: "seal", verseId: 42, expectedContractHash: FINAL_HASH,
      certificationRef: "cert-two", releaseRef: "release-two",
      operatorId: "operator-two", dryRun: false,
    }),
  ]);
  assert.equal(settled.filter((entry) => entry.status === "fulfilled").length, 1);
  assert.equal(settled.filter((entry) => entry.status === "rejected").length, 1);
  assert.equal(harness.state.writes, 1);
  assert.equal(harness.state.audits.length, 1);
});

test("audit failure creates no partial lifecycle mutation", async () => {
  const harness = makeFakeModel({ failAudit: true });
  const { service } = serviceFor(harness);
  const before = structuredClone(harness.state.instance.runtime_flags);
  await expectCode(service.mutate({
    action: "bind", verseId: 42, expectedContractHash: FINAL_HASH,
    operatorId: "release-operator", dryRun: false,
  }), "dependency_unavailable");
  assert.deepEqual(harness.state.instance.runtime_flags, before);
  assert.equal(harness.state.audits.length, 0);
});

test("production Command/runtime resolution treats testing and sealed as live, suspended and unbound as absent", async () => {
  const persisted = testingDesignStudioBindingDescriptor(realContract);
  const state = {
    instance: {
      id: "ri-runtime",
      verse_id: 42,
      status: "active",
      archetype_key: "chat_community",
      recipe_key: "channel_hub",
      recipe_version: "1",
      runtime_flags: { designStudio: structuredClone(persisted) },
    },
  };
  const model = {
    async readVerseOwnership() { return { exists: true, ownerUserId: 7, isPredefined: false }; },
    async readActiveMembership() { return { status: "active", role: "owner" }; },
    async readActiveRecipeInstance() { return structuredClone(state.instance); },
    async readVerseConfigFull() {
      return {
        config_authority: "canonical",
        config_revision: 1,
        config: {
          schemaVersion: 1,
          identity: { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "1" },
        },
      };
    },
    async readResourceById() { return null; },
    async readResourcesByIds() { return []; },
  };
  const studio = makeDesignStudioService({ model, contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY });
  assert.ok(await studio.commandDescriptor({ verseId: 42, actorUserId: 7 }));
  assert.ok(await studio.runtimePresentation({ verseId: 42 }));

  state.instance.runtime_flags.designStudio.bindingLifecycle = sealedLifecycle(
    state.instance.runtime_flags.designStudio.bindingLifecycle,
    "operator",
    "cert/runtime",
    "release/runtime",
  );
  assert.ok(await studio.commandDescriptor({ verseId: 42, actorUserId: 7 }));
  assert.ok(await studio.runtimePresentation({ verseId: 42 }));

  state.instance.runtime_flags.designStudio.bindingLifecycle = {
    ...state.instance.runtime_flags.designStudio.bindingLifecycle,
    state: "suspended",
    suspendedAt: "2026-08-01T12:05:00.000Z",
    suspendedBy: "operator",
    suspensionReasonCategory: "operator_emergency",
  };
  assert.equal(await studio.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);
  assert.equal(await studio.runtimePresentation({ verseId: 42 }), null);

  delete state.instance.runtime_flags.designStudio;
  assert.equal(await studio.commandDescriptor({ verseId: 42, actorUserId: 7 }), null);
  assert.equal(await studio.runtimePresentation({ verseId: 42 }), null);
});

test("the public recipe projection and CLI contain no client binding writer", () => {
  const projection = fs.readFileSync(new URL("../verseArch/channelHub/presentationSelection.js", import.meta.url), "utf8");
  const cli = fs.readFileSync(new URL("../scripts/ops/designStudioBinding.mjs", import.meta.url), "utf8");
  const model = fs.readFileSync(new URL("../verseArch/designStudio/designStudioBindingModel.js", import.meta.url), "utf8");
  assert.doesNotMatch(projection, /runtime_flags\s*:/);
  assert.match(projection, /Object\.hasOwn|omit|Self-Verse persistence boundary/i);
  assert.doesNotMatch(cli, /\.from\(["']verse_recipe_instances/);
  assert.doesNotMatch(cli, /runtime_flags/);
  assert.match(model, /apply_design_studio_binding_lifecycle/);
  assert.doesNotMatch(model, /\.update\(/);
  assert.match(cli, /confirm-architecture-change/);
});

test("the current persisted binding is numeric while the contract-facing binding remains unchanged", () => {
  const persisted = persistedShapeContractBinding(realContract);
  assert.equal(persisted.recipeVersion, 1);
  assert.equal(typeof persisted.recipeVersion, "number");
  assert.equal(shapeContractBinding(realContract).recipeVersion, "1");
  assert.equal(persisted.contractHash, FINAL_HASH);
});
