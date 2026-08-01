// Variant Layer — Design Studio DS-R3 boundary shim.
//
// The canonical hash INPUT is neutral and lives in `shared/designStudio/logic`;
// only the sha256 digest itself needs Node, so it stays here and never enters a
// browser bundle. Hash behaviour and format are unchanged.

import { createHash } from "node:crypto";
import { canonicalContractHashInput } from "../../../shared/designStudio/logic/contractHashInput.mjs";

export * from "../../../shared/designStudio/logic/contractHashInput.mjs";

export function computeShapeContractHash(contract) {
  const canonical = canonicalContractHashInput(contract);
  const digest = createHash("sha256").update(canonical, "utf8").digest("hex");
  return `sha256:${digest}`;
}
