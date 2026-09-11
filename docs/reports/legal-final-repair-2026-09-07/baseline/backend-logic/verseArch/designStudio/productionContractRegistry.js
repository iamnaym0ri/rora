import { createShapeContractRegistry } from "../shapeContracts/shapeContractRegistry.js";
import { createDesignStudioRegistryAuthorities } from "../shapeContracts/registryAuthorities.js";
import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import {
  channelHubContractInput,
} from "./core/recipes/channelHub/channelHubShapeContract.mjs";
import {
  channelHubContractV2Input,
} from "./core/recipes/channelHub/channelHubShapeContractV2.mjs";
import {
  readerContractInput,
} from "./core/recipes/reader/readerShapeContract.mjs";
import {
  readerV2ContractInput,
} from "./core/recipes/reader/readerShapeContractV2.mjs";
import {
  showcaseContractInput,
} from "./core/recipes/showcase/showcaseShapeContract.mjs";
import {
  showcaseContractV2Input,
} from "./core/recipes/showcase/showcaseShapeContractV2.mjs";
import { DesignStudioError } from "./designStudioErrors.js";
import {
  DESIGN_STUDIO_BINDING_STATES,
  designStudioBindingDescriptorForInstance,
} from "./designStudioBindingLifecycle.js";

export function recipeInstanceShapeContractBinding(instance) {
  return designStudioBindingDescriptorForInstance(instance)?.binding || null;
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
      const descriptor = designStudioBindingDescriptorForInstance(instance);
      if (
        !descriptor
        || descriptor.lifecycle.state === DESIGN_STUDIO_BINDING_STATES.SUSPENDED
      ) return null;
      const binding = descriptor.binding;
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

// DS-R5 — the first real registered recipe contract, and its reviewed
// successor.
//
// Registration is SOURCE authority only. It stamps nothing: no recipe instance
// gains `runtime_flags.designStudio`, and `resolveForRecipeInstance` returns
// null for every instance that does not already carry an exact binding. Every
// current Channel Hub Verse therefore stays unbound, receives no Design Studio
// command, and behaves exactly as it did before this change. Activation is a
// separately reviewed release step.
//
// BOTH contracts are registered, and that is the point of a successor rather
// than an edit. The registry is keyed by the COMPLETE binding, contract hash
// included, so the two can never be confused for one another: anything ever
// bound to `sha256:5c820bd9…` keeps resolving to exactly those bytes, and the
// v2 identity is reachable only by an instance that has been deliberately
// stamped with `sha256:a6862aa5…`. Nothing in this file performs that stamping.
// Which hash a Verse should carry is an operator decision, made with the
// handoff recorded in the creative-freedom report — not by importing this
// module.
//
// The Reader contracts join on exactly the same terms. Reader v2 is a
// successor, never an in-place edit: v1 remains registered for exact historical
// resolution, and neither entry stamps a live instance.
// family, not a Channel Hub successor: the registry is keyed by the complete
// binding — archetype, recipe, version and contract hash — so the three entries
// can never be confused, and `resolveForRecipeInstance` still returns null for
// every instance that does not already carry an exact binding. No Reader Verse
// is stamped by this file; verses 183, 189 and 190 are untouched, and binding
// remains an explicit operator step.
export const PRODUCTION_SHAPE_CONTRACT_REGISTRY =
  createProductionShapeContractRegistry([
    channelHubContractInput(),
    channelHubContractV2Input(),
    readerContractInput(),
    readerV2ContractInput(),
    showcaseContractInput(),
    showcaseContractV2Input(),
  ]);
