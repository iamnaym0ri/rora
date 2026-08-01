// Variant Layer — Design Studio DS-R3 boundary shim.
//
// Structural parsing moved verbatim to `shared/designStudio/logic` so the
// dormant browser Studio runs the same implementation. The authoritative
// Node-side entry points below bind that shared core to the real sha256 digest,
// so `parseShapeContract` and `sealShapeContract` behave exactly as before.

import {
  parseShapeContractWithDigest,
  sealShapeContractWithDigest,
} from "../../../shared/designStudio/logic/shapeContractSchema.mjs";
import { computeShapeContractHash } from "./shapeContractHash.js";

export * from "../../../shared/designStudio/logic/shapeContractSchema.mjs";

export function parseShapeContract(input, options = {}) {
  return parseShapeContractWithDigest(input, options, computeShapeContractHash);
}

export function sealShapeContract(input, options = {}) {
  return sealShapeContractWithDigest(input, options, computeShapeContractHash);
}
