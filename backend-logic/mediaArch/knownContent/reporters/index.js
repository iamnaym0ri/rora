// The reporter in use. Exactly one: today the manual CyberTipline reporter.
import { assertReporter } from "../contract.js";
import { createManualCyberTiplineReporter } from "./manualCyberTipline.js";

export function activeReporter() {
  return assertReporter(createManualCyberTiplineReporter());
}
