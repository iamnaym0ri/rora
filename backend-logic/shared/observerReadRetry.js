/**
 * REFINEMENT #2998: the observer's collector reads retry ONCE on Envoy's keep-alive reset.
 *
 * Since the data-host move (6 Dec) some observer sweeps came back partial (34/41, 39/41, 40/41): one collector read
 * got Envoy's local 503 "upstream connect error or disconnect/reset before headers. reset reason: connection
 * termination". Envoy's own counters on the data host show the cause: PostgREST closes every idle upstream connection
 * (destroy_remote; Envoy's upstream idle timeout never fires), and a request Envoy dispatched onto a connection at the
 * moment PostgREST closed it comes back as that 503 (upstream_rq_503 == upstream_cx_destroy_remote_with_active_rq).
 * The sweep's burst of parallel reads is where it lands.
 *
 * The retry is deliberately narrow:
 *   - only while an observer collector runs (`runObserverRead`, called by observerArch/collectors/index.js); every
 *     other caller of the shared database client gets the plain fetch;
 *   - only for idempotent reads: GET and HEAD, and POST to a read-only (STABLE) RPC named in READ_ONLY_RPCS;
 *   - only for that exact Envoy reply (status 503 with the connection-termination text; a HEAD reply has no body,
 *     so its Content-Length and Content-Type stand in for it);
 *   - once, after a small jitter (50–250 ms), so the second try does not land on the same instant. Whatever the
 *     second try returns goes to the caller unchanged.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { logger as defaultLogger } from "./logger.js";

export const ENVOY_CONNECTION_TERMINATION =
  "upstream connect error or disconnect/reset before headers. reset reason: connection termination";

// Read-only RPCs a collector calls with POST (supabase-js's default for rpc). Each is STABLE in pg_proc.
export const READ_ONLY_RPCS = Object.freeze(new Set(["control_plane_postgres_stats"]));

export const RETRY_JITTER_MS = Object.freeze({ min: 50, max: 250 });

const storage = new AsyncLocalStorage();

/** Run `fn` as an observer collector read: database reads inside it may retry once on the Envoy reset. */
export function runObserverRead(fn) {
  return storage.run({ observerRead: true }, fn);
}

export function inObserverRead() {
  return storage.getStore()?.observerRead === true;
}

function methodOf(input, init) {
  return String(init?.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
}

function pathOf(input) {
  try {
    return new URL(typeof input === "string" || input instanceof URL ? String(input) : input?.url).pathname;
  } catch {
    return null;
  }
}

export function isIdempotentRead(input, init = {}) {
  const method = methodOf(input, init);
  if (method === "GET" || method === "HEAD") return true;
  if (method !== "POST") return false;
  const rpc = /\/rest\/v1\/rpc\/([A-Za-z0-9_]+)$/.exec(pathOf(input) || "");
  return Boolean(rpc && READ_ONLY_RPCS.has(rpc[1]));
}

/** True only for Envoy's local 503 for a connection the upstream terminated before sending headers. */
export async function isEnvoyConnectionTermination(response, method = "GET") {
  if (!response || response.status !== 503) return false;
  if (method === "HEAD") {
    const type = String(response.headers?.get("content-type") || "").toLowerCase();
    return type.startsWith("text/plain")
      && Number(response.headers?.get("content-length")) === Buffer.byteLength(ENVOY_CONNECTION_TERMINATION);
  }
  try {
    return (await response.clone().text()).trim() === ENVOY_CONNECTION_TERMINATION;
  } catch {
    return false;
  }
}

function jitterMs(random) {
  const span = RETRY_JITTER_MS.max - RETRY_JITTER_MS.min;
  return RETRY_JITTER_MS.min + Math.min(span, Math.max(0, Math.floor(Number(random()) * (span + 1))));
}

/** Wrap the database client's fetch. Outside `runObserverRead`, and for anything but an idempotent read, it is the plain fetch. */
export function retryObserverReads(fetchImpl, {
  random = Math.random,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  logger = defaultLogger,
} = {}) {
  return async function observerReadRetryFetch(input, init = {}) {
    if (!inObserverRead() || !isIdempotentRead(input, init)) return fetchImpl(input, init);
    const method = methodOf(input, init);
    const first = await fetchImpl(input, init);
    if (!(await isEnvoyConnectionTermination(first, method))) return first;
    try { await first.body?.cancel(); } catch { /* the reply is discarded either way */ }
    const delayMs = jitterMs(random);
    logger.warn({ context: "observerReadRetry", method, path: pathOf(input), delayMs },
      "observer read got an Envoy connection-termination reset; retrying once");
    await sleep(delayMs);
    return fetchImpl(input, init);
  };
}
