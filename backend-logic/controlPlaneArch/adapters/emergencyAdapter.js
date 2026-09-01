// RORA CONTROL PLANE — Phase 2, §23 representative CRITICAL INTENT-BOUND
// MUTATION, and §25's instruction not to redesign emergency behaviour.
//
// Nothing about the emergency SEMANTICS changes here. `emergencyService` still
// owns the state transition, still re-runs `assertCan`, still refuses without
// `stepUpVerified`, and the middleware's state/role matrix is untouched. What
// the control plane adds is the two things §11.6 and §11.7 ask for and Phase 1
// did not have:
//
//     VERIFY        read the durable state back and check it actually says
//                   `full_lockdown`, instead of trusting that the update
//                   returned;
//     RECONCILE     when that read cannot answer, the run lands in
//                   `reconciliation_required` with `effect_possible` rather
//                   than in a `failed` that erases what may have happened.
//
// ─── THE CASE THIS EXISTS FOR ───────────────────────────────────────────────
//
// Root activates full lockdown. The write succeeds. The read-back times out
// because the database is the reason Root is locking down in the first place.
// Before this phase the run said `failed`, and an operator reading `failed`
// during an incident concludes the platform is NOT locked down — when it is.
// That is the single most dangerous wrong answer this console can give, and
// Scenario H in the brief is exactly it.

import * as emergencyService from "../../moderationArch/privilege/emergencyService.js";
import { EMERGENCY_STATES } from "../../moderationArch/shared/contracts.js";
import * as authService from "../../moderationArch/privilege/privilegeAuthService.js";

/** Read the durable emergency state. Read-only; the route above it is Root-gated. */
export async function inspectEmergencyState() {
  const state = await emergencyService.getEmergencyState();
  return { state };
}

/**
 * Activate full lockdown.
 *
 * `ctx` carries the Phase 1 request context — `{ ipAddress, sessionId,
 * stepUpVerified }` — and `stepUpVerified` is set by the engine ONLY after an
 * execution intent was consumed. The service's own `if (!stepUpVerified) throw`
 * therefore still guards the effect; the engine did not replace that check, it
 * fed it.
 */
export async function executeFullLockdown({ actor, params = {}, ctx = {} }) {
  const state = await emergencyService.activateFullLockdown(
    actor,
    { message: params.message },
    ctx,
  );
  return { state, target: EMERGENCY_STATES.FULL_LOCKDOWN };
}

/**
 * Read the durable state back.
 *
 * Three outcomes, and the third is the one that matters:
 *   verified      — the durable row says what we asked it to say;
 *   failed        — it says something else. The effect did not take.
 *   inconclusive  — we could not find out. NOT a failure, and not a success.
 */
export async function verifyEmergencyState({ expected }) {
  try {
    const current = await emergencyService.getEmergencyState();
    const actual = current?.state ?? null;
    if (actual === expected) {
      return { outcome: "verified", evidence: { expected, actual } };
    }
    return { outcome: "failed", evidence: { expected, actual } };
  } catch (error) {
    return {
      outcome: "inconclusive",
      evidence: {
        expected,
        error: error?.message || String(error),
        note: "The durable emergency state could not be read back. The effect may or may not have taken.",
      },
    };
  }
}

export function verifyFullLockdown() {
  return verifyEmergencyState({ expected: EMERGENCY_STATES.FULL_LOCKDOWN });
}

// ─── PHASE 4 — the rest of the emergency family, migrated ───────────
//
// Phase 2 migrated full lockdown alone and said why: lockdown is the trapdoor
// and deactivate is the escape hatch, and changing both in one phase is two
// simultaneous changes to one safety mechanism. Lockdown has now shipped and
// been through its regressions, so the sequencing reason is spent and the three
// remaining controls move together — leaving one of four on a hand-written
// lifecycle would be the worse outcome, because an operator would face two
// different failure vocabularies during the same incident.

export async function executeWritesDisabled({ actor, params = {}, ctx = {} }) {
  const state = await emergencyService.activateWritesDisabled(actor, { message: params.message }, ctx);
  return { state, target: EMERGENCY_STATES.WRITES_DISABLED };
}

export function verifyWritesDisabled() {
  return verifyEmergencyState({ expected: EMERGENCY_STATES.WRITES_DISABLED });
}

export async function executeDeactivateEmergency({ actor, ctx = {} }) {
  const state = await emergencyService.deactivateKillSwitch(actor, ctx);
  return { state, target: EMERGENCY_STATES.NORMAL };
}

export function verifyNormalOperation() {
  return verifyEmergencyState({ expected: EMERGENCY_STATES.NORMAL });
}

export async function executeMassSessionRevoke({ actor, ctx = {} }) {
  return emergencyService.massSessionRevoke(actor, ctx);
}

/**
 * Verify a mass revoke by counting what survived.
 *
 * The operation revokes every privileged session EXCEPT the caller's, so the
 * truthful post-condition is "exactly one session remains, and it is mine".
 * More than one means the revoke did not take; ZERO means the caller revoked
 * themselves, which would be a defect worth surfacing loudly rather than
 * reporting as a clean success.
 */
export async function verifyMassSessionRevoke({ actor }) {
  try {
    const sessions = await authService.listActiveSessions({});
    const remaining = Array.isArray(sessions) ? sessions.length : null;
    if (remaining === null) {
      return { outcome: "inconclusive", evidence: { reason: "session_list_unreadable" } };
    }
    const mine = (sessions || []).filter((s) => String(s.account_id ?? s.accountId) === String(actor?.id));
    if (remaining === 1 && mine.length === 1) {
      return { outcome: "verified", evidence: { remainingSessions: 1, callerSessionRetained: true } };
    }
    return {
      outcome: "failed",
      evidence: {
        remainingSessions: remaining,
        callerSessionRetained: mine.length > 0,
        note: remaining === 0
          ? "No privileged session survived, including the caller's. That is not the intended effect."
          : "More than one privileged session survived the revoke.",
      },
    };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}
