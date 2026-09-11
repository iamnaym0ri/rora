import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.js";
import { loadShapeContract } from "./shapeContractLoader.js";
import { utf8Compare } from "./schemaUtilities.js";

function registryKey(contract) {
  return [
    contract.identity.archetypeKey,
    contract.identity.recipeKey,
    contract.identity.recipeVersion,
    contract.identity.contractSchemaVersion,
    contract.identity.presentationCapabilityVersion,
    contract.identity.contractHash,
  ].join("@");
}

// Factory only: DS-R1 intentionally creates no production singleton and
// registers no real recipe. Callers must inject explicit contracts.
export function createShapeContractRegistry(inputs = [], options = {}) {
  if (!Array.isArray(inputs)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path: "$" });
  }
  const contracts = inputs
    .map((input) => loadShapeContract(input, options))
    .sort((a, b) => utf8Compare(registryKey(a), registryKey(b)));
  const byKey = new Map();
  for (const contract of contracts) {
    const key = registryKey(contract);
    if (byKey.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
        path: "$/registry",
      });
    }
    byKey.set(key, contract);
  }
  return Object.freeze({
    list() {
      return Object.freeze([...contracts]);
    },
    getExact(binding) {
      const key = [
        binding?.archetypeKey,
        binding?.recipeKey,
        binding?.recipeVersion,
        binding?.contractSchemaVersion,
        binding?.presentationCapabilityVersion,
        binding?.contractHash,
      ].join("@");
      return byKey.get(key) || null;
    },
  });
}

