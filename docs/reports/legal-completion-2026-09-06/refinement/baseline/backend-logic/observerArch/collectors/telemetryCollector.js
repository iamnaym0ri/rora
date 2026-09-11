import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { supabase } from "../../shared/db.js";
import * as adminOpsService from "../../roraArch/services/adminOpsService.js";
import { platformProbeModel } from "../../verseArch/platformProbe/platformProbeModel.js";
import { getEmergencyState } from "../../moderationArch/privilege/emergencyService.js";
import { getSupportServiceCounts } from "../../verseArch/controlPlane/supportCountsService.js";
import { getSupportPolicyStoreStatus, loadSupportPolicy } from "../../verseArch/controlPlane/supportPolicyStore.js";
import { intelligenceConfiguration } from "../../controlPlaneArch/intelligence.js";
import { isModelProviderConfigured } from "../../verseArch/translation/core/modelProvider.mjs";
import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observation, outcomeHealth } from "./helpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function statusOf(entry) {
  if (!entry) return HEALTH_STATE.UNKNOWN;
  if (entry.status === "available") return HEALTH_STATE.HEALTHY;
  if (entry.status === "never_observed") return HEALTH_STATE.NEVER_OBSERVED;
  return HEALTH_STATE.UNAVAILABLE;
}

function ready(readyValue) {
  return readyValue === true ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE;
}

function basic({ systemId, sourceId, mechanism = COLLECTION_MECHANISM.POLL, kind = OBSERVATION_KIND.REACHABILITY, now, value, healthImplication, freshnessSeconds = 900, detail = null }) {
  return observation({
    systemId, sourceId, mechanism, kind, observedAt: now, value, healthImplication, freshnessSeconds,
    evidenceRef: `existing-telemetry:${sourceId}:${now.toISOString()}`,
    detail: { reusedExistingTelemetry: true, ...detail },
  });
}

