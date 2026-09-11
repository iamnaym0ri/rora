// Intelligence Core — bounded execution: deadline, retry and backoff.
//
// One subsystem, not three adapter knobs. They are inseparable in practice:
// the decision "may I retry this?" depends entirely on whether the deadline
// fired BEFORE or AFTER the request reached the provider, and only the thing
// that owns the deadline knows that.
//
// WHAT CHANGED IN PHASE 3, AND WHY IT IS A REAL BEHAVIOUR CHANGE
//
// Before: the SDK was constructed with only an apiKey, so it inherited
// `maxRetries: 2` and a 10-minute per-attempt timeout. It retried 408, 409,
// 429, every 5xx — and connection errors, including timeouts. So a request that
// reached Anthropic, was fully generated, and was billed, but whose response
// Rora never read, was RETRIED. Twice. Silently. The worst case for one
// planner call was ~30 minutes of wall clock and three billed generations,
// none of which appeared in any record.
//
// After: the SDK retries nothing. The Core retries only what it can PROVE was
// unbilled, and never retries a timeout. That is a deliberate reduction in
// retry coverage, and it is the correct trade: an unbilled 429 is cheap to
// retry, and a possibly-billed timeout is not Rora's to silently pay twice.

import { boundedTimeoutMs } from "../../shared/boundedFetch.js";
import { INTELLIGENCE_ERROR } from "../contract/errors.mjs";
import { BILLING_STATE } from "../contract/result.mjs";
import { WORKLOAD, CALL_ROLE, routeKey } from "../contract/workloads.mjs";

export const MAX_CORE_RETRIES = 2;

// Per-route deadlines. Every one is far tighter than the SDK's inherited 10
// minutes; the framing call keeps the most room because it is the only call
// that writes prose and the only one with a 16k output budget.
//
// aesthetic_naming is the load-bearing number: its caller
// (aestheticBuilder/discoverEmergentSeeds.js) aborts at 12s. A Core deadline
// INSIDE that window means Rora fails first, with a typed timeout it can
// account for, instead of the caller severing the connection and leaving a
// possibly-billed call with no record at all.
const DEADLINE_MS = Object.freeze({
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.RECIPE)]: 90_000,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.STRUCTURE)]: 90_000,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.OVERRIDES)]: 90_000,
  [routeKey(WORKLOAD.TRANSLATION, CALL_ROLE.FRAMING)]: 180_000,
  [routeKey(WORKLOAD.AESTHETIC_NAMING, CALL_ROLE.NAME)]: 10_000,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.FAST)]: 60_000,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.REASONING)]: 120_000,
  [routeKey(WORKLOAD.OBSERVABILITY, CALL_ROLE.CRITICAL)]: 180_000,
});

const DEFAULT_DEADLINE_MS = 120_000;

export function resolveDeadlineMs({ workload, callRole, requestedMs = null }) {
  const routeDefault = DEADLINE_MS[routeKey(workload, callRole)] ?? DEFAULT_DEADLINE_MS;
  // A caller may ask for LESS than the route allows (the naming builder does,
  // in effect) but never more — a per-request override that could exceed the
  // route budget is a per-request way to reintroduce the 10-minute call.
  if (!Number.isFinite(requestedMs) || requestedMs === null) return routeDefault;
  return boundedTimeoutMs(Math.min(requestedMs, routeDefault), routeDefault,
    { minMs: 1_000, maxMs: routeDefault });
}

// Retry is permitted ONLY where the attempt is provably unbilled. This is the
// amendment's rule expressed as code: an HTTP attempt is not a billable
// attempt, and the ones we cannot classify are the ones we must not repeat.
const RETRYABLE_ERROR_CODES = Object.freeze(new Set([
  INTELLIGENCE_ERROR.RATE_LIMITED,
  INTELLIGENCE_ERROR.UNAVAILABLE,
]));

export function shouldRetry({ error, attemptIndex }) {
  if (attemptIndex > MAX_CORE_RETRIES) return false;
  if (!RETRYABLE_ERROR_CODES.has(error?.code)) return false;
  // The rule that matters. A timeout after submission classifies as
  // POSSIBLY_PROCESSED, and retrying it is how one charge becomes two.
  if (error?.billingState === BILLING_STATE.POSSIBLY_PROCESSED) return false;
  return error?.billingState === BILLING_STATE.KNOWN_UNBILLED;
}

export function backoffMs({ attemptIndex, retryAfterMs = null }) {
  // A provider that says when to come back is obeyed; guessing shorter is how
  // a rate limit becomes a rate-limit storm.
  if (Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.min(30_000, retryAfterMs);
  }
  return Math.min(8_000, 250 * 2 ** (attemptIndex - 1));
}

export function describeExecutionPolicy() {
  return Object.freeze({
    maxCoreRetries: MAX_CORE_RETRIES,
    sdkManagedRetries: 0,
    deadlinesMs: DEADLINE_MS,
    defaultDeadlineMs: DEFAULT_DEADLINE_MS,
    neverRetried: Object.freeze([INTELLIGENCE_ERROR.TIMEOUT]),
    rule: "retry only what is provably unbilled; never repeat a possibly-billed attempt",
  });
}
