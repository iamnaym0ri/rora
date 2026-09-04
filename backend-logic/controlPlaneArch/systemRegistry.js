// RORA CONTROL PLANE — Phase 2, Core A + Core P.
// THE AUTHORITATIVE SYSTEM REGISTRY AND ITS DEPENDENCY GRAPH.
//
// "What exists?" — the first of the three questions §4 forbids collapsing.
//
// The reconnaissance found Rora's operational knowledge scattered across
// `server.js` boot order, worker files, probe target lists, a support catalog,
// deployment environment, and a set of scripts nobody's console can see. There
// was no place to ask "what depends on Postgres?" other than by reading the
// repository. That is the gap this file closes.
//
// ─── WHY THIS IS CODE AND NOT A TABLE (§29) ─────────────────────────────────
//
// The decision, stated rather than assumed:
//
//   ARCHITECTURAL IDENTITY IS STATIC AND BELONGS IN SOURCE CONTROL.
//   "The embed worker depends on PostgreSQL" is a fact about the code. It
//   changes when the code changes, it should be reviewed when the code is
//   reviewed, and it should be impossible to change in production without a
//   deploy. A `systems` table would let an operator invent a dependency, delete
//   a system, or point a health source at the wrong table — production
//   behaviour edited through rows, which §29 names as the failure mode.
//
//   OPERATIONAL STATE IS DYNAMIC AND BELONGS IN THE DATABASE.
//   "Postgres answered 83ms ago" is not architecture. It already lives durably
//   in `platform_probe_observations` and `platform_heartbeats`, and this
//   registry POINTS AT those rows (`observationSources`) rather than copying
//   them.
//
// The seam between the two is `observationSources`: a static declaration of
// where dynamic truth is to be found. Phase 3 reads it to discover what it is
// expected to watch, and cannot invent a watcher for a system nobody declared.
//
// ─── SEEDED FROM REPOSITORY REALITY, NOT FROM THE TARGET ARCHITECTURE ───────
//
// §6.1 warns against registering fictional systems. Every entry below was
// confirmed in executable code and carries its `evidence` paths. Systems the
// target architecture will eventually want — an incident store, a job registry,
// a log pipeline — are ABSENT, because registering them would make the registry
// the first thing in the control plane to lie.
//
// Two entries are deliberately registered as EXISTING-BUT-UNCONFIGURED
// (`redis.rate_limit`, `session.store.main`): they are named by running code,
// their absence is a live Phase 1 YELLOW item, and hiding them would make the
// registry agree with the optimistic reading rather than the measured one.

import { SCOPE_TYPE } from "./scope.js";

/** What kind of thing this is, operationally. */
export const SYSTEM_DOMAIN = Object.freeze({
  /** Substrate Rora runs on and does not implement. */
  INFRASTRUCTURE: "infrastructure",
  /** Rora's own long-running processes and applications. */
  RUNTIME: "runtime",
  /** A bounded product capability with its own authority rules. */
  PRODUCT_DOMAIN: "product_domain",
  /** The privileged control plane itself. */
  CONTROL: "control",
  /** Background execution: workers, schedulers, in-process jobs. */
  WORKER: "worker",
  /** A third party Rora calls out to. */
  PROVIDER: "provider",
  /** Where and how the above is deployed. */
  DEPLOYMENT: "deployment",
});

export const SYSTEM_KIND = Object.freeze({
  SUBSTRATE: "substrate",
  APPLICATION: "application",
  SERVICE: "service",
  WORKER: "worker",
  SCHEDULER: "scheduler",
  PROVIDER: "provider",
  ENVIRONMENT: "environment",
});

/**
 * Which authority governs the system.
 *
 * NOT a tier. This names the PLANE, so that a system whose authority belongs to
 * Verse owners can be registered — and observed — without implying Admin may
 * operate it. `verse_owner` systems appear in the registry precisely so the
 * control plane can see that they exist and still have no operation over them.
 */
export const AUTHORITY_BOUNDARY = Object.freeze({
  PLATFORM: "platform",
  PLATFORM_ENVELOPE: "platform_envelope",
  VERSE_OWNER: "verse_owner",
  EXTERNAL_OPERATOR: "external_operator",
});

