// Dormant Design Studio DS-R1 diagnostic façade.
//
// Kept in Config Core ownership so a future Apply integration can consume the
// same typed diagnostics without importing UI code. No current Config Core
// module imports this file.

export {
  PRESENTATION_DIAGNOSTIC_CODES,
  PresentationFoundationError,
  createPresentationDiagnostic,
} from "../shapeContracts/shapeContractErrors.js";

