import { getPublicWorkerHealth } from "../../verseArch/configCore/workerObservability.js";
import { getRolloutFlags } from "../../verseArch/configCore/rolloutFlags.js";
import { moderationReviewScheduler } from "../../verseArch/moderationService/moderationReviewScheduler.js";
import { interpretationScheduler } from "../../verseArch/interpretationService/interpretationScheduler.js";
import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observation } from "./helpers.js";

function workerObservation({ systemId, sourceId = "worker.durable_registry", mechanism = COLLECTION_MECHANISM.HEARTBEAT, now, value, healthImplication, freshnessSeconds, detail }) {
  return observation({
    systemId,
    sourceId,
    mechanism,
    kind: OBSERVATION_KIND.LIVENESS,
    observedAt: now,
    value,
    healthImplication,
    freshnessSeconds,
    evidenceRef: `observer-worker-registry:${systemId}:${now.toISOString()}`,
    detail: { livenessIsNotSuccess: true, ...detail },
  });
}

export const workerCollector = Object.freeze({
  collectorId: "worker.runtime_registry",
  targets: [
    { systemId: "worker.variant_layer", sourceId: "worker.durable_registry", mechanism: COLLECTION_MECHANISM.HEARTBEAT, freshnessSeconds: 180 },
    { systemId: "worker.variant_layer", sourceId: "worker.observability", mechanism: COLLECTION_MECHANISM.POLL, freshnessSeconds: 180 },
    { systemId: "verse.config_core", sourceId: "worker.observability", mechanism: COLLECTION_MECHANISM.POLL, freshnessSeconds: 180 },
    { systemId: "worker.moderation_review", sourceId: "worker.durable_registry", mechanism: COLLECTION_MECHANISM.HEARTBEAT, freshnessSeconds: 180 },
    { systemId: "worker.interpretation", sourceId: "worker.durable_registry", mechanism: COLLECTION_MECHANISM.HEARTBEAT, freshnessSeconds: 900 },
  ],
  async collect({ now = new Date() } = {}) {
    const flags = getRolloutFlags();
    const variant = getPublicWorkerHealth();
    const enabledVariant = Boolean(flags.eventPollerEnabled || flags.driftJobEnabled);
    const variantRows = Object.values(variant);
    const failed = variantRows.some((entry) => ["failed", "halted"].includes(entry.status));
    const seen = variantRows.length > 0;
    const variantHealth = failed
      ? HEALTH_STATE.UNAVAILABLE
      : enabledVariant && !seen && process.uptime() > 180
        ? HEALTH_STATE.UNKNOWN
        : HEALTH_STATE.HEALTHY;
    const processRegistryHealth = failed
      ? HEALTH_STATE.UNAVAILABLE
      : seen ? HEALTH_STATE.HEALTHY : HEALTH_STATE.NEVER_OBSERVED;

    return [
      workerObservation({
        systemId: "worker.variant_layer", now, freshnessSeconds: 180,
        value: { enabled: enabledVariant, flags: { eventPollerEnabled: flags.eventPollerEnabled, driftJobEnabled: flags.driftJobEnabled }, workers: variant },
        healthImplication: variantHealth,
        detail: { dormantByConfiguration: !enabledVariant },
      }),
      workerObservation({
        systemId: "worker.variant_layer", sourceId: "worker.observability", mechanism: COLLECTION_MECHANISM.POLL,
        now, freshnessSeconds: 180, value: { workers: variant }, healthImplication: processRegistryHealth,
        detail: { processLocal: true, restartErasesHistory: true, dormantByConfiguration: !enabledVariant },
      }),
      workerObservation({
        systemId: "verse.config_core", sourceId: "worker.observability", mechanism: COLLECTION_MECHANISM.POLL,
        now, freshnessSeconds: 180, value: { workers: variant }, healthImplication: processRegistryHealth,
        detail: { processLocal: true, restartErasesHistory: true },
      }),
      workerObservation({
        systemId: "worker.moderation_review", now, freshnessSeconds: 180,
        value: { armed: moderationReviewScheduler.isArmed(), pendingCount: moderationReviewScheduler.pendingCount() },
        healthImplication: moderationReviewScheduler.isArmed() ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE,
        detail: { schedulerType: "event_driven", quietMeansNoWorkNotFailure: true },
      }),
      workerObservation({
        systemId: "worker.interpretation", now, freshnessSeconds: 900,
        value: { armed: interpretationScheduler.isArmed() },
        healthImplication: interpretationScheduler.isArmed() ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE,
        detail: { schedulerType: "daily", cadenceSeconds: 86_400 },
      }),
    ];
  },
});
