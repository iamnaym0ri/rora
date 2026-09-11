// RORA CONTROL PLANE — Phase 2, Core G. THE OPERATION STATE MACHINE.
//
// §12's critical rule, and the whole reason this file is separate from the
// engine that drives it:
//
//     "Failed" must not erase whether the underlying effect may have occurred.
//
// Phase 1's ledger has three statuses — `running`, `success`, `failed` — and
// `failed` answers a different question than an operator needs. "The emergency
// activation failed" does not tell them whether writes are currently disabled.
// One of those two failures means try again; the other means go and look.
//
// ─── TWO AXES, NOT ONE ──────────────────────────────────────────────────────
//
// The fix is not more statuses. It is a second axis:
//
//     LIFECYCLE_STATE   where the run got to
//     EFFECT_STATE      what is true of the world
//
// They are genuinely independent. `failed_after_effect` + `effect_applied` is a
// run that did the thing and then could not say so. `failed_after_effect` +
// `effect_possible` is a run that may or may not have. Collapsed into one enum
// those need six names that nobody would keep straight; as two they need four
// and three, and every pair means exactly one thing.
//
// ─── WHERE `effect_possible` COMES FROM ─────────────────────────────────────
//
// Not from a guess after the fact. The engine WRITES it before invoking a
// non-idempotent adapter, so a process killed mid-effect leaves a durable row
// that already says "this may have happened". A row that only learns its effect
// state from the code that follows the effect is a row that learns nothing when
// that code never runs — which is the failure mode the whole axis exists for.
//
// Idempotent operations skip the pre-write: for those, `effect_possible` and
// `no_effect` have the same remedy (run it again), so paying a database round
// trip per invocation to distinguish them buys nothing.

/** Where a run got to. Nine states, each with a distinct operator response. */
export const LIFECYCLE_STATE = Object.freeze({
  /** Durable evidence exists; the adapter has not been called. */
  STARTED: "started",
  /** The adapter returned. Verification is pending or not required. */
  EXECUTED: "executed",
  /** Executed and — where a verifier exists — verified. The only clean terminal. */
  COMPLETED: "completed",
  /** Refused, invalid or unauthorized. Provably nothing happened. */
  FAILED_BEFORE_EFFECT: "failed_before_effect",
  /** The adapter threw, or reporting failed, after the effect had begun. */
  FAILED_AFTER_EFFECT: "failed_after_effect",
  /** Verification ran and DETERMINED the desired state does not hold. */
  VERIFICATION_FAILED: "verification_failed",
  /** Open, terminal for this run, and waiting for a human or a reconciler. */
  RECONCILIATION_REQUIRED: "reconciliation_required",
  /** A later pass resolved the uncertainty. Records what it found. */
  RECONCILED: "reconciled",
  /** Abandoned before any effect, deliberately. */
  CANCELLED: "cancelled",
});

/** What is true of the world. Four states. */
export const EFFECT_STATE = Object.freeze({
  /** Proven: nothing was changed. */
  NO_EFFECT: "no_effect",
  /** Unproven in both directions. The honest answer, and the expensive one. */
  EFFECT_POSSIBLE: "effect_possible",
  /** The adapter reported that it changed the world. */
  EFFECT_APPLIED: "effect_applied",
  /** A reconciliation undid it. */
  EFFECT_REVERTED: "effect_reverted",
});

/** Terminal lifecycle states: nothing follows without a new run or a reconciliation. */
export const TERMINAL_STATES = Object.freeze(new Set([
  LIFECYCLE_STATE.COMPLETED,
  LIFECYCLE_STATE.FAILED_BEFORE_EFFECT,
  LIFECYCLE_STATE.RECONCILED,
  LIFECYCLE_STATE.CANCELLED,
]));

/**
 * States that mean "an operator must look at this".
 *
 * Exported because the readiness surface and Phase 3's anomaly rules both need
 * the same answer, and two lists of open states is two chances for one of them
 * to forget `verification_failed`.
 */
export const OPEN_STATES = Object.freeze(new Set([
  LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
  LIFECYCLE_STATE.VERIFICATION_FAILED,
  LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
]));

const ALLOWED_TRANSITIONS = Object.freeze({
  [LIFECYCLE_STATE.STARTED]: [
    LIFECYCLE_STATE.EXECUTED,
    LIFECYCLE_STATE.FAILED_BEFORE_EFFECT,
    LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
    LIFECYCLE_STATE.CANCELLED,
  ],
  [LIFECYCLE_STATE.EXECUTED]: [
    LIFECYCLE_STATE.COMPLETED,
    LIFECYCLE_STATE.VERIFICATION_FAILED,
    LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
  ],
  [LIFECYCLE_STATE.FAILED_AFTER_EFFECT]: [LIFECYCLE_STATE.RECONCILIATION_REQUIRED, LIFECYCLE_STATE.RECONCILED],
  [LIFECYCLE_STATE.VERIFICATION_FAILED]: [LIFECYCLE_STATE.RECONCILIATION_REQUIRED, LIFECYCLE_STATE.RECONCILED],
  [LIFECYCLE_STATE.RECONCILIATION_REQUIRED]: [LIFECYCLE_STATE.RECONCILED],
  [LIFECYCLE_STATE.COMPLETED]: [],
  [LIFECYCLE_STATE.FAILED_BEFORE_EFFECT]: [],
  [LIFECYCLE_STATE.RECONCILED]: [],
  [LIFECYCLE_STATE.CANCELLED]: [],
});

export class RunStateError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = "RunStateError";
    this.code = code;
    this.status = 500;
    this.detail = detail;
  }
}

