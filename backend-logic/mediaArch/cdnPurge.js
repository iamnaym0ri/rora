// RORA CDN INVALIDATION
// ============================================================================
// One job: when public bytes stop being public, tell the edge.
//
// Deletion removes the object at the origin, but `api.rorasocial.com` is a
// proxied hostname, so a cached copy keeps being served until its own TTL
// expires. This module is the missing call. It does NOT make deletion correct
// on its own — the cache headers in `mediaContract.js` do that, by bounding how
// long any copy can outlive the origin. This makes removal immediate instead of
// eventual, which matters most for moderation and for takedown requests.
//
// ─── Why PREFIX and never `files` ────────────────────────────────────────────
// Certified against the live zone on 1 September 2026, twice, on two objects:
//
//   {"prefixes": ["api.rorasocial.com/media/v1/o/<ref>.jpg"]}  -> evicted, 4/4 colos
//   {"files":    ["https://api.rorasocial.com/media/v1/o/..."]} -> success:true, evicted NOTHING
//
// `files` fails silently because public media emits `Vary: Origin, Range` and a
// single-file purge cannot resolve which variant to evict. A prefix is also
// strictly better than an exact URL would have been: the zone has
// `sort_query_string_for_cache` OFF, so `?v=` and `?dl=1` are separate cache
// keys, and one prefix call covers every variant of an object at once.
//
// ─── Why this never throws ───────────────────────────────────────────────────
// A purge runs at the end of a deletion that has already removed the bytes.
// Throwing here would fail a delete that actually succeeded. But a purge that
// fails silently is exactly the condition this module exists to prevent, so
// every outcome is returned to the caller AND logged at a level the caller
// cannot swallow by accident. Callers should record the result alongside their
// own deletion step rather than ignoring it.
//
// ─── What the API response is worth ──────────────────────────────────────────
// Very little. Cloudflare answers `success: true` to a purge it did not
// perform. The only real verification is to re-survey `Age` per colo about a
// minute later. Nothing here claims eviction — it reports what was requested
// and what Cloudflare answered, and keeps the two distinguishable.
import { logger } from "../shared/logger.js";
import { mediaUrlForReference } from "./mediaReference.js";

const PURGE_ENDPOINT = (zoneId) =>
  `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`;

// Cloudflare caps a single purge call at 30 prefixes.
const MAX_PREFIXES_PER_CALL = 30;

export const PURGE_OUTCOME = Object.freeze({
  PURGED: "purged",
  SKIPPED_UNCONFIGURED: "skipped_unconfigured",
  SKIPPED_EMPTY: "skipped_empty",
  FAILED: "failed",
});

/**
 * The prefix form Cloudflare expects: host and path, no scheme.
 *
 * Returns null when the gateway origin is not configured, which is a real
 * state — `mediaPublicOrigin()` resolves from RORA_PUBLIC_MEDIA_ORIGIN,
 * PUBLIC_API_URL or BASE_URL and can legitimately be unset in a local checkout.
 */
export function mediaPurgePrefix(reference) {
  const url = mediaUrlForReference(reference);
  if (!url) return null;
  return url.replace(/^https?:\/\//, "");
}

function purgeCredentials(env) {
  // Deliberately a DIFFERENT variable from CLOUDFLARE_TOKEN. That one is an
  // operator credential for reading and changing zone configuration; this one
  // runs in the application and should carry Cache Purge and nothing else.
  const token = String(env.CLOUDFLARE_PURGE_TOKEN || "").trim();
  const zoneId = String(env.CLOUDFLARE_ZONE_ID || "").trim();
  return token && zoneId ? { token, zoneId } : null;
}

/** Whether invalidation is wired up at all. Safe to log; reveals no secret. */
export function isCdnPurgeConfigured(env = process.env) {
  return purgeCredentials(env) !== null;
}

// "No purge token" is a standing condition, not an event. Warning on every
// removal would emit one line per moderated object forever and bury the thing
// it is trying to say, so it is announced once per process.
let announcedUnconfigured = false;
export function resetCdnPurgeWarnings() { announcedUnconfigured = false; }

/**
 * Purge every cached variant of the given media references.
 *
 * @param {string[]} references  media reference strings, as minted by mediaReference
 * @returns {Promise<{outcome: string, requested: string[], errors?: string[]}>}
 */
export async function purgeMediaReferences(references, {
  env = process.env,
  fetchImpl = globalThis.fetch,
  context = "cdnPurge",
} = {}) {
  const prefixes = (Array.isArray(references) ? references : [references])
    .map((reference) => mediaPurgePrefix(reference))
    .filter(Boolean);

  if (!prefixes.length) {
    return { outcome: PURGE_OUTCOME.SKIPPED_EMPTY, requested: [] };
  }

  const credentials = purgeCredentials(env);
  if (!credentials) {
    // Not an error: a checkout without a purge token is a normal state. It IS
    // reported, because in production it means removals are not reaching the
    // edge and the only bound left is the cache TTL.
    if (!announcedUnconfigured) {
      announcedUnconfigured = true;
      logger.warn(
        { context },
        "CDN purge is not configured (CLOUDFLARE_PURGE_TOKEN/CLOUDFLARE_ZONE_ID): removals will "
        + "not reach the edge, and the only bound on a cached copy is its cache TTL",
      );
    }
    return { outcome: PURGE_OUTCOME.SKIPPED_UNCONFIGURED, requested: prefixes };
  }

  const errors = [];
  for (let index = 0; index < prefixes.length; index += MAX_PREFIXES_PER_CALL) {
    const batch = prefixes.slice(index, index + MAX_PREFIXES_PER_CALL);
    try {
      const response = await fetchImpl(PURGE_ENDPOINT(credentials.zoneId), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: batch }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body?.success !== true) {
        // Surface Cloudflare's own error text only. A raw body is the most
        // likely place for a credential to be echoed back into a log.
        const detail = Array.isArray(body?.errors)
          ? body.errors.map((e) => `${e?.code}:${e?.message}`).join("; ")
          : `HTTP ${response.status}`;
        errors.push(detail);
      }
    } catch (error) {
      errors.push(error?.message || "purge request failed");
    }
  }

  if (errors.length) {
    logger.error(
      { context, prefixCount: prefixes.length, errors },
      "CDN purge failed — removed content may still be served from the edge until its TTL expires",
    );
    return { outcome: PURGE_OUTCOME.FAILED, requested: prefixes, errors };
  }

  // "Requested", not "evicted". See the header comment: the API response does
  // not establish that anything was actually removed.
  logger.info({ context, prefixCount: prefixes.length }, "CDN purge requested");
  return { outcome: PURGE_OUTCOME.PURGED, requested: prefixes };
}
