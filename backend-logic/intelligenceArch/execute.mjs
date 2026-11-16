import { assertLegalInputBoundary, assertLegalProviderBoundary } from "./contract/legalInputBoundary.mjs";
// Intelligence Core — bounded execution of one logical invocation.
//
// A logical invocation is "the consumer asked once". A physical attempt is one
// HTTP request that may have cost money. Before Phase 3 those two were the same
// number in Rora's head and a different number in reality, because the SDK
// retried twice without telling anyone.
//
// This module makes the difference explicit and returns BOTH: the result, and
// the list of physical attempts that produced it. Phase 4's ledger writes one
// row per entry in that list — which is why the list, not the result, is the
// financial object.

import { createAttemptFetch, ATTEMPT_FAILURE } from "./policy/attemptFetch.mjs";
import { resolveDeadlineMs, shouldRetry, backoffMs } from "./policy/executionPolicy.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "./contract/errors.mjs";
import { BILLING_STATE, OUTCOME, FINISH } from "./contract/result.mjs";
import { emptyUsage } from "./contract/usage.mjs";
import { noteRetry } from "./contract/observer.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Refine a thrown adapter error using what the instrumented fetch observed.
 *
 * The adapter classifies from the SDK's error object. The fetch wrapper knows
 * something the SDK error cannot express: whether the connection was ever
 * established. A DNS failure and a read timeout are both "network errors" to an
 * SDK, and they are opposite billing facts.
 */
function refineBillingState(error, attempt) {
  if (!attempt?.failure) return error;
  if (attempt.failure === ATTEMPT_FAILURE.CONNECT) {
    error.billingState = BILLING_STATE.KNOWN_UNBILLED;
  } else if (attempt.failure === ATTEMPT_FAILURE.DEADLINE) {
    error.billingState = BILLING_STATE.POSSIBLY_PROCESSED;
    error.code = INTELLIGENCE_ERROR.TIMEOUT;
  } else if (error.billingState === undefined || error.billingState === null) {
    error.billingState = BILLING_STATE.INDETERMINATE;
  }
  return error;
}

function attemptRecord({ physical, adapterResult, error, provider, model, callRole, workload,
                         attemptIndex, logicalInvocationId, retryOfCallId }) {
  // `error.result.billingState` comes FIRST among the error sources.
  //
  // A refusal, a truncation and a malformed response all arrive as thrown
  // errors that carry a full `result` — the provider answered, usage is known,
  // and the call was billed. Only transport failures set `billingState` on the
  // error itself. Reading the error before its result recorded a real truncated
  // call — 6,497 in / 3,000 out, fully reported — as `indeterminate`, which
  // then valued it NULL and dropped genuine spend out of the totals.
  //
  // The usage chain below already preferred `error.result`; this one did not,
  // so the same row carried real tokens and an "we don't know" billing state.
  const billingState = adapterResult?.billingState
    ?? error?.result?.billingState
    ?? error?.billingState
    ?? BILLING_STATE.INDETERMINATE;
  return Object.freeze({
    logicalInvocationId,
    attemptIndex,
    retryOfCallId,
    workload,
    callRole,
    provider,
    model,
    startedAt: physical?.startedAt ?? null,
    endedAt: physical?.endedAt ?? null,
    wallMs: physical?.startedAt && physical?.endedAt ? physical.endedAt - physical.startedAt : null,
    httpStatus: physical?.status ?? null,
    outcome: adapterResult?.outcome ?? error?.result?.outcome ?? OUTCOME.FAILED,
    finish: adapterResult?.finish ?? error?.result?.finish ?? error?.finishReason ?? FINISH.NONE,
    errorCode: error?.code ?? null,
    retryable: error ? Boolean(error.retryable) : false,
    billingState,
    providerRequestId: adapterResult?.providerRequestId
      ?? error?.result?.providerRequestId ?? physical?.providerRequestId ?? null,
    usage: adapterResult?.usage ?? error?.result?.usage ?? emptyUsage(),
  });
}

/**
 * Execute one logical invocation, retrying only provably-unbilled failures.
 *
 * @returns {Promise<{ result: object, attempts: object[] }>}  on success
 * @throws  {IntelligenceError & { attempts: object[] }}       on final failure
 */
export async function executeInvocation({
  adapter, invocation, model, workload, callRole,
  logicalInvocationId = null, env = process.env, signal = null, deadlineMs = null,
}) {
  assertLegalInputBoundary({ ...invocation, workload });
  assertLegalProviderBoundary(workload, adapter?.id);
  const deadline = resolveDeadlineMs({ workload, callRole, requestedMs: deadlineMs });
  const attempts = [];
  let attemptIndex = 0;
  let lastError = null;

  while (attemptIndex < 1 + 2) {           // 1 initial + MAX_CORE_RETRIES
    attemptIndex += 1;
    const { fetchImpl, attempts: physicalAttempts } =
      createAttemptFetch({ deadlineMs: deadline, callerSignal: signal });

    try {
      const result = await adapter.invoke({ invocation, model, env, fetchImpl, signal });
      const physical = physicalAttempts.at(-1);
      // Release 2.2.19g: a refusal fallback served this response. Each model that declined first is its own
      // ledger row, priced at its own rates (or recorded unbilled where the provider bills nothing for it), and
      // the serving row names the model that actually answered.
      for (const declined of result.declined || []) {
        attempts.push(Object.freeze({
          ...attemptRecord({
            physical, adapterResult: null, error: null,
            provider: adapter.id, model: declined.model, callRole, workload, attemptIndex,
            logicalInvocationId, retryOfCallId: null,
          }),
          outcome: OUTCOME.REFUSED,
          finish: FINISH.REFUSAL,
          errorCode: INTELLIGENCE_ERROR.REFUSED,
          billingState: declined.billingState,
          usage: declined.usage,
        }));
      }
      attempts.push(attemptRecord({
        physical, adapterResult: result, error: null,
        provider: adapter.id, model: result.model || model, callRole, workload, attemptIndex,
        logicalInvocationId, retryOfCallId: null,
      }));
      return { result, attempts: Object.freeze(attempts) };
    } catch (rawError) {
      const physical = physicalAttempts.at(-1);
      const error = refineBillingState(
        rawError instanceof IntelligenceError ? rawError
          : new IntelligenceError(INTELLIGENCE_ERROR.UNAVAILABLE, "Intelligence call failed."),
        physical,
      );
      attempts.push(attemptRecord({
        physical, adapterResult: null, error,
        provider: adapter.id, model, callRole, workload, attemptIndex,
        logicalInvocationId, retryOfCallId: null,
      }));
      lastError = error;

      if (!shouldRetry({ error, attemptIndex })) break;
      // Release 2.2.19g: the caller may show that this step is being tried again.
      noteRetry({ workload, callRole, attemptIndex });
      await sleep(backoffMs({ attemptIndex, retryAfterMs: physical?.retryAfterMs ?? error.retryAfterMs }));
    }
  }

  // The attempts ride on the error. A failed logical invocation still produced
  // physical attempts, and some of them may have been billed — losing them here
  // is precisely the defect the ledger exists to end.
  lastError.attempts = Object.freeze(attempts);
  throw lastError;
}
