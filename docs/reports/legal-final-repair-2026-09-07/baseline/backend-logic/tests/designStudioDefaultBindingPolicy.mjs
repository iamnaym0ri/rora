import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  createDesignStudioDefaultBindingPolicy,
  defaultDesignStudioRuntimeFlagsForRecipeInstance,
} from "../verseArch/designStudio/designStudioDefaultBindingPolicy.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";

const channelHubIdentity = Object.freeze({
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: "1",
  instanceStatus: "active",
  isPredefined: false,
  isSynthetic: false,
});
const readerIdentity = Object.freeze({
  archetypeKey: "editorial_journal",
  recipeKey: "reader",
  recipeVersion: "1",
  instanceStatus: "active",
  isPredefined: false,
  isSynthetic: false,
});
const showcaseIdentity = Object.freeze({
  archetypeKey: "gallery_showcase",
  recipeKey: "showcase_wall",
  recipeVersion: "1",
  instanceStatus: "active",
  isPredefined: false,
  isSynthetic: false,
});

function productionDefaultEntries() {
  return [channelHubIdentity, readerIdentity, showcaseIdentity].map((identity) => ({
    ...identity,
    contractHash: defaultDesignStudioRuntimeFlagsForRecipeInstance(identity)
      .designStudio.shapeContractBinding.contractHash,
  }));
}

test("the production default is the exact healthy Verse 151 contract identity", () => {
  const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance(channelHubIdentity);
  const binding = flags.designStudio.shapeContractBinding;
  const recognized = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(binding);
  assert.deepEqual(Object.keys(flags), ["designStudio"]);
  assert.equal(flags.designStudio.schemaVersion, 1);
  assert.equal(flags.designStudio.bindingLifecycle.state, "testing");
  assert.equal(flags.designStudio.shapeContractBinding.archetypeKey, "chat_community");
  assert.equal(flags.designStudio.shapeContractBinding.recipeKey, "channel_hub");
  assert.equal(flags.designStudio.shapeContractBinding.recipeVersion, 1);
  assert.equal(flags.designStudio.shapeContractBinding.contractSchemaVersion, "1.3.0");
  assert.equal(flags.designStudio.shapeContractBinding.presentationCapabilityVersion, "1.1.0");
  assert.ok(recognized);
  assert.equal(recognized.identity.status, "frozen");
  assert.equal(recognized.metadata.testOnly, false);
  assert.equal(recognized.metadata.freezeState.canonicalEligible, true);
  assert.equal(recognized.metadata.freezeState.newInstanceEligible, true);

  const second = defaultDesignStudioRuntimeFlagsForRecipeInstance(channelHubIdentity);
  assert.deepEqual(second, flags);
  assert.notEqual(second, flags);
  assert.notEqual(second.designStudio, flags.designStudio);
});

test("the Reader production default is the exact certified successor contract", () => {
  const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance(readerIdentity);
  const binding = flags.designStudio.shapeContractBinding;
  const recognized = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(binding);
  assert.deepEqual(Object.keys(flags), ["designStudio"]);
  assert.equal(flags.designStudio.schemaVersion, 1);
  assert.equal(flags.designStudio.bindingLifecycle.state, "testing");
  assert.equal(binding.archetypeKey, "editorial_journal");
  assert.equal(binding.recipeKey, "reader");
  assert.equal(binding.recipeVersion, 1);
  assert.equal(binding.contractSchemaVersion, "1.3.0");
  assert.equal(binding.presentationCapabilityVersion, "1.1.0");
  assert.equal(
    binding.contractHash,
    "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25",
  );
  assert.ok(recognized);
  assert.equal(recognized.identity.status, "frozen");
  assert.equal(recognized.metadata.testOnly, false);
  assert.equal(recognized.metadata.freezeState.canonicalEligible, true);
  assert.equal(recognized.metadata.freezeState.newInstanceEligible, true);
});

test("the Showcase production default is the exact frozen contract in testing", () => {
  const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance(showcaseIdentity);
  const binding = flags.designStudio.shapeContractBinding;
  const recognized = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(binding);
  assert.deepEqual(Object.keys(flags), ["designStudio"]);
  assert.equal(flags.designStudio.schemaVersion, 1);
  assert.equal(flags.designStudio.bindingLifecycle.state, "testing");
  assert.equal(binding.archetypeKey, "gallery_showcase");
  assert.equal(binding.recipeKey, "showcase_wall");
  assert.equal(binding.recipeVersion, 1);
  assert.equal(binding.contractSchemaVersion, "1.3.0");
  assert.equal(binding.presentationCapabilityVersion, "1.1.0");
  assert.equal(
    binding.contractHash,
    "sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936",
  );
  assert.ok(recognized);
  assert.equal(recognized.identity.status, "frozen");
  assert.equal(recognized.metadata.testOnly, false);
  assert.equal(recognized.metadata.freezeState.canonicalEligible, true);
  assert.equal(recognized.metadata.freezeState.newInstanceEligible, true);
});

