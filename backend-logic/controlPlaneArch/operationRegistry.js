// RORA CONTROL PLANE — Phase 2, Core E. THE OPERATION REGISTRY.
//
// An operation is a BOUNDED DOMAIN COMMAND with a name. §10 draws the line and
// this file holds it:
//
//     BAD   update any row in table
//     GOOD  suspend user · activate emergency state · reap stale embed locks
//
// Every entry below names a domain function that already existed. There is no
// entry that takes a table name, a column, or arbitrary SQL, and the adapter
// contract makes one hard to add: an adapter receives `{ actor, scope, params,
// ctx }` and returns a result — it never receives a query.
//
// ─── THE THREE THINGS EACH ENTRY DECLARES ───────────────────────────────────
//
//   IDENTITY      operationId, owning system, capability, legacy action
//   POLICY        risk, scope type, reversibility, idempotency, typed ack
//   IMPLEMENTATION adapter, preview, verifier, and how it is reachable
//
// The third is where honesty is enforced. `migrationStatus` distinguishes an
// operation the ENGINE runs from one that is registered so the catalog is
// complete while its live route still runs Phase 1's hand-written lifecycle. A
// `declared` operation reports `not_implemented` for control-plane invocation
// and names the route that does serve it. That is §23's "documented migration
// path" as executable data rather than a paragraph in a report — the remaining
// work is a query, not a memory.
//
// ─── WHY THE CRITICAL OPERATIONS REFUSE GENERIC INVOCATION ──────────────────
//
// `POST /control-plane/operations/:id/execute` is a dispatcher over a closed
// registry, and the engine enforces every requirement an operation declares —
// so in principle a security-critical operation could go through it safely.
// `genericInvocation: "denied"` above `routine_mutation` is defence in depth
// against the case where "in principle" is doing the work: a future edit that
// weakens the engine would silently widen the blast radius of every dangerous
// operation at once. Dedicated routes keep dangerous operations reviewable one
// at a time. §41: prefer deny over accidental permissiveness.

import { PRIV_AUDIT_TARGETS } from "../moderationArch/shared/contracts.js";
import { hasCapability, getCapability } from "./capabilityRegistry.js";
import { RISK_LEVEL, VERIFICATION_REQUIREMENT, riskAtLeast, riskPolicy } from "./risk.js";
import { SCOPE_TYPE, scopes } from "./scope.js";
import { hasSystem } from "./systemRegistry.js";

import { inspectReadiness } from "./adapters/readinessAdapter.js";
import {
  executeReapStaleEmbedJobs,
  previewReapStaleEmbedJobs,
  verifyReapStaleEmbedJobs,
} from "./adapters/opsMaintenanceAdapter.js";
import {
  executeDeactivateEmergency,
  executeFullLockdown,
  executeMassSessionRevoke,
  executeWritesDisabled,
  inspectEmergencyState,
  verifyFullLockdown,
  verifyMassSessionRevoke,
  verifyNormalOperation,
  verifyWritesDisabled,
} from "./adapters/emergencyAdapter.js";
import { inspectModerationSubject } from "./adapters/moderationAdapter.js";
import {
  executeCleanupAuthOnboarding,
  previewCleanupAuthOnboarding,
  verifyCleanupAuthOnboarding,
} from "./adapters/opsMaintenanceAdapter.js";
import {
  executeReconcileRun,
  executeRetryFailedEmbedJobs,
  executeSchedulerPause,
  executeSupportCatalogPolicy,
  inspectEmbedJobs,
  inspectSchedulers,
  previewReconcileRun,
  previewRetryFailedEmbedJobs,
  previewSchedulerPause,
  previewSupportCatalogPolicy,
  verifyReconcileRun,
  verifyRetryFailedEmbedJobs,
  verifySchedulerPause,
  verifySupportCatalogPolicy,
} from "./adapters/platformOpsAdapter.js";
import {
  executeEraseUser,
  executeRestrictUser,
  previewRestrictUser,
  verifyEraseUser,
  verifyRestrictUser,
} from "./adapters/usersAdapter.js";
import {
  CONFIRMATION_BLAST_TYPED_ACK,
  REOPEN_BLAST_TYPED_ACK,
  executeConfirmationBlast,
  executeReopenBlast,
  previewConfirmationBlast,
  previewReopenBlast,
  verifyConfirmationBlast,
  verifyReopenBlast,
} from "./adapters/fulfillmentAdapter.js";
import {
  inspectMySupportAccess,
  inspectVerseEnvelopeOperation,
  inspectVerseInventory,
  requestVerseSupport,
  supportReadOperationAdapter,
} from "./adapters/verseSupportAdapter.js";

// ── PHASE 5 ────────────────────────────────────────────────────────────────
import {
  executeChangeIncidentSeverity,
  executeDeclareIncident,
  executeTransitionIncident,
  inspectIncident,
  inspectIncidents,
  previewDeclareIncident,
  previewTransitionIncident,
  verifyChangeIncidentSeverity,
  verifyDeclareIncident,
  verifyTransitionIncident,
} from "./adapters/incidentAdapter.js";
import {
  executeAuthorPolicy,
  executeSetAutomationPosture,
  executeSetPolicyEnabled,
  inspectAutomation,
  inspectAutomationPolicy,
  previewArmPolicy,
  previewAuthorPolicy,
  previewAutomationPosture,
  simulateAutomationPolicy,
  verifyAuthorPolicy,
  verifySetAutomationPosture,
  verifySetPolicyEnabled,
} from "./adapters/automationAdapter.js";
import {
  executeQuarantineVerse,
  executeReleaseVerse,
  executeRestrictVerse,
  inspectContainment,
  previewContain,
  previewQuarantine,
  previewRelease,
  verifyQuarantineVerse,
  verifyReleaseVerse,
  verifyRestrictVerse,
} from "./adapters/containmentAdapter.js";