export const readinessCollector = Object.freeze({
  collectorId: "existing.readiness_snapshot",
  // This reuses the existing launch-readiness aggregation, which intentionally
  // performs many bounded reads in parallel. It gets a wider bound than a
  // single-source collector while remaining below one sweep cadence.
  timeoutMs: 25_000,
  targets: [
    { systemId: "postgres.primary", sourceId: "readiness.supabase_ping" },
    { systemId: "redis.rate_limit", sourceId: "readiness.rate_limit_health" },
    { systemId: "session.store.main", sourceId: "readiness.session_store" },
    { systemId: "backend.api", sourceId: "http.health" },
    { systemId: "frontend.admin", sourceId: "build.admin_bundle", mechanism: COLLECTION_MECHANISM.DERIVED },
    { systemId: "admin.control_plane", sourceId: "readiness.snapshot" },
    { systemId: "admin.execution_intent", sourceId: "readiness.intents_table" },
    { systemId: "admin.ops_run_ledger", sourceId: "readiness.runs_table" },
    { systemId: "admin.privilege_audit", sourceId: "readiness.auth_counters" },
    { systemId: "identity.main_auth", sourceId: "readiness.login_counters" },
    { systemId: "moderation.platform", sourceId: "readiness.moderation_queues" },
    { systemId: "provider.email", sourceId: "mail.health" },
    { systemId: "provider.intelligence", sourceId: "intelligence.configured" },
    { systemId: "deploy.environment", sourceId: "deploy.version" },
  ],
  async collect({ now = new Date() } = {}) {
    const snapshot = await adminOpsService.getPlatformReadinessSnapshot();
    const bundlePath = path.resolve(__dirname, "../../priv-portal-dist/index.html");
    const bundlePresent = fs.existsSync(bundlePath);
    const tierConfig = intelligenceConfiguration();
    const providerConfigured = isModelProviderConfigured();
    const intelligenceHealth = providerConfigured && tierConfig.every((entry) => entry.configured)
      ? HEALTH_STATE.HEALTHY
      : providerConfigured ? HEALTH_STATE.DEGRADED : HEALTH_STATE.UNAVAILABLE;
    const protectionState = snapshot.protections?.mode === "full"
      ? HEALTH_STATE.HEALTHY
      : snapshot.protections?.mode === "degraded" ? HEALTH_STATE.DEGRADED : HEALTH_STATE.UNAVAILABLE;
    return [
      basic({ systemId: "postgres.primary", sourceId: "readiness.supabase_ping", now, value: snapshot.dependencies?.supabase, healthImplication: ready(snapshot.dependencies?.supabase?.ready) }),
      basic({ systemId: "redis.rate_limit", sourceId: "readiness.rate_limit_health", now, value: snapshot.dependencies?.redis, healthImplication: snapshot.dependencies?.redis?.ready ? HEALTH_STATE.HEALTHY : HEALTH_STATE.DEGRADED }),
      basic({ systemId: "session.store.main", sourceId: "readiness.session_store", now, value: snapshot.runtime?.sessionStore, healthImplication: snapshot.runtime?.sessionStore?.shared ? HEALTH_STATE.HEALTHY : HEALTH_STATE.DEGRADED, detail: { configurationIsNotRoundTrip: true } }),
      basic({ systemId: "backend.api", sourceId: "http.health", now, value: { processAlive: true, uptimeSeconds: Math.round(process.uptime()) }, healthImplication: HEALTH_STATE.HEALTHY }),
      basic({ systemId: "frontend.admin", sourceId: "build.admin_bundle", mechanism: COLLECTION_MECHANISM.DERIVED, kind: OBSERVATION_KIND.CONFIGURATION, now, value: { bundlePresent }, healthImplication: bundlePresent ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE }),
      basic({ systemId: "admin.control_plane", sourceId: "readiness.snapshot", now, value: { generatedAt: snapshot.generatedAt, protections: snapshot.protections }, healthImplication: protectionState }),
      basic({ systemId: "admin.execution_intent", sourceId: "readiness.intents_table", kind: OBSERVATION_KIND.CONFIGURATION, now, value: snapshot.observations?.privilegedExecutionIntents, healthImplication: statusOf(snapshot.observations?.privilegedExecutionIntents) }),
      basic({ systemId: "admin.ops_run_ledger", sourceId: "readiness.runs_table", kind: OBSERVATION_KIND.CONFIGURATION, now, value: snapshot.observations?.privilegedOpsRuns, healthImplication: statusOf(snapshot.observations?.privilegedOpsRuns) }),
      basic({ systemId: "admin.privilege_audit", sourceId: "readiness.auth_counters", kind: OBSERVATION_KIND.SATURATION, now, value: { permissionDeniedLastHour: snapshot.auth?.permissionDeniedLastHour }, healthImplication: statusOf(snapshot.observations?.permissionDeniedLastHour) }),
      basic({ systemId: "identity.main_auth", sourceId: "readiness.login_counters", kind: OBSERVATION_KIND.SATURATION, now, value: snapshot.auth, healthImplication: [snapshot.observations?.loginFailedLast24h, snapshot.observations?.loginSuccessLast24h].every((entry) => entry?.status === "available") ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNKNOWN }),
      basic({ systemId: "moderation.platform", sourceId: "readiness.moderation_queues", kind: OBSERVATION_KIND.SATURATION, now, value: snapshot.workQueues, healthImplication: [snapshot.observations?.reportsOpen, snapshot.observations?.appealsOpen].every((entry) => entry?.status === "available") ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNKNOWN }),
      basic({ systemId: "provider.email", sourceId: "mail.health", kind: OBSERVATION_KIND.CONFIGURATION, now, value: snapshot.mail, healthImplication: snapshot.mail?.hasResendKey && snapshot.mail?.hasFromAddress ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE, detail: { configurationOnly: true } }),
      basic({ systemId: "provider.intelligence", sourceId: "intelligence.configured", kind: OBSERVATION_KIND.CONFIGURATION, now, value: { providerConfigured, tiers: tierConfig.map(({ tier, provider, model, configured, reason }) => ({ tier, provider, model, configured, reason })) }, healthImplication: intelligenceHealth, detail: {
        // Was: reachability: "updated_by_actual_analysis_calls". Nothing folded
        // analysis outcomes into this observation — a repo-wide grep for that
        // string returned exactly one hit, the string itself. It claimed a
        // measurement the code never took, on an observation this very call
        // types as CONFIGURATION.
        //
        // Real reachability now lives where real evidence exists:
        // GET /control-plane/intelligence/health folds recent call outcomes
        // into configured / routed / reachable / recently-healthy /
        // capability-healthy, per workload route.
        reachability: "not_measured_here_see_intelligence_health",
        scope: "configuration_only",
      } }),
      basic({ systemId: "deploy.environment", sourceId: "deploy.version", kind: OBSERVATION_KIND.CONFIGURATION, now, value: snapshot.liveSignals?.deployment, healthImplication: snapshot.liveSignals?.deployment?.state === "known" || snapshot.liveSignals?.deployment?.short ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNKNOWN }),
    ];
  },
});

const PROBE_BINDINGS = Object.freeze({
  "database.primary": [
    ["postgres.primary", "probe.database.primary"],
    ["supabase.postgrest", "probe.database.primary"],
  ],
  "storage.media": [["supabase.storage", "probe.storage.media"]],
  "storage.private": [
    ["supabase.storage", "probe.storage.private"],
    ["verse.resource_core", "probe.storage.private"],
  ],
  "storage.attachments": [["supabase.storage", "probe.storage.attachments"]],
});

