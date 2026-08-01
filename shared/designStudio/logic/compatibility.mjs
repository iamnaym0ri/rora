import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import { isValidatedShapeContract } from "./shapeContractSchema.mjs";
import { NO_COMPATIBILITY_UPGRADES } from "./compatibilityUpgrades.mjs";

export function shapeContractBinding(contract) {
  if (!isValidatedShapeContract(contract)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path: "$" });
  }
  return Object.freeze({
    archetypeKey: contract.identity.archetypeKey,
    recipeKey: contract.identity.recipeKey,
    recipeVersion: contract.identity.recipeVersion,
    contractSchemaVersion: contract.identity.contractSchemaVersion,
    presentationCapabilityVersion: contract.identity.presentationCapabilityVersion,
    contractHash: contract.identity.contractHash,
  });
}

export function bindingsMatch(left, right) {
  return !!left && !!right
    && left.archetypeKey === right.archetypeKey
    && left.recipeKey === right.recipeKey
    && left.recipeVersion === right.recipeVersion
    && left.contractSchemaVersion === right.contractSchemaVersion
    && left.presentationCapabilityVersion === right.presentationCapabilityVersion
    && left.contractHash === right.contractHash;
}

// parseOverride is injected to avoid a shapeContracts -> Config Core import
// edge. The upgrade output must pass the complete current override parser.
export function ensureCompatiblePresentationOverrides({
  contract,
  document,
  parseOverride,
  upgradeRegistry = NO_COMPATIBILITY_UPGRADES,
}) {
  if (!isValidatedShapeContract(contract) || typeof parseOverride !== "function") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.RESOLVER_UNAVAILABLE, { path: "$" });
  }
  const target = shapeContractBinding(contract);
  if (bindingsMatch(document?.binding, target)) {
    return parseOverride(document, contract);
  }
  const upgradeKey = contract.compatibility.upgradeKey;
  if (
    !upgradeKey
    || !upgradeRegistry
    || typeof upgradeRegistry.upgrade !== "function"
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
      path: "$/binding",
    });
  }
  const upgraded = upgradeRegistry.upgrade(upgradeKey, document?.binding, target, document);
  return parseOverride(upgraded, contract);
}