export function canTransition(from, to) {
  return (ALLOWED_TRANSITIONS[from] || []).includes(to);
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new RunStateError("run_transition_invalid", `Illegal run transition ${from} → ${to}`, { from, to });
  }
}

/**
 * THE PAIRING INVARIANTS.
 *
 * Enforced here in code AND, identically, by a CHECK constraint on
 * `privileged_ops_runs`. Two enforcements of one rule is deliberate: the code
 * catches it in a unit test with a clear message, and the constraint catches
 * the write that gets past the code — a direct SQL repair, a future service, a
 * partially-deployed build.
 */
export function assertConsistent(lifecycleState, effectState) {
  if (!Object.values(LIFECYCLE_STATE).includes(lifecycleState)) {
    throw new RunStateError("run_lifecycle_unknown", `Unknown lifecycle state: ${lifecycleState}`);
  }
  if (!Object.values(EFFECT_STATE).includes(effectState)) {
    throw new RunStateError("run_effect_unknown", `Unknown effect state: ${effectState}`);
  }

  // A completed run may not be uncertain about what it did.
  if (lifecycleState === LIFECYCLE_STATE.COMPLETED
    && ![EFFECT_STATE.NO_EFFECT, EFFECT_STATE.EFFECT_APPLIED].includes(effectState)) {
    throw new RunStateError("run_completed_with_uncertain_effect",
      "A completed run must know whether it changed anything.", { lifecycleState, effectState });
  }

  // "Nothing happened" is a claim, and only one lifecycle state may make it.
  if (lifecycleState === LIFECYCLE_STATE.FAILED_BEFORE_EFFECT && effectState !== EFFECT_STATE.NO_EFFECT) {
    throw new RunStateError("run_failed_before_effect_with_effect",
      "failed_before_effect asserts nothing happened; the effect state disagrees.", { lifecycleState, effectState });
  }

  // And its mirror: the after-effect states may not claim nothing happened.
  if ([LIFECYCLE_STATE.FAILED_AFTER_EFFECT, LIFECYCLE_STATE.VERIFICATION_FAILED, LIFECYCLE_STATE.RECONCILIATION_REQUIRED]
    .includes(lifecycleState) && effectState === EFFECT_STATE.NO_EFFECT) {
    throw new RunStateError("run_after_effect_claims_no_effect",
      `${lifecycleState} cannot be paired with no_effect.`, { lifecycleState, effectState });
  }

  if (lifecycleState === LIFECYCLE_STATE.CANCELLED && effectState !== EFFECT_STATE.NO_EFFECT) {
    throw new RunStateError("run_cancelled_with_effect",
      "A cancelled run must not have changed anything.", { lifecycleState, effectState });
  }

  return true;
}

/**
 * The coarse Phase 1 `status` this pair projects onto.
 *
 * `privileged_ops_runs.status` keeps its three values and keeps being written,
 * so every Phase 1 reader — the tests, the readiness snapshot, any operator
 * query — is unaffected. The projection is deliberately CONSERVATIVE: anything
 * open reads as `failed`, never as `success`, so a Phase 1-era reader is
 * pessimistic about an uncertain run rather than reassured by it.
 */
export function toLegacyStatus(lifecycleState) {
  switch (lifecycleState) {
    case LIFECYCLE_STATE.STARTED:
    case LIFECYCLE_STATE.EXECUTED:
      return "running";
    case LIFECYCLE_STATE.COMPLETED:
    case LIFECYCLE_STATE.RECONCILED:
      return "success";
    default:
      return "failed";
  }
}

/** Operator-facing text, chosen by token. Nothing assembled at runtime. */
export const LIFECYCLE_TEXT = Object.freeze({
  [LIFECYCLE_STATE.STARTED]: "Durable evidence was recorded. The effect had not been attempted.",
  [LIFECYCLE_STATE.EXECUTED]: "The effect was applied. Verification is pending.",
  [LIFECYCLE_STATE.COMPLETED]: "The operation completed and, where a check exists, was verified.",
  [LIFECYCLE_STATE.FAILED_BEFORE_EFFECT]: "The operation was refused before anything changed.",
  [LIFECYCLE_STATE.FAILED_AFTER_EFFECT]: "The operation failed after the effect had begun. Confirm the current state before retrying.",
  [LIFECYCLE_STATE.VERIFICATION_FAILED]: "The effect was applied but verification found the intended state does not hold.",
  [LIFECYCLE_STATE.RECONCILIATION_REQUIRED]: "The outcome is uncertain and needs an operator. This run is open.",
  [LIFECYCLE_STATE.RECONCILED]: "A later pass resolved the uncertainty. Its finding is recorded on the run.",
  [LIFECYCLE_STATE.CANCELLED]: "The operation was abandoned before any effect.",
});

export const EFFECT_TEXT = Object.freeze({
  [EFFECT_STATE.NO_EFFECT]: "Nothing was changed.",
  [EFFECT_STATE.EFFECT_POSSIBLE]: "A change may have occurred. This is not a claim that it did not.",
  [EFFECT_STATE.EFFECT_APPLIED]: "The change was applied.",
  [EFFECT_STATE.EFFECT_REVERTED]: "The change was applied and then reverted.",
});

/** The full operator-facing projection of a run's outcome. */
export function describeRunState(lifecycleState, effectState) {
  return {
    lifecycleState,
    effectState,
    lifecycleText: LIFECYCLE_TEXT[lifecycleState] || null,
    effectText: EFFECT_TEXT[effectState] || null,
    terminal: TERMINAL_STATES.has(lifecycleState),
    open: OPEN_STATES.has(lifecycleState),
    legacyStatus: toLegacyStatus(lifecycleState),
  };
}