export const probeCollector = Object.freeze({
  collectorId: "existing.platform_probes",
  // The underlying Supabase client is bounded at ten seconds. Give that
  // existing bound time to return a truthful dependency error rather than
  // racing it with the generic eight-second collector limit.
  timeoutMs: 12_000,
  targets: [
    { systemId: "postgres.primary", sourceId: "probe.database.primary", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "supabase.postgrest", sourceId: "probe.database.primary", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "supabase.storage", sourceId: "probe.storage.media", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "supabase.storage", sourceId: "probe.storage.private", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "supabase.storage", sourceId: "probe.storage.attachments", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "verse.resource_core", sourceId: "probe.storage.private", mechanism: COLLECTION_MECHANISM.PROBE },
    { systemId: "worker.platform_probe", sourceId: "probe.observations", mechanism: COLLECTION_MECHANISM.PROBE },
  ],
  async collect({ now = new Date(), model = platformProbeModel } = {}) {
    const read = await model.readLatestObservations();
    if (!read?.ok) throw Object.assign(new Error(read?.code || "probe_read_failed"), { code: read?.code || "probe_read_failed" });
    const out = [];
    let newest = null;
    for (const [probeKey, bindings] of Object.entries(PROBE_BINDINGS)) {
      const row = read.observations.get(probeKey);
      if (!row) continue;
      if (!newest || new Date(row.observed_at) > new Date(newest.observed_at)) newest = row;
      for (const [systemId, sourceId] of bindings) {
        out.push(basic({
          systemId, sourceId, mechanism: COLLECTION_MECHANISM.PROBE,
          kind: row.latency_ms == null ? OBSERVATION_KIND.REACHABILITY : OBSERVATION_KIND.LATENCY,
          now: new Date(row.observed_at), value: { outcome: row.outcome, latencyMs: row.latency_ms, reason: row.reason },
          healthImplication: outcomeHealth(row.outcome), freshnessSeconds: Number(row.cadence_seconds || 300) * 3,
          detail: { probeKey, writerId: row.writer_id },
        }));
      }
    }
    out.push(basic({
      systemId: "worker.platform_probe", sourceId: "probe.observations", mechanism: COLLECTION_MECHANISM.PROBE,
      kind: OBSERVATION_KIND.LIVENESS, now: newest ? new Date(newest.observed_at) : now,
      value: { targetCount: read.observations.size, latestObservedAt: newest?.observed_at || null },
      healthImplication: newest ? HEALTH_STATE.HEALTHY : HEALTH_STATE.NEVER_OBSERVED,
      freshnessSeconds: 900,
    }));
    return out;
  },
});

export const operationalTelemetryCollector = Object.freeze({
  collectorId: "existing.operational_telemetry",
  timeoutMs: 12_000,
  targets: [
    { systemId: "backend.api", sourceId: "telemetry.request_observer", mechanism: COLLECTION_MECHANISM.EVENT },
  ],
  async collect({ now = new Date(), db = supabase } = {}) {
    const { data, error } = await db.from("verse_operational_events")
      .select("created_at,event_family,outcome")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw Object.assign(new Error(error.message), { code: "operational_telemetry_read_failed" });
    return [basic({
      systemId: "backend.api", sourceId: "telemetry.request_observer", mechanism: COLLECTION_MECHANISM.EVENT,
      kind: OBSERVATION_KIND.LIVENESS, now,
      value: { latestEventAt: data?.created_at || null, eventFamily: data?.event_family || null, outcome: data?.outcome || null },
      // This stream is intentionally Verse-scoped and traffic-driven. A quiet
      // stream cannot truthfully make the platform API healthy or unhealthy.
      healthImplication: null, freshnessSeconds: null,
      detail: { scope: "verse_requests_only", quietDoesNotImplyFailure: true },
    })];
  },
});

export const emergencyStateCollector = Object.freeze({
  collectorId: "existing.emergency_state",
  timeoutMs: 12_000,
  targets: [
    { systemId: "platform.emergency", sourceId: "emergency.state_read", mechanism: COLLECTION_MECHANISM.POLL },
  ],
  async collect({ now = new Date(), readState = getEmergencyState } = {}) {
    const state = await readState();
    return [basic({
      systemId: "platform.emergency", sourceId: "emergency.state_read", kind: OBSERVATION_KIND.CONFIGURATION,
      now, value: { state: state?.state || "unknown", updatedAt: state?.updated_at || null },
      healthImplication: HEALTH_STATE.HEALTHY,
      detail: { stateReachableNotStateApproval: true },
    })];
  },
});