/** Where this system's state actually lives. Decides whether it survives a restart. */
export const STATE_LOCATION = Object.freeze({
  DURABLE: "durable",
  LOCAL_PROCESS: "local_process",
  EXTERNAL: "external",
  UNKNOWN: "unknown",
});

/** Whether the control plane can act on it, or only look at it. */
export const CONTROLLABILITY = Object.freeze({
  /** At least one registered operation mutates it. */
  CONTROLLABLE: "controllable",
  /** Observable through a declared source; no operation reaches it. */
  OBSERVABLE_ONLY: "observable_only",
  /** Neither observable nor controllable from here today. Named so the blind spot is visible. */
  OPAQUE: "opaque",
});

/** How an observation about a system arrives. Phase 3 implements collectors for these. */
export const OBSERVATION_MECHANISM = Object.freeze({
  /** A row written on a clock by this backend. */
  HEARTBEAT: "heartbeat",
  /** A scheduled active check that touches the substrate. */
  PROBE: "probe",
  /** A synchronous query run when someone asks. */
  POLL: "poll",
  /** Something the system emits when it changes. */
  EVENT: "event",
  /** Text output; not currently collected anywhere. */
  LOG: "log",
  /** Computed from other observations rather than measured. */
  DERIVED: "derived",
});

/**
 * Is the source READABLE TODAY, or only declared for Phase 3?
 *
 * The distinction is load-bearing. A registry that lists ten sources and can
 * read two has told Phase 3 that eight collectors already exist. `implemented`
 * makes the eight a work list instead of a false inventory.
 */
export const SOURCE_STATUS = Object.freeze({
  IMPLEMENTED: "implemented",
  DECLARED_FOR_PHASE_3: "declared_for_phase_3",
});

function source(sourceId, mechanism, status, evidence, note = null) {
  return Object.freeze({ sourceId, mechanism, status, evidence, note });
}

// ────────────────────────────────────────────────────────────────────────────
// THE REGISTRY
//
// Ordered substrate-first so the dependency arrows below all point upward in
// the file. A reader can check the graph by scrolling once.
// ────────────────────────────────────────────────────────────────────────────