test("unsupported, predefined, synthetic, and inactive identities remain unbound", () => {
  const cases = [
    {},
    { instanceStatus: "active" },
    { ...channelHubIdentity, recipeKey: "future_recipe" },
    { ...channelHubIdentity, recipeVersion: "2" },
    { ...readerIdentity, recipeVersion: "2" },
    { ...showcaseIdentity, recipeVersion: "2" },
    { ...channelHubIdentity, isPredefined: true },
    { ...readerIdentity, isPredefined: true },
    { ...showcaseIdentity, isPredefined: true },
    { ...channelHubIdentity, isSynthetic: true },
    { ...readerIdentity, isSynthetic: true },
    { ...showcaseIdentity, isSynthetic: true },
    { ...channelHubIdentity, instanceStatus: "archived" },
    { ...readerIdentity, instanceStatus: "archived" },
    { ...showcaseIdentity, instanceStatus: "archived" },
    { ...channelHubIdentity, instanceStatus: "failed" },
  ];
  for (const identity of cases) {
    assert.deepEqual(defaultDesignStudioRuntimeFlagsForRecipeInstance(identity), {});
  }
});

test("missing, duplicate, or unrecognized default policy entries fail at construction", () => {
  const defaults = productionDefaultEntries();
  const referenceBinding = defaultDesignStudioRuntimeFlagsForRecipeInstance(channelHubIdentity)
    .designStudio.shapeContractBinding;
  const referenceHash = referenceBinding.contractHash;
  const referenceContract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(referenceBinding);
  const driftedContract = {
    ...referenceContract,
    metadata: {
      ...referenceContract.metadata,
      freezeState: {
        ...referenceContract.metadata.freezeState,
        newInstanceEligible: false,
      },
    },
  };
  assert.throws(() => createDesignStudioDefaultBindingPolicy({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    entries: [],
  }), /missing a required recipe identity/);
  assert.throws(() => createDesignStudioDefaultBindingPolicy({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    entries: [
      { ...channelHubIdentity, contractHash: `sha256:${"f".repeat(64)}` },
      defaults[1],
      defaults[2],
    ],
  }), /not production-recognized/);
  assert.throws(() => createDesignStudioDefaultBindingPolicy({
    contractRegistry: {
      list: () => PRODUCTION_SHAPE_CONTRACT_REGISTRY.list().map((contract) =>
        contract === referenceContract ? driftedContract : contract),
      getExact: (binding) => binding.contractHash === referenceHash
        ? driftedContract
        : PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(binding),
    },
    entries: defaults,
  }), /not production-eligible/);
  assert.throws(() => createDesignStudioDefaultBindingPolicy({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    entries: [
      defaults[0],
      defaults[0],
      defaults[1],
      defaults[2],
    ],
  }), /duplicate recipe identity/);
  assert.throws(() => createDesignStudioDefaultBindingPolicy({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    entries: [
      { ...channelHubIdentity, contractHash: "not-a-hash" },
      defaults[1],
      defaults[2],
    ],
  }), /policy is invalid/);
});

test("changing the future default cannot rewrite an existing binding descriptor", () => {
  const existing = defaultDesignStudioRuntimeFlagsForRecipeInstance(channelHubIdentity);
  const existingHash = existing.designStudio.shapeContractBinding.contractHash;
  const successor = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list().find((contract) =>
    contract.identity.archetypeKey === channelHubIdentity.archetypeKey
    && contract.identity.recipeKey === channelHubIdentity.recipeKey
    && contract.identity.recipeVersion === channelHubIdentity.recipeVersion
    && contract.identity.contractHash !== existingHash);
  assert.ok(successor);
  const successorPolicy = createDesignStudioDefaultBindingPolicy({
    contractRegistry: PRODUCTION_SHAPE_CONTRACT_REGISTRY,
    entries: [
      { ...channelHubIdentity, contractHash: successor.identity.contractHash },
      productionDefaultEntries()[1],
      productionDefaultEntries()[2],
    ],
  });
  const future = successorPolicy.runtimeFlagsForRecipeInstance(channelHubIdentity);
  assert.equal(existing.designStudio.shapeContractBinding.contractHash, existingHash);
  assert.equal(future.designStudio.shapeContractBinding.contractHash, successor.identity.contractHash);
  assert.equal(existing.designStudio.shapeContractBinding.contractHash, existingHash);
});

test("the policy is code-only and both canonical instance-birth paths consume it", () => {
  const policySource = fs.readFileSync(new URL("../verseArch/designStudio/designStudioDefaultBindingPolicy.js", import.meta.url), "utf8");
  const verseSource = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
  const recipeSource = fs.readFileSync(new URL("../verseArch/services/recipeInstanceService.js", import.meta.url), "utf8");
  assert.doesNotMatch(policySource, /supabase|\.from\(|\.rpc\(/);
  assert.match(policySource, /PRODUCTION_SHAPE_CONTRACT_REGISTRY/);
  assert.match(verseSource, /runtime_flags:\s+recipeRuntimeFlags/);
  assert.match(verseSource, /runtimeFlags:\s+recipeRuntimeFlags/);
  assert.match(verseSource, /recipeInstancePayload[\s\S]*defaultDesignStudioRuntimeFlagsForRecipeInstance/);
  assert.match(recipeSource, /runtimeFlags = \{\}/);
});
