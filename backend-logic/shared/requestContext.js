/**
 * Facts about the HTTP request currently being served, for the database client.
 *
 * Today there is one: an opaque id the backend sends on every PostgREST call
 * it makes while serving that request (`x-rora-request-id`). The media
 * invalidation trigger records the generation a request's own transactions
 * produced against that id, so a delivery-progress receipt can name exactly
 * the media change the request caused instead of whatever else moved the
 * global generation at the same time (Phase 8B round 2,
 * TRACK_B_2026-10-03_media_invalidation_closure.sql).
 *
 * The id never leaves the backend: it is not a response header, not logged,
 * and carries nothing about the person or the content.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export const REQUEST_ID_HEADER = "x-rora-request-id";

const storage = new AsyncLocalStorage();

/** Run `fn` with `context` ({ requestId, wrote }) as the current request. */
export function runWithRequestContext(context, fn) {
  return storage.run(context, fn);
}

export function currentRequestContext() {
  return storage.getStore() || null;
}

/**
 * A fetch for the database client that tags calls made inside a request
 * context and notes whether the request wrote anything (any non-GET call:
 * table writes and RPCs alike, which is all `wrote` needs to decide whether a
 * receipt lookup is worth making). Outside a request it is the plain fetch.
 */
export function attributeDatabaseFetch(fetchImpl) {
  return function attributedFetch(input, init = {}) {
    const context = currentRequestContext();
    if (!context?.requestId) return fetchImpl(input, init);
    const method = String(init?.method || input?.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") context.wrote = true;
    const headers = new Headers(init?.headers || (typeof input === "object" && input?.headers) || undefined);
    headers.set(REQUEST_ID_HEADER, context.requestId);
    return fetchImpl(input, { ...init, headers });
  };
}