/** How an operation reaches its effect today. */
export const MIGRATION_STATUS = Object.freeze({
  /** The control-plane engine runs the whole lifecycle for this operation. */
  ENGINE: "engine",
  /** Registered for the catalog; its live route still runs Phase 1's hand-written lifecycle. */
  DECLARED: "declared",
});

export const GENERIC_INVOCATION = Object.freeze({
  ALLOWED: "allowed",
  DENIED: "denied",
});

const OPERATION_LIST = [
  // ══ READ-ONLY ════════════════════════════════════════════════════════════
  {
    operationId: "platform.readiness.inspect",
    system: "admin.control_plane",
    capability: "platform.health.read",
    action: "view_platform_health",
    displayName: "Inspect platform readiness",
    description: "Read the typed readiness snapshot: dependencies, protection mode, heartbeat and probe observations.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: () => inspectReadiness(),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: "/platform/readiness",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.emergency.inspect",
    system: "platform.emergency",
    capability: "platform.emergency.read",
    action: "platform_kill_switch",
    displayName: "Inspect the platform emergency state",
    description: "Read the durable emergency state. Root-gated; a Mod reaching this route through the lockdown edge exception is still refused downstream.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: () => inspectEmergencyState(),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: "/emergency/state",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },

  // ══ SENSITIVE READ ═══════════════════════════════════════════════════════
  {
    operationId: "platform.moderation.subject.inspect",
    system: "moderation.platform",
    capability: "platform.moderation.inspect",
    action: "review_queue",
    displayName: "Inspect a moderation subject",
    description: "Read one subject's platform moderation state. Looks into a Verse from the platform envelope, so a purpose is required and the read is durably audited.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    // The scope is built from the CALLER'S params and then authorized. A caller
    // asking about a subject in Verse 12 is authorized over
    // `verse-envelope:12`; asking about `verse-internal:12` is not something
    // this operation can express, because its declared scope type is the
    // envelope and the engine refuses a scope of the wrong type.
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectModerationSubject({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.CONTENT,
  },

  // ══ ROUTINE MUTATION ═════════════════════════════════════════════════════
  {
    operationId: "ops.embed_jobs.reap_stale",
    system: "worker.embed",
    capability: "platform.maintenance.embed_jobs",
    action: "run_ops_reap_embed_jobs",
    displayName: "Reap stale embedding locks",
    description: "Return embedding jobs whose worker lock has outlived its lease to the pending state. Bounded batch, clamped window, idempotent.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.SYSTEM,
    buildScope: () => scopes.system("worker.embed"),
    reversible: false,
    // Idempotent: running it twice reaps nothing the second time. This is what
    // lets the engine skip the pre-effect `effect_possible` write.
    idempotent: true,
    preview: { supported: true, build: (params) => previewReapStaleEmbedJobs(params) },
    adapter: ({ params }) => executeReapStaleEmbedJobs(params),
    verify: ({ params, result }) => verifyReapStaleEmbedJobs({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: "/ops/reap-embed-jobs",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },

  // ══ SECURITY CRITICAL ════════════════════════════════════════════════════
  {
    operationId: "platform.emergency.full_lockdown",
    system: "platform.emergency",
    capability: "platform.emergency.manage",
    action: "platform_kill_switch",
    displayName: "Activate full lockdown",
    description: "Refuse product reads and writes platform-wide, leaving only the exact Root recovery chain. The highest-blast control Rora has.",
    risk: RISK_LEVEL.SECURITY_CRITICAL,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    // NOT idempotent for lifecycle purposes: re-issuing it rewrites the
    // activation record. The engine therefore writes `effect_possible` BEFORE
    // calling the adapter, so a process killed mid-activation still leaves a
    // row that says the platform may already be locked down.
    idempotent: false,
    preview: null,
    adapter: ({ actor, params, ctx }) => executeFullLockdown({ actor, params, ctx }),
    verify: () => verifyFullLockdown(),
    typedAck: "FULL LOCKDOWN",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/emergency/full-lockdown",
    auditAction: "platform_kill_switch_activated",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },

  // ══ PHASE 4 — MIGRATED FROM THE PHASE 2 BACKLOG ═════════════════════════
  //
  // Six of the eight `declared` operations now run through the engine. Each was
  // revalidated against its live route first (§7): the semantics below are the
  // ones the Phase 1 routes already had, plus the verification and
  // reconciliation the engine adds. The two that did NOT move are at the bottom
  // of this file with the reason they did not.
  {
    operationId: "platform.emergency.writes_disabled",
    system: "platform.emergency",
    capability: "platform.emergency.manage",
    action: "platform_kill_switch",
    displayName: "Disable product writes",
    description: "Refuse product writes platform-wide while leaving reads available. Privileged portal operations continue under ordinary policy.",
    risk: RISK_LEVEL.SECURITY_CRITICAL,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: false,
    preview: null,
    adapter: ({ actor, params, ctx }) => executeWritesDisabled({ actor, params, ctx }),
    verify: () => verifyWritesDisabled(),
    typedAck: "DISABLE WRITES",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/emergency/writes-disabled",
    auditAction: "platform_kill_switch_activated",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.emergency.deactivate", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.emergency.deactivate",
    system: "platform.emergency",
    capability: "platform.emergency.manage",
    action: "platform_kill_switch",
    displayName: "Return to normal operation",
    description: "Leave the emergency state. During a full lockdown this is the recovery path itself, and the edge admits it by name.",
    risk: RISK_LEVEL.SECURITY_CRITICAL,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: false,
    preview: null,
    adapter: ({ actor, ctx }) => executeDeactivateEmergency({ actor, ctx }),
    verify: () => verifyNormalOperation(),
    typedAck: "DEACTIVATE EMERGENCY",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/emergency/deactivate",
    auditAction: "platform_kill_switch_deactivated",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: null, rerunnable: true, revertible: true, note: "This IS the recovery operation." },
  },
  {
    operationId: "platform.sessions.mass_revoke",
    system: "admin.control_plane",
    capability: "platform.sessions.revoke",
    action: "mass_session_revoke",
    displayName: "Revoke every privileged session but this one",
    description: "Invalidate all operator sessions except the caller's. Every other operator must log in again with password and TOTP.",
    risk: RISK_LEVEL.SECURITY_CRITICAL,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: false,
    idempotent: true,
    preview: null,
    adapter: ({ actor, ctx }) => executeMassSessionRevoke({ actor, ctx }),
    verify: ({ actor }) => verifyMassSessionRevoke({ actor }),
    typedAck: "REVOKE SESSIONS",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/emergency/mass-revoke-sessions",
    auditAction: "session_force_revoked",
    auditTargetType: PRIV_AUDIT_TARGETS.SESSION,
    recovery: { restoredBy: null, rerunnable: true, revertible: false, note: "Operators recover by logging in again. Nothing restores a revoked session." },
  },
  {
    operationId: "platform.users.erase",
    system: "identity.main_auth",
    capability: "platform.users.erase",
    action: "erase_user",
    displayName: "Erase a user",
    description: "Irreversibly destroy a user and their cascaded records through a single atomic database transaction.",
    risk: RISK_LEVEL.SECURITY_CRITICAL,
    scopeType: SCOPE_TYPE.USER,
    buildScope: (params) => scopes.user(String(params?.userId ?? "unscoped")),
    reversible: false,
    // Atomic: the RPC either commits or raises, so a second call after a
    // failure is safe and a second call after success finds nothing to erase.
    idempotent: true,
    preview: null,
    adapter: ({ params }) => executeEraseUser({ params }),
    verify: ({ params }) => verifyEraseUser({ params }),
    typedAck: "ERASE USER",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/users/:userId/erase",
    auditAction: "user_erased",
    auditTargetType: PRIV_AUDIT_TARGETS.USER,
    recovery: { restoredBy: null, rerunnable: false, revertible: false, note: "Nothing restores an erased user. The atomic transaction is why the run can still say truthfully whether it happened." },
  },
  {
    operationId: "platform.support_catalog.set_policy",
    system: "support.catalog",
    capability: "platform.support_catalog.manage",
    action: "patch_support_service_policy",
    displayName: "Set a Support Service platform policy",
    description: "Change a service's platform availability or note. Availability changes are refused for the fifteen services with no runtime consumer.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewSupportCatalogPolicy(params) },
    adapter: ({ actor, params }) => executeSupportCatalogPolicy({ actor, params }),
    verify: ({ params, result }) => verifySupportCatalogPolicy({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: "/support-services/:serviceId/policy",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.support_catalog.set_policy", rerunnable: true, revertible: true },
  },
  {
    operationId: "ops.auth_onboarding.cleanup_expired",
    system: "identity.main_auth",
    capability: "platform.maintenance.auth_onboarding",
    action: "run_ops_cleanup_auth_onboarding",
    displayName: "Clean up expired auth onboarding rows",
    description: "Delete pending signups and verification codes past their expiry. Bounded window, batched, previewable.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.SYSTEM,
    buildScope: () => scopes.system("identity.main_auth"),
    reversible: false,
    idempotent: true,
    preview: { supported: true, build: (params) => previewCleanupAuthOnboarding(params) },
    adapter: ({ params }) => executeCleanupAuthOnboarding({ params }),
    verify: ({ params, result }) => verifyCleanupAuthOnboarding({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: "/ops/cleanup-auth-onboarding",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: null, rerunnable: true, revertible: false, note: "Deleted expired rows are not restored; re-running is safe and finds nothing." },
  },

  // ══ PHASE 4 — NEW PLATFORM OPERATIONS ═══════════════════════════════════
  //
  // Every one was found by the §5 recon in code that already existed and was
  // only reachable by a developer with a shell. None invents a capability to
  // fill a category.
  {
    operationId: "ops.embed_jobs.inspect",
    system: "worker.embed",
    capability: "platform.jobs.manage",
    action: "view_platform_jobs",
    displayName: "Inspect the embedding job queue",
    description: "Read queue depth by status, the oldest pending job, and the worker's own error messages for recent failures.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.SYSTEM,
    buildScope: () => scopes.system("worker.embed"),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectEmbedJobs({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "ops.embed_jobs.retry_failed",
    system: "worker.embed",
    capability: "platform.jobs.manage",
    action: "run_ops_retry_embed_jobs",
    displayName: "Retry failed embedding jobs",
    description:
      "Return a bounded batch of failed jobs to pending, skipping any that have exhausted their attempt ceiling. Never runs a job handler.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.SYSTEM,
    buildScope: () => scopes.system("worker.embed"),
    reversible: false,
    idempotent: true,
    preview: { supported: true, build: (params) => previewRetryFailedEmbedJobs(params) },
    adapter: ({ params }) => executeRetryFailedEmbedJobs({ params }),
    verify: ({ result }) => verifyRetryFailedEmbedJobs({ result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: null, rerunnable: true, revertible: false, note: "A re-queued job that fails again returns to error with a higher attempt count. Nothing is lost." },
  },
  {
    operationId: "platform.schedulers.inspect",
    system: "backend.api",
    capability: "platform.schedulers.manage",
    action: "view_platform_health",
    displayName: "Inspect scheduler pause state",
    description: "Read the durable pause flag every instance consults, with who set it and why.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: () => inspectSchedulers(),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.schedulers.set_pause",
    system: "backend.api",
    capability: "platform.schedulers.manage",
    action: "run_ops_scheduler_pause",
    displayName: "Pause or resume a background scheduler",
    description:
      "Set the durable flag a scheduler consults before its next pass. Reversible, survives a restart, and stops no process — a pass "
      + "already running finishes.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.WORKER,
    buildScope: (params) => scopes.worker(String(params?.schedulerId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewSchedulerPause(params) },
    adapter: ({ actor, params }) => executeSchedulerPause({ actor, params }),
    verify: ({ params }) => verifySchedulerPause({ params }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.schedulers.set_pause", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.runs.reconcile",
    system: "admin.ops_run_ledger",
    capability: "platform.runs.reconcile",
    action: "reconcile_ops_run",
    displayName: "Reconcile an open operation run",
    description:
      "Record what an operator ESTABLISHED about a run whose effect was uncertain. Three of the six outcomes leave the run open, and "
      + "`still unknown` is the default.",
    risk: RISK_LEVEL.SENSITIVE_MUTATION,
    scopeType: SCOPE_TYPE.JOB,
    buildScope: (params) => scopes.job(String(params?.runId ?? "unscoped")),
    reversible: false,
    idempotent: false,
    preview: { supported: true, build: (params) => previewReconcileRun(params) },
    adapter: ({ actor, params, ctx }) => executeReconcileRun({ actor, params, ctx }),
    verify: ({ params, result }) => verifyReconcileRun({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/runs/:runId/reconcile",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: null, rerunnable: true, revertible: false, note: "Findings accumulate; a later reconciliation adds to the history rather than replacing it." },
  },

  // ── The Verse platform envelope (§16, §17) ───────────────────────────────
  {
    operationId: "platform.verse.inventory",
    system: "verse.runtime",
    capability: "platform.verse_envelope.inspect",
    action: "view_verse_envelope",
    displayName: "List the Verse inventory",
    description:
      "The platform-side inventory Admin has never had: identity, recipe, owner reference, platform status and support-grant state. "
      + "Discloses nothing an owner governs.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectVerseInventory({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.verse.envelope_inspect",
    system: "verse.runtime",
    capability: "platform.verse_envelope.inspect",
    action: "view_verse_envelope",
    displayName: "Inspect one Verse's platform envelope",
    description:
      "Platform facts about one Verse, plus an enumeration of the owner-internal areas that are locked and the grant that would open each.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params }) => inspectVerseEnvelopeOperation({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.verse_support.request",
    system: "verse.runtime",
    capability: "platform.verse_support.administer",
    action: "request_verse_support",
    displayName: "Request Verse support access from the owner",
    description:
      "Ask a Verse owner to grant bounded read access. Writes a request that authorizes nothing; only the owner's approval creates a grant.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: false,
    preview: null,
    adapter: ({ actor, params }) => requestVerseSupport({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: null, rerunnable: false, revertible: true, note: "An operator may withdraw their own pending request." },
  },
  {
    operationId: "platform.verse_support.inspect_mine",
    system: "verse.runtime",
    capability: "platform.verse_support.administer",
    action: "view_verse_support",
    displayName: "Inspect my support requests and grants",
    description: "What this operator has asked for and what owners have granted, across every Verse.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor }) => inspectMySupportAccess({ actor }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },

  // ══ PHASE 4 — THE FOUR DELEGATED READS ══════════════════════════════════
  //
  // The only operations in the registry whose capability NO TIER satisfies.
  // Each is `sensitive_read`, so each demands a stated purpose and a durable
  // audit BEFORE disclosure — and the engine additionally writes an owner-
  // visible access event before the read, which is what makes §28's history
  // real rather than a projection of the platform audit log.
  {
    operationId: "verse.support.summary_read",
    system: "verse.runtime",
    capability: "verse.internal.support_read",
    action: "support_verse_under_grant",
    displayName: "Read a Verse's operational summary (owner-granted)",
    description: "Counts and states for one Verse: members, resources, services, configuration revision. No content, no identities.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_INTERNAL,
    buildScope: (params) => scopes.verseInternal(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params }) => supportReadOperationAdapter.supportSummary({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    requiresOwnerGrant: true,
  },
  {
    operationId: "verse.support.config_read",
    system: "verse.config_core",
    capability: "verse.internal.config_read",
    action: "support_verse_under_grant",
    displayName: "Read a Verse's configuration (owner-granted)",
    description: "The Configuration Core document and its recent revision metadata. Revision patches and actor ids are withheld.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_INTERNAL,
    buildScope: (params) => scopes.verseInternal(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params }) => supportReadOperationAdapter.configuration({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    requiresOwnerGrant: true,
  },
  {
    operationId: "verse.support.resource_read",
    system: "verse.resource_core",
    capability: "verse.internal.resource_read",
    action: "support_verse_under_grant",
    displayName: "Read a Verse's resource metadata (owner-granted)",
    description: "Titles, types and storage state of the Verse's resources. Never file contents, never a signed URL.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_INTERNAL,
    buildScope: (params) => scopes.verseInternal(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params }) => supportReadOperationAdapter.resources({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    requiresOwnerGrant: true,
  },
  {
    operationId: "verse.support.binding_read",
    system: "verse.service_outlet",
    capability: "verse.internal.binding_read",
    action: "support_verse_under_grant",
    displayName: "Read a Verse's service bindings (owner-granted)",
    description: "Which platform services are attached and whether they are working. Service RESULTS are never read.",
    risk: RISK_LEVEL.SENSITIVE_READ,
    scopeType: SCOPE_TYPE.VERSE_INTERNAL,
    buildScope: (params) => scopes.verseInternal(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params }) => supportReadOperationAdapter.bindings({ actor, params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_sensitive_read",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    requiresOwnerGrant: true,
  },

  // ══ STILL DECLARED — and the truthful reason for each (§7, §81) ══════════
  {
    operationId: "platform.users.restrict",
    system: "identity.main_auth",
    capability: "platform.users.suspend",
    action: "temp_restrict_user_short",
    displayName: "Temporarily restrict a user",
    description:
      "Write the canonical suspension state normal authentication enforces, with a bounded expiry, and revoke that user's sessions. "
      + "Reversible by lifting the restriction; nothing is deleted.",
    // CLOSURE PHASE — reclassified, not relaxed. See
    // `RISK_LEVEL.MODERATED_SUBJECT_MUTATION` for the measured blast radius and
    // the four axes on which this is STRICTER than the routine level.
    risk: RISK_LEVEL.MODERATED_SUBJECT_MUTATION,
    scopeType: SCOPE_TYPE.USER,
    buildScope: (params) => scopes.user(String(params?.userId ?? "unscoped")),
    reversible: true,
    // FALSE. Re-running extends the restriction from the moment of the second
    // call, so two identical requests do not produce an identical end state.
    idempotent: false,
    preview: { supported: true, build: (params) => previewRestrictUser(params) },
    adapter: ({ legacyActor, params, ctx }) => executeRestrictUser({ legacyActor, params, ctx }),
    verify: ({ params, result }) => verifyRestrictUser({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/users/:userId/restrict",
    auditAction: "user_restricted",
    auditTargetType: PRIV_AUDIT_TARGETS.USER,
    recovery: {
      restoredBy: null,
      rerunnable: true,
      revertible: true,
      note: "Lifting the restriction is a separate existing operation (`lift_own_ban` / `lift_any_ban`). The suspension expires on "
        + "its own clock, so a run that applied and was then forgotten still ends.",
    },
  },
  {
    operationId: "platform.fulfillment.confirmation_blast",
    system: "provider.email",
    capability: "platform.fulfillment.blast",
    action: "execute_username_confirmation_blast",
    displayName: "Send the username confirmation blast",
    description:
      "Mail every eligible reservation. External side effects that cannot be recalled once sent. The preview an operator approves is "
      + "hashed into the execution intent, and the verifier reports whether the cohort that received mail is the cohort reviewed.",
    risk: RISK_LEVEL.HIGH_BLAST,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: false,
    // Per ROW it is guarded (`confirmation_sent_at IS NULL`), so nobody is
    // mailed twice — but the OPERATION is not idempotent, because a second run
    // mails whoever arrived since the first.
    idempotent: false,
    preview: { supported: true, build: (params) => previewConfirmationBlast(params) },
    adapter: ({ params, previewPayload }) => executeConfirmationBlast({ params, previewPayload }),
    verify: ({ result }) => verifyConfirmationBlast({ result }),
    typedAck: CONFIRMATION_BLAST_TYPED_ACK,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/fulfillment/reservations/confirmation-blast/execute",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: null,
      rerunnable: true,
      revertible: false,
      note: "Sent email cannot be recalled. Each row is marked under a guard, so re-running mails nobody twice; a partially failed "
        + "blast is re-run safely and picks up only what was not sent.",
    },
  },

  // C-1 — the second fulfilment blast, brought up to the first one's standard.
  //
  // `platform.fulfillment.blast` already declared BOTH actions, so the
  // capability was designed for this from the start; only the registration and
  // the adapter were missing, which is how the two ended up with the same UI
  // and different guarantees.
  {
    operationId: "platform.fulfillment.reopen_blast",
    system: "provider.email",
    capability: "platform.fulfillment.blast",
    action: "execute_username_reopen_blast",
    displayName: "Send the username reopen-invite blast",
    description:
      "Mint a fresh one-time claim code for every approved reservation and mail the reopen invite. External side effects that "
      + "cannot be recalled, and the mail carries a credential. The approved cohort IS the dispatch list: a reservation that "
      + "becomes eligible after the approval is recorded and deliberately not mailed.",
    risk: RISK_LEVEL.HIGH_BLAST,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: false,
    // Per ROW it is guarded (`opening_invite_sent_at IS NULL`, written before
    // the send and reverted on failure), so nobody is invited twice. The
    // OPERATION is not idempotent because each run mints new codes.
    idempotent: false,
    preview: { supported: true, build: (params) => previewReopenBlast(params) },
    adapter: ({ params, previewPayload }) => executeReopenBlast({ params, previewPayload }),
    verify: ({ result }) => verifyReopenBlast({ result }),
    typedAck: REOPEN_BLAST_TYPED_ACK,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/fulfillment/reservations/reopen-blast/execute",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: null,
      rerunnable: true,
      revertible: false,
      note: "Sent email cannot be recalled and each invite carries a live claim code. Each row is marked under a guard and the "
        + "mark is reverted if the send fails, so a re-run picks up only what was not sent. Recipients who became eligible "
        + "after the approval need a fresh preview.",
    },
  },
  // ══ PHASE 5 — INCIDENTS ═════════════════════════════════════════════════
  {
    operationId: "platform.incidents.inspect",
    system: "admin.control_plane",
    capability: "platform.incidents.read",
    action: "view_platform_incidents",
    displayName: "List platform incidents",
    description: "Every incident with its state, severity, routed tier and the anomalies it was built from.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectIncidents({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.incidents.detail",
    system: "admin.control_plane",
    capability: "platform.incidents.read",
    action: "view_platform_incidents",
    displayName: "Read one incident",
    description:
      "The incident, its append-only timeline, every run attributed to it, and the six questions §76 says an operator arrives with.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectIncident({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.incident.declare",
    system: "admin.control_plane",
    capability: "platform.incidents.manage",
    action: "manage_platform_incident",
    displayName: "Declare an incident",
    description:
      "Open an incident record for a system. Deduplicates against any open incident sharing its correlation key, linking the new "
      + "evidence rather than opening a second record for the same failure.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: false,
    preview: { supported: true, build: (params) => previewDeclareIncident(params) },
    adapter: ({ actor, params, ctx }) => executeDeclareIncident({ actor, params, ctx }),
    verify: ({ result }) => verifyDeclareIncident({ result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: "platform.incident.transition",
      rerunnable: true,
      revertible: false,
      note: "An incident record is never deleted. A declaration made in error is resolved and closed with a note saying so, because "
        + "the timeline of what operators believed at the time is itself evidence.",
    },
  },
  {
    operationId: "platform.incident.transition",
    system: "admin.control_plane",
    capability: "platform.incidents.manage",
    action: "manage_platform_incident",
    displayName: "Move an incident to its next state",
    description:
      "Advance an incident through investigating, contained, recovering, monitoring and resolved. Resolution refuses while runs "
      + "attached to the incident still have an unresolved effect, unless a person explicitly accepts that uncertainty.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: false,
    idempotent: false,
    preview: { supported: true, build: (params) => previewTransitionIncident(params) },
    adapter: ({ actor, params, ctx }) => executeTransitionIncident({ actor, params, ctx }),
    verify: ({ params, result }) => verifyTransitionIncident({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: "platform.incident.transition",
      rerunnable: false,
      revertible: true,
      note: "Most transitions can be walked back — a resolved incident that recurs reopens as investigating. Only `closed` is final, "
        + "and it is a separate operation for that reason.",
    },
  },
  {
    operationId: "platform.incident.set_severity",
    system: "admin.control_plane",
    capability: "platform.incidents.manage",
    action: "manage_platform_incident",
    displayName: "Change an incident's severity",
    description:
      "Override the derived severity. A person's override is permanent — a later automatic evaluation does not restore the "
      + "deterministic basis, because the fact that somebody disagreed with the computation is itself evidence.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params, ctx }) => executeChangeIncidentSeverity({ actor, params, ctx }),
    verify: ({ params, result }) => verifyChangeIncidentSeverity({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.incident.set_severity", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.incident.close",
    system: "admin.control_plane",
    capability: "platform.incidents.close",
    action: "close_platform_incident",
    displayName: "Close an incident record",
    description:
      "Finalize a resolved incident. An incident at moderate severity or above may only be closed by a person, enforced at the "
      + "capability and again in the service.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: false,
    idempotent: true,
    preview: { supported: true, build: (params) => previewTransitionIncident({ ...params, state: "closed" }) },
    adapter: ({ actor, params, ctx }) => executeTransitionIncident({ actor, params: { ...params, state: "closed" }, ctx }),
    verify: ({ params, result }) => verifyTransitionIncident({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: null,
      rerunnable: true,
      revertible: false,
      note: "Nothing returns from closed. A recurrence is a new incident, which is the honest description of a failure that came back.",
    },
  },

  // ══ PHASE 5 — AUTOMATION POLICY ═════════════════════════════════════════
  {
    operationId: "platform.automation.inspect",
    system: "admin.control_plane",
    capability: "platform.automation.author",
    action: "view_automation_policies",
    displayName: "Read automation policy and posture",
    description:
      "Every policy, its conditions and limits, the global posture, and the recent decision record — including the evaluations that "
      + "decided NOT to act, which are the majority and the interesting ones.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectAutomation({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.automation.policy_detail",
    system: "admin.control_plane",
    capability: "platform.automation.author",
    action: "view_automation_policies",
    displayName: "Read one automation policy",
    description: "One policy with its full condition list and its complete decision history.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectAutomationPolicy({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.automation.simulate",
    system: "admin.control_plane",
    capability: "platform.automation.author",
    action: "view_automation_policies",
    displayName: "Simulate a policy against live evidence",
    description:
      "Run the whole safety gate against the real platform right now and report what it would decide — every condition, whether it "
      + "holds, and the number it holds on. Executes nothing: the runner is called with `simulate`, which returns before the "
      + "operation engine is ever reached.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => simulateAutomationPolicy({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.automation.author_policy",
    system: "admin.control_plane",
    capability: "platform.automation.author",
    action: "author_automation_policy",
    displayName: "Write an automation policy",
    description:
      "Create or modify a policy. Either way it lands DISABLED — writing a policy and permitting it to act are different decisions "
      + "with different tiers, and a modified policy loses the arming the previous text was approved with.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: false,
    preview: { supported: true, build: (params) => previewAuthorPolicy(params) },
    adapter: ({ actor, params, ctx }) => executeAuthorPolicy({ actor, params, ctx }),
    verify: ({ result }) => verifyAuthorPolicy({ result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: "platform.automation.author_policy",
      rerunnable: true,
      revertible: true,
      note: "A policy that should not exist is disabled, which stops it acting immediately, and its decision history is kept.",
    },
  },
  {
    operationId: "platform.automation.arm_policy",
    system: "admin.control_plane",
    capability: "platform.automation.arm",
    action: "arm_automation",
    displayName: "Arm an automation policy",
    description:
      "Permit the automation runner to perform this policy's operation unattended. Re-checks eligibility at arming time, because the "
      + "operation registry can change between drafting a policy and arming it. Clears a tripped circuit breaker, since a person "
      + "deciding to turn it back on is the human decision the breaker was waiting for.",
    risk: RISK_LEVEL.SENSITIVE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewArmPolicy(params) },
    adapter: ({ actor, params, ctx }) => executeSetPolicyEnabled({ actor, params: { ...params, enabled: true }, ctx }),
    verify: ({ params, result }) => verifySetPolicyEnabled({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/automation/policies/:policyId/arm",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.automation.halt_policy", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.automation.halt_policy",
    system: "admin.control_plane",
    capability: "platform.automation.halt",
    action: "halt_automation",
    displayName: "Disable an automation policy",
    description:
      "Stop one policy acting. Deliberately the cheapest authority in the phase and deliberately free of step-up: an emergency stop "
      + "that requires re-authentication is an emergency stop that fails when the identity provider is the thing that is broken.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ actor, params, ctx }) => executeSetPolicyEnabled({ actor, params: { ...params, enabled: false }, ctx }),
    verify: ({ params, result }) => verifySetPolicyEnabled({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.automation.arm_policy", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.automation.pause",
    system: "admin.control_plane",
    capability: "platform.automation.halt",
    action: "halt_automation",
    displayName: "Pause all automation",
    description:
      "One durable switch that stops every policy, everywhere, immediately. It survives a restart because it is a database row, not "
      + "a variable in whichever process happened to receive the request.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewAutomationPosture({ ...params, posture: "paused" }) },
    adapter: ({ actor, params, ctx }) => executeSetAutomationPosture({ actor, params: { ...params, posture: "paused" }, ctx }),
    verify: ({ params, result }) => verifySetAutomationPosture({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.automation.resume", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.automation.resume",
    system: "admin.control_plane",
    capability: "platform.automation.arm",
    action: "arm_automation",
    displayName: "Resume automation platform-wide",
    description:
      "Lift the global pause. The asymmetry with pausing is the point: stopping automation is a mod's to reach in a hurry, starting "
      + "it again is Root's and is re-authenticated.",
    risk: RISK_LEVEL.SENSITIVE_MUTATION,
    scopeType: SCOPE_TYPE.PLATFORM,
    buildScope: () => scopes.platform(),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewAutomationPosture({ ...params, posture: "enabled" }) },
    adapter: ({ actor, params, ctx }) => executeSetAutomationPosture({ actor, params: { ...params, posture: "enabled" }, ctx }),
    verify: ({ params, result }) => verifySetAutomationPosture({ params, result }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/automation/resume",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.automation.pause", rerunnable: true, revertible: true },
  },

  // ══ PHASE 5 — VERSE PLATFORM CONTAINMENT ════════════════════════════════
  {
    operationId: "platform.verse.containment_inspect",
    system: "verse.runtime",
    capability: "platform.verse.containment",
    action: "release_verse_platform",
    displayName: "Read Verse containment",
    description:
      "Which Verses are contained, the history for one, and the containment contract itself — the seven surfaces it reaches and the "
      + "five it does not.",
    risk: RISK_LEVEL.READ_ONLY,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "all")),
    reversible: true,
    idempotent: true,
    preview: null,
    adapter: ({ params }) => inspectContainment({ params }),
    verify: null,
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.ALLOWED,
    httpPath: null,
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
  },
  {
    operationId: "platform.verse.restrict",
    system: "verse.runtime",
    capability: "platform.verse.containment",
    action: "restrict_verse_platform",
    displayName: "Withhold a Verse from discovery and admission",
    description:
      "Stop Rora promoting a Verse and stop new people joining it. Existing members keep full access and nothing inside the Verse "
      + "changes — not its visibility, not its config, not its content, not its membership.",
    risk: RISK_LEVEL.SENSITIVE_MUTATION,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewContain(params) },
    adapter: ({ actor, params, ctx }) => executeRestrictVerse({ actor, params, ctx }),
    verify: ({ params }) => verifyRestrictVerse({ params }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/verses/:verseId/containment/restrict",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.verse.release", rerunnable: true, revertible: true },
  },
  {
    operationId: "platform.verse.quarantine",
    system: "verse.runtime",
    capability: "platform.verse.quarantine",
    action: "quarantine_verse_platform",
    displayName: "Quarantine a Verse",
    description:
      "Stop Rora serving a Verse at all seven enumerated surfaces: discovery, search, preview, name resolution, invites, joining and "
      + "every Verse-runtime route. Nothing inside is edited or deleted, and releasing it restores platform access unchanged.",
    risk: RISK_LEVEL.HIGH_BLAST,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewQuarantine(params) },
    adapter: ({ actor, params, ctx }) => executeQuarantineVerse({ actor, params, ctx }),
    verify: ({ params }) => verifyQuarantineVerse({ params }),
    typedAck: "QUARANTINE",
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/verses/:verseId/containment/quarantine",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: {
      restoredBy: "platform.verse.release",
      rerunnable: true,
      revertible: true,
      note: "Release is Root's too, deliberately: a quarantine an admin could undo would make the tier on the way in decorative.",
    },
  },
  {
    operationId: "platform.verse.release",
    system: "verse.runtime",
    capability: "platform.verse.containment",
    action: "release_verse_platform",
    displayName: "Release a Verse from containment",
    description:
      "Return a Verse to normal platform standing. Releasing a QUARANTINE requires Root; releasing a restriction is admin's, which "
      + "is the same authority that applied it.",
    risk: RISK_LEVEL.ROUTINE_MUTATION,
    scopeType: SCOPE_TYPE.VERSE_ENVELOPE,
    buildScope: (params) => scopes.verseEnvelope(String(params?.verseId ?? "unscoped")),
    reversible: true,
    idempotent: true,
    preview: { supported: true, build: (params) => previewRelease(params) },
    adapter: ({ actor, params, ctx }) => executeReleaseVerse({ actor, params, ctx }),
    verify: ({ params }) => verifyReleaseVerse({ params }),
    typedAck: null,
    migrationStatus: MIGRATION_STATUS.ENGINE,
    genericInvocation: GENERIC_INVOCATION.DENIED,
    httpPath: "/control-plane/verses/:verseId/containment/release",
    auditAction: "control_plane_operation",
    auditTargetType: PRIV_AUDIT_TARGETS.PLATFORM,
    recovery: { restoredBy: "platform.verse.restrict", rerunnable: true, revertible: true },
  },
];

const OPERATIONS = new Map();
for (const entry of OPERATION_LIST) {
  if (OPERATIONS.has(entry.operationId)) {
    throw new Error(`Duplicate operation id: ${entry.operationId}`);
  }
  if (!hasSystem(entry.system)) {
    throw new Error(`Operation ${entry.operationId} names unregistered system ${entry.system}`);
  }
  if (!hasCapability(entry.capability)) {
    throw new Error(`Operation ${entry.operationId} names unregistered capability ${entry.capability}`);
  }
  const capability = getCapability(entry.capability);
  if (!capability.scopeTypes.has(entry.scopeType)) {
    throw new Error(
      `Operation ${entry.operationId} operates on scope type ${entry.scopeType}, which capability ${entry.capability} does not accept`,
    );
  }
  if (entry.action && !capability.actions.includes(entry.action)) {
    throw new Error(
      `Operation ${entry.operationId} declares action "${entry.action}" which capability ${entry.capability} does not cover`,
    );
  }
  // The generic-invocation ceiling, enforced at import rather than at request
  // time: a dangerous operation cannot become generically invokable by an edit
  // that a reviewer skims past.
  if (entry.genericInvocation === GENERIC_INVOCATION.ALLOWED && riskAtLeast(entry.risk, RISK_LEVEL.SENSITIVE_MUTATION)) {
    throw new Error(
      `Operation ${entry.operationId} at risk ${entry.risk} may not be generically invokable in Phase 2`,
    );
  }
  if (entry.migrationStatus === MIGRATION_STATUS.ENGINE && typeof entry.adapter !== "function") {
    throw new Error(`Operation ${entry.operationId} is marked engine-migrated but has no adapter`);
  }
  if (entry.migrationStatus === MIGRATION_STATUS.DECLARED && typeof entry.adapter === "function") {
    throw new Error(`Operation ${entry.operationId} is marked declared but supplies an adapter; mark it engine-migrated`);
  }
  // PHASE 4 — a declared operation must say WHAT blocks it, not merely that it
  // is declared. "Not migrated" with no reason is how a backlog becomes a
  // permanent resting place.
  if (entry.migrationStatus === MIGRATION_STATUS.DECLARED && !entry.migrationNote) {
    throw new Error(`Operation ${entry.operationId} is declared and must carry a migrationNote saying why`);
  }
  // PHASE 4 — an operation over `verse-internal` MUST require an owner grant,
  // and its capability must be one no tier satisfies. This is the structural
  // guard against a future operation reaching owner internals on tier alone.
  if (entry.scopeType === SCOPE_TYPE.VERSE_INTERNAL) {
    if (capability.minTier !== null) {
      throw new Error(`Operation ${entry.operationId} reaches verse-internal through a capability with a human tier floor`);
    }
    if (!capability.grantSources.has("verse_owner_grant")) {
      throw new Error(`Operation ${entry.operationId} reaches verse-internal without requiring an owner grant`);
    }
    if (entry.requiresOwnerGrant !== true) {
      throw new Error(`Operation ${entry.operationId} reaches verse-internal and must declare requiresOwnerGrant: true`);
    }
  }
  // A security-critical operation whose risk policy demands verification must
  // actually declare a verifier. Without this, `verification: "required"` would
  // be satisfied by the engine's fallback — an `inconclusive` result — and the
  // strongest requirement in the risk model would quietly become the weakest.
  if (entry.migrationStatus === MIGRATION_STATUS.ENGINE
    && riskPolicy(entry.risk).verification === VERIFICATION_REQUIREMENT.REQUIRED
    && typeof entry.verify !== "function") {
    throw new Error(`Operation ${entry.operationId} is ${entry.risk} and must declare a verifier`);
  }

  OPERATIONS.set(entry.operationId, Object.freeze({
    migrationNote: null,
    blockedBy: null,
    requiresOwnerGrant: false,
    recovery: null,
    ...entry,
    scopeRef: null,
  }));
}

export class UnknownOperationError extends Error {
  constructor(operationId) {
    super(`Unknown control-plane operation: ${operationId}`);
    this.name = "UnknownOperationError";
    this.code = "operation_unknown";
    this.status = 404;
    this.operationId = operationId;
  }
}

export function listOperations() {
  return [...OPERATIONS.values()];
}

export function hasOperation(operationId) {
  return OPERATIONS.has(operationId);
}

export function getOperation(operationId) {
  const operation = OPERATIONS.get(operationId);
  if (!operation) throw new UnknownOperationError(operationId);
  return operation;
}

export function operationsForSystem(systemId) {
  return listOperations().filter((operation) => operation.system === systemId);
}

/** The remaining migration work, as data. §23's "documented migration path". */
export function migrationBacklog() {
  return listOperations()
    .filter((operation) => operation.migrationStatus === MIGRATION_STATUS.DECLARED)
    .map((operation) => ({
      operationId: operation.operationId,
      risk: operation.risk,
      httpPath: operation.httpPath,
      blockedBy: operation.blockedBy,
      note: operation.migrationNote,
    }));
}

/** The (operationId, action, risk) triples the risk model's Phase 1 compatibility check consumes. */
export function riskCompatibilityTriples() {
  return listOperations()
    .filter((operation) => Boolean(operation.action))
    .map((operation) => ({ operationId: operation.operationId, action: operation.action, risk: operation.risk }));
}

/** Operator-facing projection. Functions are stripped; only their presence is reported. */
export function projectOperation(operation) {
  return {
    operationId: operation.operationId,
    system: operation.system,
    capability: operation.capability,
    action: operation.action,
    displayName: operation.displayName,
    description: operation.description,
    risk: operation.risk,
    scopeType: operation.scopeType,
    reversible: operation.reversible,
    idempotent: operation.idempotent,
    previewSupported: Boolean(operation.preview?.build),
    verificationSupported: typeof operation.verify === "function",
    typedAck: operation.typedAck,
    migrationStatus: operation.migrationStatus,
    migrationNote: operation.migrationNote,
    blockedBy: operation.blockedBy,
    genericInvocation: operation.genericInvocation,
    httpPath: operation.httpPath,
    // PHASE 4 — §41's recovery story, carried to the operator surface. `null`
    // means the operation has not declared one, which is itself worth showing.
    recovery: operation.recovery,
    requiresOwnerGrant: operation.requiresOwnerGrant,
  };
}

/** Every operation that reaches owner internals. Used by the moat regressions. */
export function ownerGrantOperations() {
  return listOperations().filter((operation) => operation.requiresOwnerGrant === true);
}

/** §47 — can Admin operate this system, and how? Powers the system detail page. */
export function operationCoverageBySystem() {
  const bySystem = new Map();
  for (const operation of listOperations()) {
    if (!bySystem.has(operation.system)) {
      bySystem.set(operation.system, { systemId: operation.system, operations: [], engine: 0, declared: 0, byRisk: {} });
    }
    const entry = bySystem.get(operation.system);
    entry.operations.push(operation.operationId);
    entry[operation.migrationStatus === MIGRATION_STATUS.ENGINE ? "engine" : "declared"] += 1;
    entry.byRisk[operation.risk] = (entry.byRisk[operation.risk] || 0) + 1;
  }
  return [...bySystem.values()];
}
