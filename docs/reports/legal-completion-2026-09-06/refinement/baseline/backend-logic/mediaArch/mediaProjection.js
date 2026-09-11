// RORA MEDIA GATEWAY — SHARED SERVER-SIDE PROJECTION SEAM
// ============================================================================
// The one place that decides what a browser is told about a piece of media.
//
// Projection is a PRESENTATION transform. It runs on the way out and it never
// changes what is stored: the database keeps its absolute Storage URLs as
// migration-state values, and the browser stops seeing them. That ordering is
// what makes this reversible — if the gateway were withdrawn tomorrow, no row
// would need repairing.
//
// Three categories exist and only the first is ever transformed:
//
//   RORA STORAGE       Rora's own bytes on a Rora-declared Storage origin.
//                      Becomes a Rora media URL.
//   EXTERNAL PROVIDER  Pexels, Giphy, Unsplash, a default avatar CDN. Left
//                      exactly as it is; hotlinking is the licence, and
//                      proxying it would be both a licence and a cost decision
//                      that nobody has made.
//   EXTERNAL LINK      A user's own link to anywhere else. Untouched.
//
// There is a fourth that matters and is easy to get wrong: media already served
// by the Rora backend's own /uploads static mount, the local-disk fallback used
// when Storage is unavailable during a chat upload. It is Rora-owned but it is
// not Storage, it already runs on a Rora origin, and it leaks nothing — so it
// is recognised, classified, and deliberately left alone.
//
// The inverse also lives here. Several product surfaces read media out of a
// response and post it back (a pin, a feature toggle, a visibility change), so
// a projected URL WILL come back through a write path. `canonicalizeMediaUrl`
// turns it back into the stored form before it can be persisted, which is what
// makes projecting those contracts safe at all.

import {
  KNOWN_PROVIDER_HOSTS,
  MEDIA_CLASS,
  bucketEntryForName,
} from "./mediaContract.js";
import {
  isMediaReferenceConfigured,
  mediaPublicOrigin,
  mediaUrlForObject,
  resolveOwnMediaUrl,
  resolveTrustedStorageUrl,
  storageOrigin,
} from "./mediaReference.js";

const MAX_DEPTH = 12;
const MAX_NODES = 20_000;

const PROVIDER_HOSTS = new Set(KNOWN_PROVIDER_HOSTS);

function backendOrigins() {
  const origins = new Set();
  for (const value of [process.env.RORA_PUBLIC_MEDIA_ORIGIN, process.env.PUBLIC_API_URL, process.env.BASE_URL]) {
    const raw = String(value || "").trim();
    if (!raw) continue;
    try { origins.add(new URL(raw).origin); } catch { /* not a URL — ignore */ }
  }
  return origins;
}

/**
 * Decide what a value is without changing it.
 *
 * Pure and side-effect free, so a census script can run it over the whole
 * database to count exactly how many values of each class exist — which is how
 * "legacy unresolved cases" becomes a measured number instead of a guess.
 */
export function classifyMediaValue(value) {
  if (typeof value !== "string") return { class: MEDIA_CLASS.NOT_A_URL };
  const raw = value.trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return { class: MEDIA_CLASS.NOT_A_URL };

  const own = resolveOwnMediaUrl(raw);
  if (own) {
    return { class: MEDIA_CLASS.RORA_MEDIA_REFERENCE, bucket: own.bucket, objectKey: own.objectKey };
  }

  const storage = resolveTrustedStorageUrl(raw);
  if (storage) {
    return { class: MEDIA_CLASS.RORA_STORAGE, bucket: storage.bucket, objectKey: storage.objectKey };
  }

  let url;
  try { url = new URL(raw); } catch { return { class: MEDIA_CLASS.NOT_A_URL }; }

  if (backendOrigins().has(url.origin) && url.pathname.startsWith("/uploads/")) {
    return { class: MEDIA_CLASS.RORA_BACKEND_LOCAL, host: url.host };
  }
  if (PROVIDER_HOSTS.has(url.host)) {
    return { class: MEDIA_CLASS.EXTERNAL_PROVIDER, host: url.host };
  }
  return { class: MEDIA_CLASS.EXTERNAL_LINK, host: url.host };
}

/**
 * Project one URL string.
 *
 * Returns the input unchanged for every value it cannot prove is Rora Storage,
 * including when the gateway is not configured at all. Media that renders today
 * must keep rendering — a missing environment variable is a reason to leak a
 * hostname, never a reason to blank the product.
 */
export function projectMediaUrl(value, { query = null } = {}) {
  if (typeof value !== "string" || !value) return value;
  if (!isMediaReferenceConfigured()) return value;

  const classified = classifyMediaValue(value);
  if (classified.class !== MEDIA_CLASS.RORA_STORAGE) return value;

  // A cache-buster already on the stored URL is carried across, because the
  // contracts that use one (verse visuals) rely on it to invalidate a stable
  // object key. Nothing else from the original query survives — a Storage query
  // parameter is upstream state, not browser contract.
  const carried = { ...(query || {}) };
  if (!carried.v) {
    try {
      const existing = new URL(value).searchParams.get("v");
      if (existing) carried.v = existing;
    } catch { /* already validated as parseable above */ }
  }

  return mediaUrlForObject({ bucket: classified.bucket, objectKey: classified.objectKey, query: carried })
    || value;
}

/**
 * Project from durable identity rather than from a URL.
 *
 * Always preferred where a bucket and key exist: it does not depend on the
 * stored URL naming an origin this deployment still trusts, so it keeps working
 * across a Storage move that has not been backfilled.
 */
