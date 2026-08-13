import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import {
  persistedShapeContractBinding,
  testingDesignStudioBindingDescriptor,
} from "./designStudioBindingLifecycle.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "./productionContractRegistry.js";

const CHANNEL_HUB_V1_CONTRACT_HASH =
  "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c";
const READER_V1_CONTRACT_HASH =
  "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25";
const SHOWCASE_V1_CONTRACT_HASH =
  "sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936";

const DEFAULT_BINDINGS = Object.freeze([
  Object.freeze({
    archetypeKey: "chat_community",
    recipeKey: "channel_hub",
    recipeVersion: "1",
    contractHash: CHANNEL_HUB_V1_CONTRACT_HASH,
  }),
  Object.freeze({
    archetypeKey: "editorial_journal",
    recipeKey: "reader",
    recipeVersion: "1",
    contractHash: READER_V1_CONTRACT_HASH,
  }),
  Object.freeze({
    archetypeKey: "gallery_showcase",
    recipeKey: "showcase_wall",
    recipeVersion: "1",
    contractHash: SHOWCASE_V1_CONTRACT_HASH,
  }),
]);

const REQUIRED_DEFAULT_IDENTITIES = Object.freeze([
  Object.freeze({
    archetypeKey: "chat_community",
    recipeKey: "channel_hub",
    recipeVersion: "1",
  }),
  Object.freeze({
    archetypeKey: "editorial_journal",
    recipeKey: "reader",
    recipeVersion: "1",
  }),
  Object.freeze({
    archetypeKey: "gallery_showcase",
    recipeKey: "showcase_wall",
    recipeVersion: "1",
  }),
]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedKey(value) {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= 128
    && !value.includes("\u0000");
}

function identityKey({ archetypeKey, recipeKey, recipeVersion }) {
  return `${archetypeKey}\u0000${recipeKey}\u0000${recipeVersion}`;
}

function normalizePolicyIdentity(input) {
  if (!isPlainObject(input)) return null;
  const archetypeKey = String(input.archetypeKey || "").trim();
  const recipeKey = String(input.recipeKey || "").trim();
  const recipeVersion = String(input.recipeVersion || "").trim();
  if (!boundedKey(archetypeKey) || !boundedKey(recipeKey) || !boundedKey(recipeVersion)) return null;
  return Object.freeze({ archetypeKey, recipeKey, recipeVersion });
}

function cloneRuntimeFlags(descriptor) {
  return {
    designStudio: structuredClone(descriptor),
  };
}

export function createDesignStudioDefaultBindingPolicy({
  contractRegistry = PRODUCTION_SHAPE_CONTRACT_REGISTRY,
  entries = DEFAULT_BINDINGS,
} = {}) {
  if (!contractRegistry || typeof contractRegistry.list !== "function" || typeof contractRegistry.getExact !== "function") {
    throw new Error("Design Studio default binding registry is unavailable.");
  }
  if (!Array.isArray(entries)) {
    throw new Error("Design Studio default binding policy is invalid.");
  }

  const descriptors = new Map();
  for (const rawEntry of entries) {
    const identity = normalizePolicyIdentity(rawEntry);
    const contractHash = typeof rawEntry?.contractHash === "string" ? rawEntry.contractHash : "";
    if (!identity || !/^sha256:[0-9a-f]{64}$/.test(contractHash)) {
      throw new Error("Design Studio default binding policy is invalid.");
    }
    const key = identityKey(identity);
    if (descriptors.has(key)) {
      throw new Error("Design Studio default binding policy contains a duplicate recipe identity.");
    }

    const matches = contractRegistry.list().filter((contract) =>
      contract.identity.archetypeKey === identity.archetypeKey
      && contract.identity.recipeKey === identity.recipeKey
      && contract.identity.recipeVersion === identity.recipeVersion
      && contract.identity.contractHash === contractHash);
    if (matches.length !== 1) {
      throw new Error("Design Studio default binding is not production-recognized.");
    }
    const contract = matches[0];
    if (
      contract.identity.status !== "frozen"
      || contract.metadata?.testOnly !== false
      || contract.metadata?.freezeState?.canonicalEligible !== true
      || contract.metadata?.freezeState?.newInstanceEligible !== true
      || contractRegistry.getExact(shapeContractBinding(contract)) !== contract
    ) {
      throw new Error("Design Studio default binding is not production-eligible.");
    }
    const persistedBinding = persistedShapeContractBinding(contract);
    const descriptor = testingDesignStudioBindingDescriptor(contract);
    if (!persistedBinding || !descriptor || persistedBinding.contractHash !== contractHash) {
      throw new Error("Design Studio default binding descriptor is invalid.");
    }
    descriptors.set(key, descriptor);
  }
  for (const requiredIdentity of REQUIRED_DEFAULT_IDENTITIES) {
    if (!descriptors.has(identityKey(requiredIdentity))) {
      throw new Error("Design Studio default binding policy is missing a required recipe identity.");
    }
  }

  function descriptorForRecipeInstance(input) {
    const identity = normalizePolicyIdentity(input);
    if (
      !identity
      || input?.isPredefined === true
      || input?.isSynthetic === true
      || input?.instanceStatus !== "active"
    ) {
      return null;
    }
    const descriptor = descriptors.get(identityKey(identity));
    return descriptor ? structuredClone(descriptor) : null;
  }

  function runtimeFlagsForRecipeInstance(input) {
    const descriptor = descriptorForRecipeInstance(input);
    return descriptor ? cloneRuntimeFlags(descriptor) : {};
  }

  return Object.freeze({
    descriptorForRecipeInstance,
    runtimeFlagsForRecipeInstance,
  });
}

export const designStudioDefaultBindingPolicy = createDesignStudioDefaultBindingPolicy();

export function defaultDesignStudioRuntimeFlagsForRecipeInstance(input) {
  return designStudioDefaultBindingPolicy.runtimeFlagsForRecipeInstance(input);
}
