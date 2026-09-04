// Intelligence Core — normalized result, outcome and finish vocabulary.
//
// FINISH is exhaustive on purpose. The old seam handled two of Anthropic's
// seven stop reasons; `model_context_window_exceeded` and `pause_turn` fell
// through the success path and died at JSON.parse, surfacing as "unreadable
// result" — an error message describing the wrong failure. An adapter that
// meets an unmapped reason must say so, not guess.

export const OUTCOME = Object.freeze({
  OK: "ok",
  REFUSED: "refused",
  INCOMPLETE: "incomplete",
  MALFORMED: "malformed",
  FAILED: "failed",
});

export const FINISH = Object.freeze({
  COMPLETE: "complete",
  MAX_OUTPUT: "max_output",
  REFUSAL: "refusal",
  CONTEXT_EXCEEDED: "context_exceeded",
  PAUSED: "paused",
  STOP_SEQUENCE: "stop_sequence",
  TOOL_USE: "tool_use",
  UNKNOWN: "unknown",
  NONE: "none",           // no response was received at all
});

// BILLING STATE — the amendment's core idea: an HTTP attempt is not a billable
// attempt, and the difference is not guessable after the fact.
//
// The distinction that matters most is the last two. A connection REFUSED
// before the request was sent cost nothing. A read TIMEOUT after the request
// was accepted may have been fully generated and fully billed, and Rora simply
// cannot know. Collapsing those two into "error" is how a real charge becomes a
// zero in a spend report — which is why `possibly_processed` exists and why the
// Core never auto-retries it.
export const BILLING_STATE = Object.freeze({
  KNOWN_USAGE: "known_usage",             // provider reported usage; includes refusal + truncation
  KNOWN_UNBILLED: "known_unbilled",       // proven no inference: pre-inference 429/401, connect refused
  USAGE_UNAVAILABLE: "usage_unavailable", // response arrived, usage absent — inference happened
  POSSIBLY_PROCESSED: "possibly_processed", // submitted, no response — may have been billed
  INDETERMINATE: "indeterminate",
});

/** States that must never be valued at zero. */
export function mustNotValueAsZero(billingState) {
  return billingState === BILLING_STATE.USAGE_UNAVAILABLE
    || billingState === BILLING_STATE.POSSIBLY_PROCESSED
    || billingState === BILLING_STATE.INDETERMINATE;
}

export function billingStates() {
  return Object.values(BILLING_STATE);
}
