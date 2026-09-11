import { supabase } from "../../shared/db.js";
import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observation } from "./helpers.js";

export const postgresCollector = Object.freeze({
  collectorId: "postgres.aggregate_stats",
  targets: [Object.freeze({
    systemId: "postgres.primary",
    sourceId: "postgres.connection_stats",
    mechanism: COLLECTION_MECHANISM.POLL,
    freshnessSeconds: 900,
  })],
  async collect({ now = new Date(), db = supabase } = {}) {
    const started = Date.now();
    const { data, error } = await db.rpc("control_plane_postgres_stats");
    if (error) throw Object.assign(new Error(error.message), { code: "postgres_stats_rpc_failed" });
    const max = Math.max(1, Number(data?.max_connections) || 1);
    const total = Math.max(0, Number(data?.connections_total) || 0);
    const saturation = total / max;
    const degraded = saturation >= 0.85 || Number(data?.long_running_queries) > 0 || Number(data?.waiting_on_lock) > 0;
    return [observation({
      systemId: "postgres.primary",
      sourceId: "postgres.connection_stats",
      mechanism: COLLECTION_MECHANISM.POLL,
      kind: OBSERVATION_KIND.SATURATION,
      observedAt: now,
      value: { ...data, connection_saturation: Number(saturation.toFixed(4)), collection_latency_ms: Date.now() - started },
      healthImplication: degraded ? HEALTH_STATE.DEGRADED : HEALTH_STATE.HEALTHY,
      freshnessSeconds: 900,
      evidenceRef: "rpc:control_plane_postgres_stats",
      detail: { aggregateOnly: true, queryTextCollected: false, thresholds: { connectionSaturation: 0.85, longRunningSeconds: 30 } },
    })];
  },
});
