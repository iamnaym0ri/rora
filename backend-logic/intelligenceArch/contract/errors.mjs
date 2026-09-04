// Intelligence Core — the Rora-owned error taxonomy.
//
// The old seam had six codes and one of them was a catch-all. A 400 for a bad
// schema, a 404 for a typo'd model, a 413 and a genuine 529 all became
// `model_provider_unavailable` with `retryable: true`, which the route turned
// into an HTTP 503. A permanently misconfigured model therefore presented to
// the user as "temporarily unavailable, try again" — forever. The seam's own
// comment records this happening: a Haiku model rejecting `effort` was
// diagnosed as an outage for a whole phase.
//
// Two codes below exist specifically so that class of fault is legible in
// seconds instead of a phase: `schema_unsupported` and `capability_unsupported`
// are NOT retryable, and saying so is the whole point.
//
// `retryable` is a fact about the error class. Whether Rora actually retries is
// a separate decision owned by `policy/executionPolicy.mjs` — because the one
// case you must never retry (a timeout after submission, which may already have
// been billed) is also, mechanically, a retryable-looking transport failure.

export const INTELLIGENCE_ERROR = Object.freeze({
  UNCONFIGURED: "unconfigured",
  AUTH: "auth",
  RATE_LIMITED: "rate_limited",
  UNAVAILABLE: "unavailable",
  TIMEOUT: "timeout",
  REFUSED: "refused",
  INCOMPLETE: "incomplete",
  MALFORMED: "malformed",
  SCHEMA_UNSUPPORTED: "schema_unsupported",
  CAPABILITY_UNSUPPORTED: "capability_unsupported",
});

// Whether the CLASS can succeed on a later identical attempt. Not permission.
const RETRYABLE = Object.freeze({
  [INTELLIGENCE_ERROR.UNCONFIGURED]: false,
  [INTELLIGENCE_ERROR.AUTH]: false,
  [INTELLIGENCE_ERROR.RATE_LIMITED]: true,
  [INTELLIGENCE_ERROR.UNAVAILABLE]: true,
  [INTELLIGENCE_ERROR.TIMEOUT]: true,
  [INTELLIGENCE_ERROR.REFUSED]: false,
  [INTELLIGENCE_ERROR.INCOMPLETE]: true,
  [INTELLIGENCE_ERROR.MALFORMED]: true,
  [INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED]: false,
  [INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED]: false,
});

export class IntelligenceError extends Error {
  constructor(code, message, { retryable = null, cause = null, providerStatus = null,
                               retryAfterMs = null, finishReason = null,
                               billingState = null } = {}) {
    super(message);
    this.name = "IntelligenceError";
    this.code = code;
    this.retryable = retryable === null ? (RETRYABLE[code] ?? false) : retryable;
    // Never the provider's raw error object. The old seam established this and
    // it is not a style choice: an SDK error can carry the request headers, and
    // the request headers carry the API key. Only a sanitized scalar crosses.
    this.cause = cause;
    this.providerStatus = providerStatus;
    this.retryAfterMs = retryAfterMs;
    this.finishReason = finishReason;
    // Whether this failure may have cost money. Carried on the ERROR because
    // the retry decision depends on it and the ledger row is written from it:
    // dropping it here is how a provably-unbilled 5xx stops being retried and a
    // possibly-billed timeout starts being retried. Both were live bugs.
    this.billingState = billingState;
  }
}

export function isRetryableClass(code) {
  return RETRYABLE[code] ?? false;
}

export function errorCodes() {
  return Object.values(INTELLIGENCE_ERROR);
}