export function projectStorageObject({ bucket, objectKey, query = null } = {}) {
  if (!bucket || !objectKey) return null;
  return mediaUrlForObject({ bucket, objectKey, query });
}

/**
 * Project a media item that may carry its own durable identity.
 *
 * Covers the four shapes Rora actually persists — `storagePath` on Verse post
 * media, `storageBucket`/`storageObjectKey` on message attachments, the
 * Resource Core storage block, and a bare URL — and prefers the key every time
 * one is present.
 */
export function projectMediaItem(item, { urlKey = "url", query = null } = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return item;
  if (!isMediaReferenceConfigured()) return item;

  const bucket = item.storageBucket || item.storage_bucket || defaultMediaBucket();
  const objectKey = item.storageObjectKey || item.storage_object_key || item.storagePath || item.objectKey;

  const projected = objectKey
    ? projectStorageObject({ bucket, objectKey, query })
    : null;

  const current = item[urlKey];
  const next = projected || projectMediaUrl(current, { query });
  if (next === current) return item;
  return { ...item, [urlKey]: next };
}

function defaultMediaBucket() {
  const entry = bucketEntryForName(String(process.env.SUPABASE_MEDIA_BUCKET || "rora-media"));
  return entry ? entry.bucket : null;
}

/**
 * Project every media URL inside an arbitrary JSON value.
 *
 * For the nested snapshot contracts — activity payloads, saved-content
 * snapshots, message meta — where media hides at a depth no field list can
 * enumerate. Returns a new value; the input is never mutated, because these
 * objects are frequently rows shared with other callers.
 *
 * Bounded on purpose: a cyclic or pathologically deep payload must cost a fixed
 * amount of work, not an unbounded one.
 */
export function projectMediaDeep(value, { query = null } = {}) {
  if (!isMediaReferenceConfigured()) return value;
  let budget = MAX_NODES;
  const seen = new WeakMap();

  const walk = (node, depth) => {
    if (budget-- <= 0 || depth > MAX_DEPTH) return node;
    if (typeof node === "string") return projectMediaUrl(node, { query });
    if (!node || typeof node !== "object") return node;
    if (node instanceof Date || Buffer.isBuffer(node)) return node;
    if (seen.has(node)) return seen.get(node);

    // Snapshot builders deliberately reuse profile/media objects across
    // shelves. Remember the projected value, not just that the input was seen:
    // returning the original object on a later appearance would put its raw
    // Storage URLs back into the serialized response.
    seen.set(node, node);

    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map((entry) => {
        const projected = walk(entry, depth + 1);
        if (projected !== entry) changed = true;
        return projected;
      });
      const result = changed ? next : node;
      seen.set(node, result);
      return result;
    }

    let changed = false;
    const next = {};
    for (const [key, entry] of Object.entries(node)) {
      const projected = walk(entry, depth + 1);
      if (projected !== entry) changed = true;
      next[key] = projected;
    }
    const result = changed ? next : node;
    seen.set(node, result);
    return result;
  };

  return walk(value, 0);
}

// ─── The inverse ─────────────────────────────────────────────────────────────

/**
 * Turn a Rora media URL back into the canonical stored Storage URL.
 *
 * Applied at write boundaries that accept client-supplied media. Several
 * surfaces re-post the media array they were rendered with when they change a
 * pin, a cover or a visibility, so without this the projection would slowly
 * rewrite the database into gateway URLs — and a later change to the reference
 * format would then strand every row it had touched.
 *
 * Anything that is not one of this backend's own media URLs is returned
 * untouched, so the function is safe to apply to an entire incoming payload.
 */
export function canonicalizeMediaUrl(value) {
  if (typeof value !== "string" || !value) return value;
  const own = resolveOwnMediaUrl(value);
  if (!own) return value;
  const origin = storageOrigin();
  if (!origin) return value;
  const encodedKey = String(own.objectKey).split("/").map(encodeURIComponent).join("/");
  const canonical = `${origin}/storage/v1/object/public/${encodeURIComponent(own.bucket)}/${encodedKey}`;
  // A cache-buster is product state, not gateway state, so it survives the
  // round trip exactly as it arrived.
  try {
    const version = new URLSearchParams(own.search || "").get("v");
    return version ? `${canonical}?v=${encodeURIComponent(version)}` : canonical;
  } catch {
    return canonical;
  }
}

/** The deep form of `canonicalizeMediaUrl`, for whole incoming payloads. */
export function canonicalizeMediaDeep(value) {
  if (!mediaPublicOrigin()) return value;
  let budget = MAX_NODES;
  const seen = new WeakMap();

  const walk = (node, depth) => {
    if (budget-- <= 0 || depth > MAX_DEPTH) return node;
    if (typeof node === "string") return canonicalizeMediaUrl(node);
    if (!node || typeof node !== "object") return node;
    if (node instanceof Date || Buffer.isBuffer(node)) return node;
    if (seen.has(node)) return seen.get(node);
    seen.set(node, node);

    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map((entry) => {
        const canonical = walk(entry, depth + 1);
        if (canonical !== entry) changed = true;
        return canonical;
      });
      const result = changed ? next : node;
      seen.set(node, result);
      return result;
    }

    let changed = false;
    const next = {};
    for (const [key, entry] of Object.entries(node)) {
      const canonical = walk(entry, depth + 1);
      if (canonical !== entry) changed = true;
      next[key] = canonical;
    }
    const result = changed ? next : node;
    seen.set(node, result);
    return result;
  };

  return walk(value, 0);
}
