// The reporter in use. Exactly one.
//   manual-cybertipline (default): a case at report_pending; the owner files with NCMEC and records the report ID.
//   ncmec-cybertipline (round 2.2.6 S-03): ONLY when NCMEC_CYBERTIP_USERNAME, NCMEC_CYBERTIP_PASSWORD and
//     NCMEC_CYBERTIP_ENVIRONMENT are all set. Partly set → the manual reporter, unchanged (and a warning).
// The manual path is also the automated reporter's fallback for every failure (the case goes to `manual`).
import { assertReporter } from "../contract.js";
import { createManualCyberTiplineReporter } from "./manualCyberTipline.js";
import { createNcmecReporter, ncmecConfig } from "./ncmecCyberTipline.js";
import { logger } from "../../../shared/logger.js";

let warned = false;
export function activeReporter({ env = process.env, log = logger, ...options } = {}) {
  const config = ncmecConfig(env);
  if (config.state === "configured") return assertReporter(createNcmecReporter({ env, log, ...options }));
  if (config.state === "partial" && !warned) {
    warned = true;
    log.warn?.({ context: "knownContent.ncmec", reason: config.reason }, "NCMEC reporter partly configured; the manual reporter is in use");
  }
  return assertReporter(createManualCyberTiplineReporter());
}

/** Whether the automated reporter is configured (for the owner alert text and health; no values). */
export function reporterMode(env = process.env) {
  const config = ncmecConfig(env);
  return config.state === "configured" ? { mode: "automated", environment: config.environment } : { mode: "manual", ...(config.state === "partial" ? { reason: config.reason } : {}) };
}
