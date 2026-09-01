const DEFAULT_MIN_TIMEOUT_MS = 250;
const DEFAULT_MAX_TIMEOUT_MS = 120_000;

export function boundedTimeoutMs(
  value,
  fallbackMs,
  { minMs = DEFAULT_MIN_TIMEOUT_MS, maxMs = DEFAULT_MAX_TIMEOUT_MS } = {},
) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallbackMs;
  return Math.min(maxMs, Math.max(minMs, Math.round(parsed)));
}

/**
 * Wrap fetch with a real abort deadline while preserving any caller-provided
 * AbortSignal. This is used at the shared Supabase boundary so a stalled data
 * API cannot leave request handlers waiting indefinitely.
 */
export function createBoundedFetch({ fetchImpl = globalThis.fetch, timeoutMs }) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("createBoundedFetch requires a fetch implementation");
  }

  const deadlineMs = boundedTimeoutMs(timeoutMs, 10_000);

  return async function boundedFetch(input, init = {}) {
    const deadlineController = new AbortController();
    const callerSignal = init.signal;
    const combinedSignal = callerSignal
      ? AbortSignal.any([callerSignal, deadlineController.signal])
      : deadlineController.signal;
    const timer = setTimeout(() => {
      deadlineController.abort(
        new DOMException(`Supabase request timed out after ${deadlineMs}ms`, "TimeoutError"),
      );
    }, deadlineMs);

    try {
      return await fetchImpl(input, { ...init, signal: combinedSignal });
    } catch (error) {
      if (deadlineController.signal.aborted && !callerSignal?.aborted) {
        const timeoutError = new Error(`Supabase request timed out after ${deadlineMs}ms`, {
          cause: error,
        });
        timeoutError.name = "SupabaseRequestTimeoutError";
        timeoutError.code = "SUPABASE_REQUEST_TIMEOUT";
        timeoutError.timeoutMs = deadlineMs;
        timeoutError.roraDependency = "supabase_database";
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}
