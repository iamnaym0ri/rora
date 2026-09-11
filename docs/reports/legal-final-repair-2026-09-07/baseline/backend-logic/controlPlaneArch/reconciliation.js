// RORA CONTROL PLANE — Phase 4. HUMAN RECONCILIATION.
//
// Phase 2 built a `reconciled` state and no writer for it. That was deliberate
// and it was also the largest hole in the run model: four production runs from
// April 2026 sit in `failed_after_effect` / `effect_possible` — "something may
// have happened and nobody ever found out" — and until now there was no way for
// a person who DID find out to say so.
//
// ─── THE RULE THAT SHAPES EVERYTHING BELOW ──────────────────────────────────
//
// §40: "Do not guess the outcome of the four historical effect_possible runs.
// Reconcile only when evidence establishes a truthful outcome. If outcome
// remains unknowable: keep them open. Uncertainty is legitimate data."
//
// So reconciliation is NOT a dismiss button. Every outcome below except one
// moves the run to a terminal state, and that one — `still_unknown` — is the
// default and leaves the run exactly where it was, recording only that a person
// looked and could not tell. A dashboard that can be cleared by clicking is a
// dashboard that will be cleared by clicking.
//
// ─── AND WHY A FINDING IS REQUIRED ──────────────────────────────────────────
//
// Each outcome demands the operator write down what they checked. Not as
// ceremony: the next person to read the run needs to know whether "effect
// confirmed applied" meant "I read the durable state back" or "it seemed
// likely". The finding is the difference between reconciliation and guessing,
// and `reason` being decorative is exactly what §62 forbids for its own case.

import { EFFECT_STATE, LIFECYCLE_STATE, assertConsistent } from "./runState.js";

/**
 * What a human can conclude about an open run.
 *
 * Six outcomes, taken from §39, each mapped to the (lifecycle, effect) pair it
 * truthfully implies. The mapping is the whole design: an operator picks what
 * they FOUND, and the run model — not the operator — decides what state that
 * makes the run.
 */
export const RECONCILIATION_OUTCOME = Object.freeze({
  /** Checked, and the intended effect is in place. */
  EFFECT_CONFIRMED_APPLIED: "effect_confirmed_applied",
  /** Checked, and the effect provably did not land. */
  EFFECT_CONFIRMED_ABSENT: "effect_confirmed_absent",
  /** The effect had landed and an operator has since undone it. */
  EFFECT_REVERTED: "effect_reverted",
  /** The effect did not land and the operation must be run again. Still open. */
  RERUN_REQUIRED: "rerun_required",
  /** Something is wrong that no operation fixes. Still open, and escalated. */
  MANUAL_REPAIR_REQUIRED: "manual_repair_required",
  /** A person looked and could not establish the truth. The honest default. */
  STILL_UNKNOWN: "still_unknown",
});

/**
 * The state each outcome produces.
 *
 * `terminal: false` means the run STAYS OPEN and keeps appearing in the
 * operator's queue. Three of the six are non-terminal, and that ratio is the
 * point: reconciliation is mostly about recording progress on an open problem,
 * not about closing it.
 */
export const RECONCILIATION_EFFECT = Object.freeze({
  [RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_APPLIED]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILED,
    effectState: EFFECT_STATE.EFFECT_APPLIED,
    terminal: true,
    text: "An operator established that the intended effect is in place. The run is closed.",
  },
  [RECONCILIATION_OUTCOME.EFFECT_CONFIRMED_ABSENT]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILED,
    // NOT `no_effect`. The run's own history says an effect may have begun, and
    // `assertConsistent` refuses `reconciled`+`no_effect` for a run that
    // arrived here from `failed_after_effect`. What was established is that the
    // INTENDED state does not hold — which the finding records — while the
    // durable trace of the attempt stays honest.
    effectState: EFFECT_STATE.EFFECT_REVERTED,
    terminal: true,
    text: "An operator established that the intended effect is not in place. The run is closed; rerun it if the effect is still wanted.",
  },
  [RECONCILIATION_OUTCOME.EFFECT_REVERTED]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILED,
    effectState: EFFECT_STATE.EFFECT_REVERTED,
    terminal: true,
    text: "The effect had landed and has been undone. The run is closed.",
  },
  [RECONCILIATION_OUTCOME.RERUN_REQUIRED]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    effectState: EFFECT_STATE.EFFECT_POSSIBLE,
    terminal: false,
    text: "The operation needs to be run again. This run stays open until it is.",
  },
  [RECONCILIATION_OUTCOME.MANUAL_REPAIR_REQUIRED]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    effectState: EFFECT_STATE.EFFECT_POSSIBLE,
    terminal: false,
    text: "This needs a repair no registered operation performs. The run stays open and is escalated.",
  },
  [RECONCILIATION_OUTCOME.STILL_UNKNOWN]: {
    lifecycleState: LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
    effectState: EFFECT_STATE.EFFECT_POSSIBLE,
    terminal: false,
    text: "A person looked and could not establish what happened. The run stays open, and that is the correct answer.",
  },
});

