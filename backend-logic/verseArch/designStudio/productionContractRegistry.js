import { createShapeContractRegistry } from "../shapeContracts/shapeContractRegistry.js";
import { createDesignStudioRegistryAuthorities } from "../shapeContracts/registryAuthorities.js";
import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import {
  channelHubContractInput,
} from "../../../shared/designStudio/recipes/channelHub/channelHubShapeContract.mjs";
import { DesignStudioError } from "./designStudioErrors.js";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exactBinding(input) {
  if (!isPlainObject(input)) return null;
  const required = [
    "archetypeKey",
    "recipeKey",
    "recipeVersion",
    "contractSchemaVersion",
    "presentationCapabilityVersion",
    "contractHash",
  ];
  const keys = Object.keys(input).sort();
  if (
    keys.length !== required.length
    || required.some((key) => !keys.includes(key) || typeof input[key] !== "string" || !input[key])
  ) {
    return null;
  }
  return Object.freeze(Object.fromEntries(required.map((key) => [key, input[key]])));
}

export function recipeInstanceShapeContractBinding(instance) {
  const designStudio = isPlainObject(instance?.runtime_flags?.designStudio)
    ? instance.runtime_flags.designStudio
    : null;
  if (
    !designStudio
    || designStudio.schemaVersion !== 1
    || Object.keys(designStudio).some((key) =>
      key !== "schemaVersion" && key !== "shapeContractBinding")
  ) {
    return null;
  }
  return exactBinding(designStudio.shapeContractBinding);
}

export function createProductionShapeContractRegistry(
  inputs = [],
  {
    registryAuthorities = createDesignStudioRegistryAuthorities({ eligibility: "production" }),
  } = {},
) {
  const registry = createShapeContractRegistry(inputs, {
    ...registryAuthorities,
    purpose: "canonical_runtime",
  });
  for (const contract of registry.list()) {
    if (
      contract.identity.status !== "frozen"
      || contract.metadata.testOnly !== false
      || contract.metadata.freezeState.canonicalEligible !== true
      || contract.metadata.freezeState.newInstanceEligible !== true
      || registryAuthorities.contractRegistryAuthority.supports(contract) !== true
    ) {
      throw new DesignStudioError("design_studio_unavailable");
    }
  }

  return Object.freeze({
    list: registry.list,
    getExact: registry.getExact,
    resolveForRecipeInstance(instance) {
      if (!instance || instance.status !== "active") return null;
      const binding = recipeInstanceShapeContractBinding(instance);
      if (!binding) return null;
      const contract = registry.getExact(binding);
      if (!contract) return null;
      if (
        contract.identity.archetypeKey !== instance.archetype_key
        || contract.identity.recipeKey !== instance.recipe_key
        || contract.identity.recipeVersion !== String(instance.recipe_version || "1")
      ) {
        return null;
      }
      const canonicalBinding = shapeContractBinding(contract);
      return Object.keys(canonicalBinding).every((key) =>
        canonicalBinding[key] === binding[key])
        ? contract
        : null;
    },
  });
}

// DS-R5 — the first real registered recipe contract.
//
// Registration is SOURCE authority only. It stamps nothing: no recipe instance
// gains `runtime_flags.designStudio`, and `resolveForRecipeInstance` returns
// null for every instance that does not already carry an exact binding. Every
// current Channel Hub Verse therefore stays unbound, receives no Design Studio
// command, and behaves exactly as it did before this change. Activation is a
// separately reviewed release step.
export const PRODUCTION_SHAPE_CONTRACT_REGISTRY =
  createProductionShapeContractRegistry([channelHubContractInput()]);

