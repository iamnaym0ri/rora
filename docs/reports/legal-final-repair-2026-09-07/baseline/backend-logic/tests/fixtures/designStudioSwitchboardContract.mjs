// DS-R3 boundary shim. The synthetic switchboard-shaped Shape Contract moved to
// `designStudio/core/fixtures/` so the dormant browser Studio can materialize
// the SAME contract. This file keeps the original test import path and adds the
// Node-only sealed factory, which is what proves the recorded snapshot hash.

import { sealShapeContract } from "../../verseArch/shapeContracts/shapeContractSchema.js";
import {
  rawSyntheticSwitchboardContract,
  SWITCHBOARD_AUTHORITIES,
} from "../../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";

export * from "../../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";

export function makeSyntheticSwitchboardContract() {
  return sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES);
}