export const supportCountsCollector = Object.freeze({
  collectorId: "existing.support_counts",
  timeoutMs: 20_000,
  targets: [
    { systemId: "verse.runtime", sourceId: "support.verse_counts", mechanism: COLLECTION_MECHANISM.POLL },
    { systemId: "verse.service_outlet", sourceId: "support.binding_counts", mechanism: COLLECTION_MECHANISM.POLL },
  ],
  async collect({ now = new Date(), readCounts = getSupportServiceCounts } = {}) {
    const result = await readCounts();
    const serviceCounts = Object.values(result?.counts || {});
    const available = result?.available === true;
    const attachedBindings = available
      ? serviceCounts.reduce((total, entry) => total + Number(entry?.attachedTotal || 0), 0)
      : null;
    const implication = available ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNKNOWN;
    return [
      basic({
        systemId: "verse.runtime", sourceId: "support.verse_counts", kind: OBSERVATION_KIND.SATURATION,
        now, value: { available, totalVerses: available ? Number(result.totalVerses || 0) : null },
        healthImplication: implication,
      }),
      basic({
        systemId: "verse.service_outlet", sourceId: "support.binding_counts", kind: OBSERVATION_KIND.SATURATION,
        now, value: { available, serviceCount: serviceCounts.length, attachedBindings },
        healthImplication: implication,
      }),
    ];
  },
});

export const supportPolicyCollector = Object.freeze({
  collectorId: "existing.support_policy_store",
  timeoutMs: 12_000,
  targets: [
    { systemId: "support.catalog", sourceId: "support.policy_store", mechanism: COLLECTION_MECHANISM.POLL },
  ],
  async collect({ now = new Date(), readPolicy = loadSupportPolicy, readStatus = getSupportPolicyStoreStatus } = {}) {
    await readPolicy();
    const status = readStatus();
    return [basic({
      systemId: "support.catalog", sourceId: "support.policy_store", kind: OBSERVATION_KIND.CONFIGURATION,
      now, value: { available: status.available === true, source: status.source, cacheWarmed: status.cacheWarmed === true, cacheSize: Number(status.cacheSize || 0) },
      healthImplication: status.available === true ? HEALTH_STATE.HEALTHY : HEALTH_STATE.DEGRADED,
      detail: { cacheFallbackIsDegradedNotHealthy: true },
    })];
  },
});

export const heartbeatCollector = Object.freeze({
  collectorId: "existing.platform_heartbeat",
  targets: [
    { systemId: "backend.api", sourceId: "heartbeat.platform", mechanism: COLLECTION_MECHANISM.HEARTBEAT },
    { systemId: "worker.platform_heartbeat", sourceId: "heartbeat.platform", mechanism: COLLECTION_MECHANISM.HEARTBEAT },
  ],
  async collect({ now = new Date(), db = supabase } = {}) {
    const { data, error } = await db.from("platform_heartbeats").select("tick_at,writer_id,release_id,cadence_seconds").order("tick_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw Object.assign(new Error(error.message), { code: "heartbeat_read_failed" });
    const ageSeconds = data?.tick_at ? Math.max(0, Math.round((now - new Date(data.tick_at)) / 1000)) : null;
    const window = Number(data?.cadence_seconds || 300) * 3;
    const state = data == null ? HEALTH_STATE.NEVER_OBSERVED : ageSeconds > window ? HEALTH_STATE.STALE : HEALTH_STATE.HEALTHY;
    return ["backend.api", "worker.platform_heartbeat"].map((systemId) => basic({
      systemId, sourceId: "heartbeat.platform", mechanism: COLLECTION_MECHANISM.HEARTBEAT, kind: OBSERVATION_KIND.LIVENESS,
      now: data?.tick_at ? new Date(data.tick_at) : now,
      value: { ageSeconds, releaseId: data?.release_id || null, writerId: data?.writer_id || null }, healthImplication: state,
      freshnessSeconds: window, detail: { attestation: "at_least_one_instance" },
    }));
  },
});

export const embedJobsCollector = Object.freeze({
  collectorId: "embed.job_counts",
  targets: [{ systemId: "worker.embed", sourceId: "embed.job_counts", mechanism: COLLECTION_MECHANISM.POLL }],
  async collect({ now = new Date(), db = supabase } = {}) {
    const statuses = ["pending", "locked", "failed"];
    const counts = {};
    for (const status of statuses) {
      const { count, error } = await db.from("verse_embedding_jobs").select("id", { count: "exact", head: true }).eq("status", status);
      if (error) throw Object.assign(new Error(error.message), { code: "embed_job_count_failed" });
      counts[status] = count || 0;
    }
    return [basic({
      systemId: "worker.embed", sourceId: "embed.job_counts", kind: OBSERVATION_KIND.SATURATION, now, value: counts,
      healthImplication: counts.failed > 0 ? HEALTH_STATE.DEGRADED : HEALTH_STATE.HEALTHY,
      detail: { workerHeartbeatObserved: false, livenessInferred: false },
    })];
  },
});
