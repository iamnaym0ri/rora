// Intelligence Core — the instrumented, deadline-bounded fetch.
//
// This is the hook that makes physical provider attempts VISIBLE. Both SDKs
// accept a custom `fetch`, so wrapping it gives the Core three things no
// application-level code could otherwise obtain:
//
//   1. a real abort deadline, independent of whatever the SDK defaults to;
//   2. a count of the HTTP requests actually issued, which is how the hidden
//      SDK retries were found in the first place;
//   3. the distinction between a connection that was never established and a
//      response that was never read — which is exactly the line between
//      "provably unbilled" and "possibly billed", and is unrecoverable after
//      the fact.
//
// Built on shared/boundedFetch.js's AbortSignal.any pattern rather than a new
// one, because that module already solved the caller-signal-plus-deadline
// composition for the Supabase boundary.

import { boundedTimeoutMs } from "../../shared/boundedFetch.js";

export const ATTEMPT_FAILURE = Object.freeze({
  CONNECT: "connect",   // never reached the provider -> nothing generated
  DEADLINE: "deadline", // sent, never answered      -> may have been generated
  NETWORK: "network",   // ambiguous transport fault
});

// A connection that was refused, or a host that does not resolve, means the
// request was never delivered. That is a POSITIVE statement about billing, and
// it is the only reason these codes are enumerated rather than lumped in with
// every other transport error.
const CONNECT_ERROR_CODES = new Set([
  "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH",
]);

function causeCode(error) {
  let current = error;
  for (let i = 0; i < 5 && current; i += 1) {
    if (typeof current.code === "string") return current.code;
    current = current.cause;
  }
  return null;
}

/**
 * @returns {{ fetchImpl: Function, attempts: Array, deadlineMs: number }}
 */
export function createAttemptFetch({ deadlineMs, callerSignal = null, fetchImpl = globalThis.fetch }) {
  const deadline = boundedTimeoutMs(deadlineMs, 120_000, { minMs: 1_000, maxMs: 600_000 });
  const attempts = [];

  const instrumented = async (input, init = {}) => {
    const controller = new AbortController();
    const signals = [controller.signal];
    if (init.signal) signals.push(init.signal);
    if (callerSignal) signals.push(callerSignal);
    const signal = signals.length === 1 ? signals[0] : AbortSignal.any(signals);

    const attempt = { index: attempts.length + 1, startedAt: Date.now(), endedAt: null,
                      status: null, failure: null, providerRequestId: null };
    attempts.push(attempt);

    const timer = setTimeout(() => {
      controller.abort(new DOMException(`Intelligence request exceeded ${deadline}ms`, "TimeoutError"));
    }, deadline);

    try {
      const response = await fetchImpl(input, { ...init, signal });
      attempt.endedAt = Date.now();
      attempt.status = response.status;
      // Captured here because it is the only place the HTTP headers of a
      // retried attempt are visible at all.
      attempt.providerRequestId = response.headers?.get?.("request-id")
        ?? response.headers?.get?.("x-request-id") ?? null;
      const retryAfter = response.headers?.get?.("retry-after-ms")
        ?? response.headers?.get?.("retry-after") ?? null;
      if (retryAfter) {
        const parsed = Number(retryAfter);
        attempt.retryAfterMs = Number.isFinite(parsed)
          ? (response.headers.get("retry-after-ms") ? parsed : parsed * 1000) : null;
      }
      return response;
    } catch (error) {
      attempt.endedAt = Date.now();
      const code = causeCode(error);
      if (controller.signal.aborted) {
        // OUR deadline fired. The request was already on the wire.
        attempt.failure = ATTEMPT_FAILURE.DEADLINE;
      } else if (CONNECT_ERROR_CODES.has(code)) {
        attempt.failure = ATTEMPT_FAILURE.CONNECT;
      } else {
        attempt.failure = ATTEMPT_FAILURE.NETWORK;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  return { fetchImpl: instrumented, attempts, deadlineMs: deadline };
}
