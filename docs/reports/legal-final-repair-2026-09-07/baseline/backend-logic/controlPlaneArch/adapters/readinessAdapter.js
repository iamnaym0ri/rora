// RORA CONTROL PLANE — Phase 2, §23 representative READ-ONLY operation.
//
// The adapter boundary in one file: the control plane knows an operation
// exists, what it costs and who may run it; it does NOT know how readiness is
// computed. That stays in `adminOpsService`, which is where it was and where
// the Phase 1 truth repairs live.
//
// §11.5's rule, made concrete — Control Plane → Adapter → Domain Service →
// effect. An adapter is a thin, typed call into a bounded domain function. It
// is not a place to put business logic, and it is emphatically not a place to
// reach for `supabase` directly: doing that would make the control plane a
// generic database client with a nicer registry, which §30 forbids.

import * as adminOpsService from "../../roraArch/services/adminOpsService.js";

/**
 * Read the platform readiness snapshot.
 *
 * Returns the Phase 1 snapshot UNCHANGED. The engine wraps it in a
 * control-plane envelope; the snapshot's own shape — typed
 * available/unavailable/stale/never_observed observations — is Phase 1
 * evidence and is not re-modelled here.
 */
export async function inspectReadiness() {
  return adminOpsService.getPlatformReadinessSnapshot();
}
