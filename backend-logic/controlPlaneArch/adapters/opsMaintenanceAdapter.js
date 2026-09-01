// RORA CONTROL PLANE — Phase 2, §23 representative ORDINARY MUTATION.
//
// Reaping stale embedding locks is the right operation to prove the middle of
// the risk spectrum: it is a real mutation with a real effect, it is bounded
// (the service caps the batch and clamps the window), it is idempotent, and it
// already had a dry-run preview before this phase existed. Nothing about the
// domain logic changes; what changes is that the run now carries a lifecycle
// state, an effect state and a verification result instead of a bare
// success/failed.
//
// ─── WHY VERIFICATION HERE IS `inconclusive`, NOT `failed` ──────────────────
//
// §11.6 says an operation should not claim success merely because its mutation
// call returned. The natural check is "re-run the preview; are there still
// stale locks?" — but a NON-ZERO answer does not mean the reap failed. Jobs go
// stale on a clock, and one can cross the threshold between the update and the
// re-read. So a residual count is reported as INCONCLUSIVE with the numbers
// attached, and only a clean zero is `verified`.
//
// Calling that a failure would train operators to ignore the verification
// field, which is worse than not having one.

import * as portalOpsService from "../../roraArch/services/portalOpsService.js";

/** Preview: the service's own dry run, which never mutates. */
export async function previewReapStaleEmbedJobs(params = {}) {
  return portalOpsService.reapStaleEmbedJobs({
    staleMinutes: params.staleMinutes,
    dryRun: true,
  });
}

/** Execute: the same bounded service call with the dry run turned off. */
export async function executeReapStaleEmbedJobs(params = {}) {
  return portalOpsService.reapStaleEmbedJobs({
    staleMinutes: params.staleMinutes,
    dryRun: false,
  });
}

/**
 * Verify by re-reading the same window through the same bounded service.
 *
 * Never throws: a verification that throws would be indistinguishable from an
 * operation that failed, and the engine would then have to guess which. It
 * returns `inconclusive` with the error instead.
 */
export async function verifyReapStaleEmbedJobs({ params = {}, result = null } = {}) {
  try {
    const after = await portalOpsService.reapStaleEmbedJobs({
      staleMinutes: params.staleMinutes,
      dryRun: true,
    });
    const remaining = Number(after?.candidates ?? 0);
    if (remaining === 0) {
      return {
        outcome: "verified",
        evidence: { remainingStaleLocks: 0, reset: result?.reset ?? null, window: after?.cutoff ?? null },
      };
    }
    return {
      outcome: "inconclusive",
      evidence: {
        remainingStaleLocks: remaining,
        reset: result?.reset ?? null,
        note: "Locks can cross the staleness threshold between the update and this re-read, so a residual count is not proof the reap failed.",
      },
    };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}

/** Preview and execute for the auth-onboarding cleanup. PHASE 4: now engine-run. */
export async function previewCleanupAuthOnboarding(params = {}) {
  return portalOpsService.cleanupAuthOnboarding({ daysCodes: params.daysCodes, dryRun: true });
}

export async function executeCleanupAuthOnboarding({ params = {} } = {}) {
  return portalOpsService.cleanupAuthOnboarding({ daysCodes: params.daysCodes, dryRun: false });
}

/**
 * Verify the onboarding cleanup by re-previewing the same window.
 *
 * Unlike the two job operations, this one CAN be verified cleanly: expired rows
 * do not become expired again while the check runs, so a residual count is a
 * genuine signal rather than a clock artefact.
 */
export async function verifyCleanupAuthOnboarding({ params = {}, result = null } = {}) {
  try {
    const after = await portalOpsService.cleanupAuthOnboarding({ daysCodes: params.daysCodes, dryRun: true });
    const remaining = Number(after?.candidates?.pending_signups ?? 0) + Number(after?.candidates?.email_verification_codes ?? 0);
    return remaining === 0
      ? { outcome: "verified", evidence: { remaining: 0, deleted: result?.deleted ?? null } }
      : { outcome: "failed", evidence: { remaining, candidates: after?.candidates, deleted: result?.deleted ?? null } };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}
