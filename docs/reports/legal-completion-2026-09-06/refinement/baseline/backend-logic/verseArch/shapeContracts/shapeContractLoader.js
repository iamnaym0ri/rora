import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.js";
import {
  isValidatedShapeContract,
  parseShapeContract,
} from "./shapeContractSchema.js";

export function assertShapeContractEligibility(
  contract,
  { purpose = "development" } = {},
) {
  if (!isValidatedShapeContract(contract)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path: "$" });
  }
  if (purpose === "canonical_runtime" && contract.identity.status !== "frozen") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INELIGIBLE_CONTRACT_STATUS, {
      path: "$/identity/status",
    });
  }
  if (
    purpose === "new_instance"
    && contract.metadata.freezeState.newInstanceEligible !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INELIGIBLE_CONTRACT_STATUS, {
      path: "$/metadata/freezeState/newInstanceEligible",
    });
  }
  if (!["development", "history", "canonical_runtime", "new_instance"].includes(purpose)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INELIGIBLE_CONTRACT_STATUS, {
      path: "$/identity/status",
    });
  }
  return contract;
}

export function loadShapeContract(input, options = {}) {
  const contract = isValidatedShapeContract(input)
    ? input
    : parseShapeContract(input, options);
  return assertShapeContractEligibility(contract, {
    purpose: options.purpose || "development",
  });
}