const SYSTEM_LIST = [
  // ── Infrastructure ───────────────────────────────────────────────────────
  {
    systemId: "postgres.primary",
    displayName: "PostgreSQL (primary)",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SUBSTRATE,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "The production database. Every durable fact in Rora is a row here. 154 public tables, all RLS-enabled.",
    dependsOn: [],
    observationSources: [
      source("probe.database.primary", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformProbe/platformProbeTargets.js:probeDatabase"),
      source("readiness.supabase_ping", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:supabasePing"),
      source("postgres.connection_stats", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/postgresCollector.js via control_plane_postgres_stats()",
        "Read-only aggregate statistics only; query text, users and client addresses are never returned."),
    ],
    documentation: ["shared/db.js", "docs/reports/admin-panel/admin-panel-platform-control-plane-recon.md"],
  },
  {
    systemId: "supabase.postgrest",
    displayName: "Supabase PostgREST",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SUBSTRATE,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "The HTTP data API the backend reaches Postgres through, using a service-role credential that bypasses RLS.",
    dependsOn: ["postgres.primary"],
    observationSources: [
      source("probe.database.primary", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformProbe/platformProbeTargets.js:probeDatabase",
        "The database probe reaches Postgres THROUGH PostgREST, so a green probe attests both."),
    ],
    documentation: ["shared/db.js"],
  },
  {
    systemId: "supabase.storage",
    displayName: "Supabase Storage",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SUBSTRATE,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Object storage for three buckets: rora-media, rora-resource-private, channel-hub-attachments.",
    dependsOn: [],
    observationSources: [
      source("probe.storage.media", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED, "verseArch/platformProbe/platformProbeTargets.js"),
      source("probe.storage.private", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED, "verseArch/platformProbe/platformProbeTargets.js"),
      source("probe.storage.attachments", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED, "verseArch/platformProbe/platformProbeTargets.js"),
    ],
    documentation: ["shared/supabaseAdmin.js", "scripts/sql/2026-06-21_verse_resource_private_storage.sql"],
  },
  {
    systemId: "supabase.realtime",
    displayName: "Supabase Realtime",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SUBSTRATE,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "Infrastructure observation canary only; product browser delivery uses the Rora realtime gateway.",
    dependsOn: ["postgres.primary"],
    observationSources: [
      source("realtime.delivery", OBSERVATION_MECHANISM.EVENT, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/realtimeCollector.js",
        "Bounded private-channel broadcast canary; repeated failures are required before a confirmed anomaly."),
    ],
    documentation: ["observerArch/collectors/realtimeCollector.js"],
  },
  {
    systemId: "redis.rate_limit",
    displayName: "Redis (shared rate limiting)",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SUBSTRATE,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    // Registered although UNCONFIGURED. Phase 1 YELLOW #1. Removing it would
    // make the registry agree that rate limiting is fine; it is not.
    description: "Intended shared store for rate limits and lockouts. NOT CONFIGURED in production: limits are process-local.",
    dependsOn: [],
    observationSources: [
      source("readiness.rate_limit_health", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED, "shared/rateLimit.js:getRateLimitHealth"),
    ],
    documentation: ["shared/rateLimit.js", "docs/reports/admin-panel/phase-01-authority-safety-truth-repair-report.md"],
  },
  {
    systemId: "session.store.main",
    displayName: "Main product session store",
    domain: SYSTEM_DOMAIN.INFRASTRUCTURE,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "connect-pg-simple session storage for normal product users. Configured from DATABASE_URL; not actively round-trip probed.",
    dependsOn: ["postgres.primary"],
    observationSources: [
      source("readiness.session_store", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:getSessionStoreState",
        "Reports configured_not_probed. Configuration presence is NOT a round trip; Phase 1 YELLOW #2."),
    ],
    documentation: ["server.js"],
  },

  // ── Runtime ──────────────────────────────────────────────────────────────
  {
    systemId: "backend.api",
    displayName: "Rora backend API",
    domain: SYSTEM_DOMAIN.RUNTIME,
    kind: SYSTEM_KIND.APPLICATION,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "The Express application. Serves the product API, the concealed privileged portal, and every scheduler in this registry.",
    dependsOn: ["postgres.primary", "supabase.postgrest", "session.store.main"],
    observationSources: [
      source("heartbeat.platform", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformHeartbeat/platformHeartbeatWriter.js",
        "Attests at_least_one_instance, never all instances."),
      source("http.health", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED, "server.js:/health"),
      source("telemetry.request_observer", OBSERVATION_MECHANISM.EVENT, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/operationalTelemetry/operationalTelemetryObserver.js",
        "Verse-scoped; not a platform-wide request stream."),
    ],
    documentation: ["server.js", "routes.js"],
  },
  {
    systemId: "frontend.main",
    displayName: "Rora main frontend",
    domain: SYSTEM_DOMAIN.RUNTIME,
    kind: SYSTEM_KIND.APPLICATION,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "The React product application, deployed on Vercel and independent of this backend's process.",
    dependsOn: ["backend.api", "supabase.realtime"],
    observationSources: [
      source("frontend.error_stream", OBSERVATION_MECHANISM.EVENT, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/closureCollector.js:frontendErrorCollector <- platform_client_errors <- POST /rora/main/platform/client-errors"),
    ],
    documentation: ["rora-frontend/vercel.json"],
  },
  {
    systemId: "frontend.admin",
    displayName: "Admin portal application",
    domain: SYSTEM_DOMAIN.RUNTIME,
    kind: SYSTEM_KIND.APPLICATION,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "The privileged React console, compiled into the backend's static layout and served from the concealed portal path.",
    dependsOn: ["backend.api", "admin.control_plane"],
    observationSources: [
      source("build.admin_bundle", OBSERVATION_MECHANISM.DERIVED, SOURCE_STATUS.IMPLEMENTED,
        ".github/workflows/rora-baseline.yml:admin-control-plane"),
    ],
    documentation: ["rora-admin-portal/vite.config.js", "routes.js"],
  },

  // ── Control ──────────────────────────────────────────────────────────────
  {
    systemId: "admin.control_plane",
    displayName: "Privileged control plane",
    domain: SYSTEM_DOMAIN.CONTROL,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    description: "Privileged identity, sessions, the action/tier policy gate, and this control-plane core.",
    dependsOn: ["postgres.primary", "supabase.postgrest", "redis.rate_limit"],
    observationSources: [
      source("readiness.snapshot", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:getPlatformReadinessSnapshot"),
    ],
    documentation: [
      "moderationArch/privilege/privilegeRouter.js",
      "moderationArch/privilege/privilegePolicyGate.js",
      "controlPlaneArch/",
    ],
  },
  {
    systemId: "admin.execution_intent",
    displayName: "Execution intent service",
    domain: SYSTEM_DOMAIN.CONTROL,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Single-use, action/target/scope/session/expiry-bound approval tickets for high-risk mutations.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("readiness.intents_table", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:observeTable('privileged_execution_intents')"),
    ],
    documentation: ["moderationArch/privilege/executionIntentService.js"],
  },
  {
    systemId: "admin.ops_run_ledger",
    displayName: "Ops run ledger",
    domain: SYSTEM_DOMAIN.CONTROL,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Durable pre-effect lifecycle evidence for privileged runs, including whether an effect may have occurred.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("readiness.runs_table", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:observeTable('privileged_ops_runs')"),
    ],
    documentation: ["moderationArch/privilege/opsRunLedgerService.js"],
  },
  {
    systemId: "admin.privilege_audit",
    displayName: "Privilege audit log",
    domain: SYSTEM_DOMAIN.CONTROL,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Insert-only operator evidence with three actor kinds. Required writes fail closed; ordinary reads remain best effort.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("readiness.auth_counters", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js — permission_denied / login / login_failed counts"),
    ],
    documentation: [
      "moderationArch/privilege/privilegeAuditService.js",
      "scripts/sql/2026-08-29_privilege_audit_actor_kind.sql",
    ],
  },
  {
    systemId: "platform.emergency",
    displayName: "Platform emergency state",
    domain: SYSTEM_DOMAIN.CONTROL,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    description: "Durable normal / writes-disabled / full-lockdown state, its request middleware, and the exact Root recovery chain.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("emergency.state_read", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "moderationArch/privilege/emergencyService.js:getEmergencyState"),
    ],
    documentation: ["moderationArch/emergencyMiddleware.js", "moderationArch/privilege/emergencyService.js"],
  },

  // ── Product domains ──────────────────────────────────────────────────────
  {
    systemId: "identity.main_auth",
    displayName: "Main authentication and sessions",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    description: "Normal-user identity, OAuth strategies, sessions, and the suspension/ban enforcement every product request passes.",
    dependsOn: ["postgres.primary", "session.store.main", "provider.oauth"],
    observationSources: [
      source("readiness.login_counters", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js"),
    ],
    documentation: ["middlewares/requireAuth.js", "roraArch/services/passportSetup.js"],
  },
  {
    systemId: "moderation.platform",
    displayName: "Platform moderation",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM_ENVELOPE,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    description: "The queue, subject state, read filter, reports and appeals. Applies a platform overlay to Verse content without becoming its owner.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("readiness.moderation_queues", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js — content_reports / appeal_submissions"),
    ],
    documentation: ["moderationArch/moderation/readFilter.js", "moderationArch/moderation/repository.js"],
  },
  {
    systemId: "verse.runtime",
    displayName: "Verse / Self-Verse runtime",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    // The registry can SEE it. That is not the same as being able to operate it.
    authorityBoundary: AUTHORITY_BOUNDARY.VERSE_OWNER,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Verse lifecycle, membership, recipes at runtime and the Command Panel. Owner-governed; Admin holds only the platform envelope.",
    dependsOn: ["postgres.primary", "supabase.storage", "supabase.realtime"],
    observationSources: [
      source("support.verse_counts", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/controlPlane/supportCountsService.js"),
    ],
    documentation: ["verseArch/authority/verseAuthority.js", "verseArch/lifecycle/verseLifecycleRoutes.js"],
  },
  {
    systemId: "verse.config_core",
    displayName: "Configuration Core / Variant Layer",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.VERSE_OWNER,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Owner-only Verse configuration and the Variant Layer's durable event/drift model.",
    dependsOn: ["postgres.primary"],
    observationSources: [
      source("worker.observability", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/configCore/workerObservability.js",
        "In-memory only; a restart erases it. Phase 1 YELLOW #7."),
    ],
    documentation: ["verseArch/configCore/configCoreRoutes.js", "verseArch/configCore/configCoreModel.js"],
  },
  {
    systemId: "verse.resource_core",
    displayName: "Resource Core",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.VERSE_OWNER,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Verse resources and their private-bucket media, gated by membership plus a narrow resource capability.",
    dependsOn: ["postgres.primary", "supabase.storage"],
    observationSources: [
      source("probe.storage.private", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformProbe/platformProbeTargets.js",
        "Attests the bucket answered. Says nothing about this domain's grants."),
    ],
    documentation: ["verseArch/resources/verseResourcePermissions.js"],
  },
  {
    systemId: "verse.service_outlet",
    displayName: "Verse service bindings",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.VERSE_OWNER,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Owner-attached platform services per Verse, gated by services_manage.",
    dependsOn: ["postgres.primary", "verse.runtime"],
    observationSources: [
      source("support.binding_counts", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/controlPlane/supportCountsService.js"),
    ],
    documentation: ["verseArch/serviceOutlet/serviceOutletRoutes.js"],
  },
  {
    systemId: "support.catalog",
    displayName: "Rora Support Services catalog",
    domain: SYSTEM_DOMAIN.PRODUCT_DOMAIN,
    kind: SYSTEM_KIND.SERVICE,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    // The truth Phase 1 established, carried into the registry rather than restated.
    description: "Sixteen catalog services with a durable platform overlay. Exactly ONE (recommendation_engine) has a confirmed runtime consumer; fifteen are informational.",
    dependsOn: ["postgres.primary", "admin.control_plane"],
    observationSources: [
      source("support.policy_store", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/controlPlane/supportPolicyStore.js"),
    ],
    documentation: ["verseArch/controlPlane/roraSupportCatalog.js"],
  },

  // ── Workers and schedulers ───────────────────────────────────────────────
  {
    systemId: "worker.platform_heartbeat",
    displayName: "Platform heartbeat writer",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.SCHEDULER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Writes one slot row every 300s for as long as the process lives. Its own absence is the signal.",
    dependsOn: ["backend.api", "postgres.primary"],
    observationSources: [
      source("heartbeat.platform", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformHeartbeat/platformHeartbeatWriter.js"),
    ],
    documentation: ["server.js", "scripts/sql/2026-08-20_platform_heartbeat.sql"],
  },
  {
    systemId: "worker.platform_probe",
    displayName: "Platform probe runner",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.SCHEDULER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.DURABLE,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Every 300s, reads the database and lists an unoccupied prefix in each of three buckets. Read-only by construction.",
    dependsOn: ["backend.api", "postgres.primary", "supabase.storage"],
    observationSources: [
      source("probe.observations", OBSERVATION_MECHANISM.PROBE, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/platformProbe/platformProbeRunner.js"),
    ],
    documentation: ["scripts/sql/2026-08-21_platform_probe_observations.sql"],
  },
  {
    systemId: "worker.variant_layer",
    displayName: "Variant Layer workers",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.WORKER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Durable event poller (30s), drift scan (15m) and attachment cleanup (5m). Each tick is gated on a rollout flag, so all three are dormant unless an operator opts in.",
    dependsOn: ["backend.api", "verse.config_core", "postgres.primary"],
    observationSources: [
      source("worker.observability", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/configCore/workerObservability.js",
        "Process-local. Never observed in a one-shot process; a restart erases the history."),
      source("worker.durable_registry", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/workerCollector.js -> platform_observations",
        "Persists aggregate process-local worker state; liveness and successful work remain distinct fields."),
    ],
    documentation: ["verseArch/configCore/backgroundWorkers.js"],
  },
  {
    systemId: "worker.moderation_review",
    displayName: "Moderation review scheduler",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.SCHEDULER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM_ENVELOPE,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Emission-debounced per-Verse moderation passes. A Verse with no moderation binding has its pull refused by name.",
    dependsOn: ["backend.api", "moderation.platform", "postgres.primary"],
    observationSources: [
      source("worker.durable_registry", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/workerCollector.js -> platform_observations",
        "Persists whether the event-driven scheduler is armed; no content or Verse identifier is collected."),
    ],
    documentation: ["verseArch/moderationService/moderationReviewScheduler.js"],
  },
  {
    systemId: "worker.interpretation",
    displayName: "Interpretation scheduler",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.SCHEDULER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Daily analytics interpretation over closed buckets for Verses with an analytics binding.",
    dependsOn: ["backend.api", "postgres.primary"],
    observationSources: [
      source("worker.durable_registry", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/workerCollector.js -> platform_observations",
        "Persists scheduler liveness separately from its most recent sweep outcome."),
    ],
    documentation: ["verseArch/interpretationService/interpretationScheduler.js"],
  },
  {
    systemId: "worker.retention_jobs",
    displayName: "In-process retention jobs",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.SCHEDULER,
    authorityBoundary: AUTHORITY_BOUNDARY.PLATFORM,
    stateLocation: STATE_LOCATION.LOCAL_PROCESS,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "Five setInterval cleanups: seed promotion (5m), impressions, message signals, taste checkpoints (daily), tripwire (weekly). Logs only.",
    dependsOn: ["backend.api", "postgres.primary"],
    observationSources: [
      source("retention.logs", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/closureCollector.js:retentionJobsCollector <- platform_process_runs <- server.js:retentionJob"),
    ],
    documentation: ["server.js"],
  },
  {
    systemId: "worker.embed",
    displayName: "Embedding worker",
    domain: SYSTEM_DOMAIN.WORKER,
    kind: SYSTEM_KIND.WORKER,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.CONTROLLABLE,
    description: "A separate Python process that claims embedding jobs, runs vision safety, and promotes seeds. Admin can reap its stale locks and nothing else.",
    dependsOn: ["postgres.primary", "supabase.storage"],
    observationSources: [
      source("embed.job_counts", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/portalOpsService.js:reapStaleEmbedJobs (dry run)"),
      source("embed.worker_heartbeat", OBSERVATION_MECHANISM.HEARTBEAT, SOURCE_STATUS.IMPLEMENTED,
        "embed-worker/rora_embed_worker.py:_record_worker_run -> platform_process_runs <- closureCollector.js:embedWorkerHeartbeatCollector"),
    ],
    documentation: ["embed-worker/rora_embed_worker.py", "roraArch/services/portalOpsService.js"],
  },

  // ── Providers ────────────────────────────────────────────────────────────
  {
    systemId: "provider.email",
    displayName: "Resend (transactional email)",
    domain: SYSTEM_DOMAIN.PROVIDER,
    kind: SYSTEM_KIND.PROVIDER,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "Outbound transactional email. Carries the fulfilment blasts, which is why those operations are high-blast.",
    dependsOn: [],
    observationSources: [
      source("mail.health", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED, "privilegeRouter.js:/mail/health"),
    ],
    documentation: ["roraArch/services/emailSender.js"],
  },
  {
    systemId: "provider.oauth",
    displayName: "OAuth providers (Google, Discord)",
    domain: SYSTEM_DOMAIN.PROVIDER,
    kind: SYSTEM_KIND.PROVIDER,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "Third-party sign-in and account connection strategies.",
    dependsOn: [],
    observationSources: [
      source("oauth.health", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/providerCollector.js",
        "Checks configured strategy presence and bounded provider discovery reachability; never performs a sign-in."),
    ],
    documentation: ["roraArch/services/passportSetup.js", "roraArch/contracts/oauthContracts.js"],
  },
  {
    systemId: "provider.intelligence",
    // Was "Anthropic (model provider)". One vendor name cannot truthfully
    // describe three workloads once routing is per workload — translation,
    // naming and observability can each sit on a different provider. The live
    // per-workload truth is served by
    // GET /control-plane/intelligence/routing and /intelligence/health.
    displayName: "Intelligence providers (per-workload routing)",
    domain: SYSTEM_DOMAIN.PROVIDER,
    kind: SYSTEM_KIND.PROVIDER,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OBSERVABLE_ONLY,
    description: "The intelligence provider plane behind Verse translation, aesthetic naming AND observability analysis. Routing is resolved per workload and call role by intelligenceArch, from a versioned policy with an environment bootstrap; no consumer names a vendor or a model.",
    dependsOn: [],
    observationSources: [
      source("intelligence.configured", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "verseArch/translation/core/modelProvider.mjs:isModelProviderConfigured"),
    ],
    documentation: ["verseArch/translation/core/modelProvider.mjs", "controlPlaneArch/intelligence.js"],
  },
  {
    systemId: "provider.media_sources",
    displayName: "Media source providers",
    domain: SYSTEM_DOMAIN.PROVIDER,
    kind: SYSTEM_KIND.PROVIDER,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "Giphy, Pexels, Openverse, LiveKit and Spotify integrations reached from product surfaces.",
    dependsOn: [],
    observationSources: [
      source("media.provider_health", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "observerArch/collectors/providerCollector.js",
        "Configuration-safe provider inventory plus a bounded public Openverse reachability check."),
    ],
    documentation: ["roraArch/services/gifProxyService.js", "verseArch/seedAssets/", "roraArch/services/callService.js"],
  },

  // ── Deployment ───────────────────────────────────────────────────────────
  {
    systemId: "deploy.environment",
    displayName: "Deployment environment",
    domain: SYSTEM_DOMAIN.DEPLOYMENT,
    kind: SYSTEM_KIND.ENVIRONMENT,
    authorityBoundary: AUTHORITY_BOUNDARY.EXTERNAL_OPERATOR,
    stateLocation: STATE_LOCATION.EXTERNAL,
    controllability: CONTROLLABILITY.OPAQUE,
    description: "Railway (backend) and Vercel (frontends): rollout flags, worker endpoints and secrets. Changes here alter platform behaviour with no portal evidence.",
    dependsOn: [],
    observationSources: [
      source("deploy.version", OBSERVATION_MECHANISM.POLL, SOURCE_STATUS.IMPLEMENTED,
        "roraArch/services/adminOpsService.js:getDeployedVersion",
        "Reported UNKNOWN in the Phase 1 verification process — Phase 1 YELLOW #4."),
    ],
    documentation: [".github/workflows/rora-baseline.yml"],
  },
];

// ────────────────────────────────────────────────────────────────────────────
// Indexing, validation and graph queries
// ────────────────────────────────────────────────────────────────────────────

const SYSTEMS = new Map();
for (const entry of SYSTEM_LIST) {
  if (SYSTEMS.has(entry.systemId)) {
    throw new Error(`Duplicate control-plane system id: ${entry.systemId}`);
  }
  SYSTEMS.set(entry.systemId, Object.freeze({
    ...entry,
    dependsOn: Object.freeze([...entry.dependsOn]),
    observationSources: Object.freeze([...entry.observationSources]),
    documentation: Object.freeze([...entry.documentation]),
    /** The scope that names this system as a resource. */
    scopeRef: `${SCOPE_TYPE.SYSTEM}:${entry.systemId}`,
  }));
}

// Every declared dependency must resolve. A dangling edge is a registry that
// describes a system nobody wrote, which is the exact failure §6.1 warns about
// — caught at import time rather than at the first Phase 3 correlation.
for (const system of SYSTEMS.values()) {
  for (const dependency of system.dependsOn) {
    if (!SYSTEMS.has(dependency)) {
      throw new Error(`System ${system.systemId} depends on unregistered system ${dependency}`);
    }
    if (dependency === system.systemId) {
      throw new Error(`System ${system.systemId} declares itself as a dependency`);
    }
  }
}

export class UnknownSystemError extends Error {
  constructor(systemId) {
    super(`Unknown control-plane system: ${systemId}`);
    this.name = "UnknownSystemError";
    this.code = "system_unknown";
    this.status = 404;
    this.systemId = systemId;
  }
}

export function listSystems() {
  return [...SYSTEMS.values()];
}

export function systemIds() {
  return [...SYSTEMS.keys()];
}

export function hasSystem(systemId) {
  return SYSTEMS.has(systemId);
}

/** Throws rather than returning undefined: an unknown system must never read as an empty one. */
export function getSystem(systemId) {
  const system = SYSTEMS.get(systemId);
  if (!system) throw new UnknownSystemError(systemId);
  return system;
}

export function dependenciesOf(systemId) {
  return getSystem(systemId).dependsOn.map((id) => SYSTEMS.get(id));
}

export function dependentsOf(systemId) {
  getSystem(systemId);
  return listSystems().filter((system) => system.dependsOn.includes(systemId));
}

/**
 * Everything `systemId` transitively rests on.
 *
 * Iterative with a visited set rather than recursive: `findCycles` below proves
 * the graph is acyclic at import time, but a traversal that would hang on a
 * cycle is one refactor away from being the thing that takes production down
 * while an operator is trying to diagnose an outage. Belt and braces.
 */
export function dependencyClosure(systemId) {
  getSystem(systemId);
  const seen = new Set();
  const stack = [...SYSTEMS.get(systemId).dependsOn];
  while (stack.length) {
    const next = stack.pop();
    if (seen.has(next)) continue;
    seen.add(next);
    for (const dep of SYSTEMS.get(next)?.dependsOn || []) stack.push(dep);
  }
  return [...seen].map((id) => SYSTEMS.get(id));
}

/** Everything that would be affected if `systemId` failed. */
export function dependentClosure(systemId) {
  getSystem(systemId);
  const seen = new Set();
  const stack = dependentsOf(systemId).map((system) => system.systemId);
  while (stack.length) {
    const next = stack.pop();
    if (seen.has(next)) continue;
    seen.add(next);
    for (const dependent of dependentsOf(next)) stack.push(dependent.systemId);
  }
  return [...seen].map((id) => SYSTEMS.get(id));
}

/**
 * CORE P — the data behind "multiple systems are failing; what do they share?"
 *
 * Phase 2 implements no diagnosis. It implements the SET OPERATION diagnosis
 * needs, so Phase 3 does not have to scrape source code at runtime to find out
 * that Auth and Resource Core both rest on Postgres.
 */
export function commonDependencies(systemIdList) {
  const lists = (systemIdList || []).map((id) => new Set(dependencyClosure(id).map((s) => s.systemId)));
  if (!lists.length) return [];
  const [first, ...rest] = lists;
  const shared = [...first].filter((id) => rest.every((set) => set.has(id)));
  return shared.map((id) => SYSTEMS.get(id));
}

/**
 * Cycle detection over the whole graph.
 *
 * Exported and called by a contract test rather than only run at import: a
 * cycle introduced by an edit should fail CI with the cycle NAMED, not fail the
 * server's boot with a stack overflow.
 */
export function findCycles() {
  const cycles = [];
  const state = new Map(); // systemId → 0 unvisited, 1 in-stack, 2 done
  const path = [];

  function walk(id) {
    state.set(id, 1);
    path.push(id);
    for (const dep of SYSTEMS.get(id).dependsOn) {
      const depState = state.get(dep) || 0;
      if (depState === 1) {
        cycles.push([...path.slice(path.indexOf(dep)), dep]);
      } else if (depState === 0) {
        walk(dep);
      }
    }
    path.pop();
    state.set(id, 2);
  }

  for (const id of SYSTEMS.keys()) {
    if ((state.get(id) || 0) === 0) walk(id);
  }
  return cycles;
}

const detectedCycles = findCycles();
if (detectedCycles.length) {
  throw new Error(`Control-plane system dependency cycle: ${detectedCycles.map((c) => c.join(" -> ")).join("; ")}`);
}

/** Every declared observation source, flattened. Phase 3's discovery entry point. */
export function listObservationSources({ onlyImplemented = false } = {}) {
  const out = [];
  for (const system of SYSTEMS.values()) {
    for (const src of system.observationSources) {
      if (onlyImplemented && src.status !== SOURCE_STATUS.IMPLEMENTED) continue;
      out.push({ systemId: system.systemId, ...src });
    }
  }
  return out;
}

/** The operator-facing projection. No behaviour, no secrets, safe to render. */
export function projectSystem(system) {
  return {
    systemId: system.systemId,
    displayName: system.displayName,
    domain: system.domain,
    kind: system.kind,
    authorityBoundary: system.authorityBoundary,
    stateLocation: system.stateLocation,
    controllability: system.controllability,
    description: system.description,
    scopeRef: system.scopeRef,
    dependsOn: [...system.dependsOn],
    dependents: dependentsOf(system.systemId).map((s) => s.systemId),
    observationSources: system.observationSources.map((s) => ({ ...s })),
    documentation: [...system.documentation],
  };
}
