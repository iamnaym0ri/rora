// PROMPT SCREENING DISPATCH (media safety M06.1 API side, contract §4.4)
// ============================================================================
// After an admission (and its moderation job) commits, the API asks the media
// worker to drain now instead of waiting for its 60 s recovery tick:
//   POST {EMBED_WORKER_URL}/moderation/dispatch   Authorization: Bearer <token>
// Calls are debounced (one in flight, one trailing), bounded by a timeout, and
// never awaited by a send. A failure is logged and left to the recovery sweeper
// (moderationArch mediaReviewRecovery via the essential scheduler); it never
// blocks or fails the request that admitted the media.
import { logger } from "./logger.js";

const DEBOUNCE_MS = 150;
const TIMEOUT_MS = 5_000;

export function dispatchConfig(env = process.env) {
  const base = String(env.EMBED_WORKER_URL || env.RORA_EMBED_WORKER_URL || "").replace(/\/$/, "");
  const token = env.EMBED_WORKER_TOKEN || env.EMBED_TOKEN || env.AUTH_TOKEN || "";
  return base && token ? { url: `${base}/moderation/dispatch`, token } : null;
}

export function createMediaWorkerDispatcher({ env = process.env, fetchImpl = (...args) => fetch(...args), debounceMs = DEBOUNCE_MS, timeoutMs = TIMEOUT_MS, log = logger } = {}) {
  let timer = null;
  let inFlight = null;
  let pending = false;
  const stats = { requested: 0, sent: 0, failed: 0, skipped: 0 };

  async function send() {
    const config = dispatchConfig(env);
    if (!config) {
      stats.skipped += 1;
      log.debug?.({ context: "media.dispatch" }, "Media worker dispatch is not configured; the recovery sweep will pick up the job");
      return;
    }
    try {
      const response = await fetchImpl(config.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "admission" }),
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response?.ok) throw Object.assign(new Error("media_worker_dispatch_refused"), { status: response?.status });
      stats.sent += 1;
    } catch (error) {
      stats.failed += 1;
      log.warn({ context: "media.dispatch", status: Number(error?.status) || null, err: error },
        "Media worker dispatch failed; the recovery sweep will pick up the job");
    }
  }

  function run() {
    timer = null;
    if (inFlight) { pending = true; return; }
    inFlight = send().finally(() => {
      inFlight = null;
      if (pending) { pending = false; schedule(); }
    });
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(run, Math.max(0, debounceMs));
    timer.unref?.();
  }

  return {
    /** Fire-and-forget. Never throws. */
    request() {
      stats.requested += 1;
      try { schedule(); } catch { /* never affects the caller */ }
    },
    /** Test seam: wait for the current debounce window and request to settle. */
    async flush() {
      if (timer) { clearTimeout(timer); timer = null; run(); }
      while (inFlight) await inFlight;
    },
    stats,
  };
}

const shared = createMediaWorkerDispatcher();

/** Ask the media worker to drain now. Never throws, never awaited by a send. */
export function requestMediaWorkerDispatch() {
  shared.request();
}
