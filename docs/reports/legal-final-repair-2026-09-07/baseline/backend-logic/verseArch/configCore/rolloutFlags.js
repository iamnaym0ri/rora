// =====================================================================
// Variant Layer — Config Core — Rollout & fallback flags (Phase 3, §23)
// =====================================================================
//
// Observable, safe-defaulted flags that gate the Phase 3 activation. Every flag
// defaults OFF so the repository-of-record ships DORMANT: nothing canonicalizes,
// no route is reachable, no writer changes behavior until an operator opts in
// AFTER the authority-aware backend is deployed. No flag can enable dual writes.
//
// Rules (brief §23):
//   - flags have safe defaults (OFF);
//   - flag state is observable (snapshot);
//   - disabling a canonical runtime feature never silently reactivates
//     builder_config writes (the DB write-guard is independent of any flag);
//   - the legacy runtime lane remains available through Phase 11.

function envOn(key) {
  const v = process.env[key];
  return v === "1" || v === "true" || v === "on";
}

export const ROLLOUT_FLAG_KEYS = Object.freeze({
  // Config Core owner mutation routes (Phase 2 flag; still OFF).
  routesEnabled: "VARIANT_CONFIG_CORE_ROUTES_ENABLED",
  // ID-first creation primitive (Phase 2 flag; still OFF).
  idFirstEnabled: "VARIANT_ID_FIRST_ENABLED",
  // W-1/W-2/W-3 authority-aware routing. When OFF, the writers behave EXACTLY as
  // legacy today. Turning it ON is safe only once the backend is deployed.
  authorityAwareWriters: "VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED",
  // The authority-aware config/compiler provider (recompute-on-read).
  canonicalProviderEnabled: "VARIANT_CANONICAL_PROVIDER_ENABLED",
  // Realtime invalidation broadcast.
  realtimeInvalidationEnabled: "VARIANT_REALTIME_INVALIDATION_ENABLED",
  // Durable event poller worker.
  eventPollerEnabled: "VARIANT_EVENT_POLLER_ENABLED",
  // Drift job.
  driftJobEnabled: "VARIANT_DRIFT_JOB_ENABLED",
  // Phase 3 RECOVERY — incident maintenance. When ON, the config WRITERS
  // (W-1 owner PATCH, W-2 eligible create, W-3 recipe migration) and the
  // generic Config Core mutation/rollback routes return a typed temporary-
  // maintenance response BEFORE any DB mutation, so the audited projection
  // repair (run via the service-role RPC path) cannot race a live writer.
  // Reads/browse are unaffected; repair tooling is unaffected (it does not
  // go through the HTTP writers). NEVER use authorityAwareWriters=OFF as
  // containment — that would collide W-1 with VL018 and let W-2 create legacy.
  phase3Maintenance: "VARIANT_PHASE3_MAINTENANCE_ENABLED",
});

export function getRolloutFlags() {
  return {
    routesEnabled: envOn(ROLLOUT_FLAG_KEYS.routesEnabled),
    idFirstEnabled: envOn(ROLLOUT_FLAG_KEYS.idFirstEnabled),
    authorityAwareWriters: envOn(ROLLOUT_FLAG_KEYS.authorityAwareWriters),
    canonicalProviderEnabled: envOn(ROLLOUT_FLAG_KEYS.canonicalProviderEnabled),
    realtimeInvalidationEnabled: envOn(ROLLOUT_FLAG_KEYS.realtimeInvalidationEnabled),
    eventPollerEnabled: envOn(ROLLOUT_FLAG_KEYS.eventPollerEnabled),
    driftJobEnabled: envOn(ROLLOUT_FLAG_KEYS.driftJobEnabled),
    phase3Maintenance: envOn(ROLLOUT_FLAG_KEYS.phase3Maintenance),
  };
}

// Convenience predicate for the writer guards (Phase 3 recovery containment).
export function phase3MaintenanceActive() {
  return envOn(ROLLOUT_FLAG_KEYS.phase3Maintenance);
}

// Typed temporary-maintenance response body (no internal state leaked).
export const PHASE3_MAINTENANCE_RESPONSE = Object.freeze({
  error: "Configuration changes are temporarily paused for scheduled maintenance. Please try again shortly.",
  code: "phase3_maintenance",
});

// Observable snapshot for /health-style introspection (never logs secrets).
export function rolloutFlagsSnapshot() {
  const f = getRolloutFlags();
  return {
    ...f,
    // Phase 3 recovery containment flag (booleans only, safe to expose).
    // Invariant reminder: no flag makes builder_config writable on a canonical
    // Verse — that is enforced by the DB trigger regardless of flag state.
    canonicalBuilderConfigFrozenByDb: true,
    legacyRuntimeLaneAvailable: true,
  };
}