export const RECONCILIATION_OUTCOMES = Object.freeze(Object.keys(RECONCILIATION_EFFECT));

/** Only a run in one of these states can be reconciled at all. */
export const RECONCILABLE_STATES = Object.freeze(new Set([
  LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
  LIFECYCLE_STATE.VERIFICATION_FAILED,
  LIFECYCLE_STATE.RECONCILIATION_REQUIRED,
]));

export class ReconciliationError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "ReconciliationError";
    this.code = code;
    this.status = status;
    this.preEffect = true;
  }
}

/**
 * Decide the reconciliation, or refuse it. Pure — no database, no clock.
 *
 * The three refusals are §75's list, and each exists because the alternative is
 * a specific lie:
 *
 *   a COMPLETED run cannot be reconciled          — there is nothing uncertain
 *                                                   about it, and reopening it
 *                                                   would let anyone rewrite a
 *                                                   verified outcome
 *   a FAILED_BEFORE_EFFECT run cannot be          — the run already PROVES
 *   reconciled as "effect applied"                  nothing happened. A
 *                                                   reconciliation saying
 *                                                   otherwise contradicts
 *                                                   durable evidence
 *   an outcome that CLAIMS knowledge needs a       — otherwise "confirmed
 *   finding                                          applied" is a click
 */
export function decideReconciliation({ run, outcome, finding }) {
  if (!run) throw new ReconciliationError("run_not_found", "Operation run not found.", 404);

  const lifecycleState = run.lifecycle_state || run.lifecycleState;
  if (!RECONCILABLE_STATES.has(lifecycleState)) {
    throw new ReconciliationError(
      "run_not_reconcilable",
      lifecycleState === LIFECYCLE_STATE.COMPLETED
        ? "This run completed and was verified. There is nothing uncertain to reconcile."
        : `A run in state ${lifecycleState} has no open uncertainty to reconcile.`,
      409,
    );
  }

  const effect = RECONCILIATION_EFFECT[outcome];
  if (!effect) {
    throw new ReconciliationError("reconciliation_outcome_unknown", `Unknown reconciliation outcome: ${outcome}`);
  }

  const text = String(finding || "").trim();
  // `still_unknown` is the one outcome that may be recorded with a short note:
  // an operator saying "I could not tell" has, by definition, little to write.
  const minimum = outcome === RECONCILIATION_OUTCOME.STILL_UNKNOWN ? 4 : 20;
  if (text.length < minimum) {
    throw new ReconciliationError(
      "reconciliation_finding_required",
      outcome === RECONCILIATION_OUTCOME.STILL_UNKNOWN
        ? "Say briefly what you checked."
        : "Record what you checked and what it showed. A reconciliation without evidence is a guess.",
    );
  }

  // The pairing invariants are enforced here as well as in the ledger and the
  // database, so an impossible reconciliation fails in a unit test with a named
  // error rather than as a CHECK violation at 3am.
  assertConsistent(effect.lifecycleState, effect.effectState);

  return {
    outcome,
    lifecycleState: effect.lifecycleState,
    effectState: effect.effectState,
    terminal: effect.terminal,
    text: effect.text,
    finding: text.slice(0, 4000),
  };
}

/** The durable record written onto the run's `reconciliation` column. */
export function buildReconciliationRecord({ decision, actor, correlationId, at = new Date() }) {
  return {
    status: decision.terminal ? "resolved" : "open",
    outcome: decision.outcome,
    finding: decision.finding,
    // §66: the human who reconciled, never collapsed into "the system".
    reconciledBy: { accountId: actor?.id ?? null, tier: actor?.tier ?? null },
    reconciledAt: (at instanceof Date ? at : new Date(at)).toISOString(),
    correlationId: correlationId ?? null,
  };
}

/** Operator-facing projection of what an open run offers. Drives the Admin surface. */
export function reconciliationOptionsFor(run) {
  const lifecycleState = run?.lifecycle_state || run?.lifecycleState;
  if (!RECONCILABLE_STATES.has(lifecycleState)) {
    return { reconcilable: false, reason: "run_not_reconcilable", outcomes: [] };
  }
  return {
    reconcilable: true,
    reason: null,
    outcomes: RECONCILIATION_OUTCOMES.map((outcome) => ({
      outcome,
      ...RECONCILIATION_EFFECT[outcome],
      findingMinimumLength: outcome === RECONCILIATION_OUTCOME.STILL_UNKNOWN ? 4 : 20,
    })),
  };
}
