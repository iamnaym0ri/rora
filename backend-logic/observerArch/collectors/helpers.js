import {
  COLLECTION_MECHANISM,
  HEALTH_STATE,
  OBSERVATION_KIND,
  makeObservation,
} from "../../controlPlaneArch/observation.js";
import { redactOperationalData } from "../redaction.js";

export function observation(input) {
  return makeObservation({
    freshnessSeconds: 900,
    evidenceRef: null,
    detail: null,
    ...input,
    value: redactOperationalData(input.value),
    detail: redactOperationalData(input.detail),
  });
}

export function collectorFailure(target, error, { observedAt = new Date() } = {}) {
  return observation({
    ...target,
    mechanism: target.mechanism || COLLECTION_MECHANISM.POLL,
    kind: OBSERVATION_KIND.ERROR,
    observedAt,
    value: null,
    healthImplication: HEALTH_STATE.UNKNOWN,
    freshnessSeconds: target.freshnessSeconds || 900,
    detail: {
      collectorFailure: true,
      reason: error?.code || "collector_failed",
      message: String(error?.message || "Collector failed").slice(0, 300),
    },
  });
}

export function outcomeHealth(outcome) {
  if (outcome === "available" || outcome === "fresh" || outcome === "ok") return HEALTH_STATE.HEALTHY;
  if (outcome === "degraded") return HEALTH_STATE.DEGRADED;
  if (outcome === "unavailable" || outcome === "failed" || outcome === "halted") return HEALTH_STATE.UNAVAILABLE;
  if (outcome === "stale") return HEALTH_STATE.STALE;
  if (outcome === "never_ran" || outcome === "never_observed") return HEALTH_STATE.NEVER_OBSERVED;
  return HEALTH_STATE.UNKNOWN;
}
