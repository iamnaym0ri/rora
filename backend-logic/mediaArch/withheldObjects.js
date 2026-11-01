// THE L1 OBJECT FENCE (release 2.2; coordinator decision on #1630; migration PLATFORM_SWEEP 24, contract
// cs6-recheck-2026-11-01.2). A stored object that a known-content re-check matched is WITHHELD at once, on every
// byte path, whoever owns it (also with no single owner, where no suspension hides it):
//   - the byte streamer (storageObjectStream.js: public media, owned media, Verse resources, Showcase, Channel Hub,
//     content delivery and the operator review screens: nobody at Rora views the material),
//   - the two signed-URL minting points (shared/resourceStorage.js createResourceSignedUrl, Channel Hub access),
//   - the CDN: the withhold enqueues the existing durable media invalidation (enqueue_media_invalidation_v1).
// Withhold-only (no byte is deleted; the sealed evidence is the preserved copy), FAIL-CLOSED (a byte path that
// cannot tell answers 'unavailable', never the bytes) and reversible only by the operator after review
// (release_media_withhold_v1, which no API role can execute; every withhold and release is recorded in
// media_object_withholds).
//
// The active set is tiny (usually empty), so each API process keeps it in memory, refreshed at most every
// REFRESH_MS. Review R1 (PS-SAFE-API-723): the database answers ONE scalar envelope {contract, complete, count,
// items}; the set is trusted only when the contract matches, complete is true and items holds exactly count
// well-formed pairs. Anything else (an error, a missing function, a truncated, malformed or non-object answer) is
// UNKNOWN: the last good set is kept for at most STALE_LIMIT_MS, then every byte path refuses. There is no
// pre-migration compatibility path: migration 24 is applied before this API is deployed, and the API is rolled
// back before the migration. No static imports: the database client loads on first use.
export const REFRESH_MS = 15_000;
export const STALE_LIMIT_MS = 60_000;
export const WITHHOLDS_CONTRACT = "media-withholds-v1";

let withheld = new Set();
let lastOkAt = 0;
let inflight = null;
let pinned = null;

const keyOf = (bucket, objectKey) => `${String(bucket)}\u0000${String(objectKey)}`;

async function defaultDb() {
  return (await import("../shared/supabaseAdmin.js")).supabaseAdmin;
}

export class MediaWithholdUnknownError extends Error {
  constructor() {
    super("media_withhold_unknown");
    this.code = "media_withhold_unknown";
  }
}

/** The set from one envelope, or null when the envelope is not a complete, consistent answer. */
export function withholdSetFromEnvelope(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (data.contract !== WITHHOLDS_CONTRACT || data.complete !== true) return null;
  if (!Number.isSafeInteger(data.count) || data.count < 0 || !Array.isArray(data.items) || data.items.length !== data.count) return null;
  const set = new Set();
  for (const item of data.items) {
    if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string" || !item[0] || !item[1]) return null;
    set.add(keyOf(item[0], item[1]));
  }
  return set.size === data.count ? set : null;
}

async function refresh(db, now) {
  const client = db || (await defaultDb());
  const { data, error } = (await client.rpc("media_object_withholds_v1")) || {};
  const set = error ? null : withholdSetFromEnvelope(data);
  if (!set) throw new MediaWithholdUnknownError();
  // The database's list replaces the set: a withhold the runner recorded is in it (same transaction as its outcome).
  withheld = set;
  lastOkAt = now();
}

/**
 * true when the object is withheld; false when it is not. Throws MediaWithholdUnknownError when the answer is not
 * known (fail closed: the caller refuses the bytes).
 */
export async function isMediaObjectWithheld({ bucket, objectKey } = {}, { db = null, now = Date.now } = {}) {
  if (pinned) return pinned.has(keyOf(bucket, objectKey));
  const at = now();
  if (!lastOkAt || at - lastOkAt >= REFRESH_MS) {
    inflight ||= refresh(db, now).finally(() => { inflight = null; });
    try {
      await inflight;
    } catch {
      if (!lastOkAt || now() - lastOkAt >= STALE_LIMIT_MS) throw new MediaWithholdUnknownError();
    }
  }
  return withheld.has(keyOf(bucket, objectKey));
}

/** The process that recorded a withhold applies it at once, without waiting for its next refresh. */
export function noteMediaObjectWithheld({ bucket, objectKey } = {}) {
  if (bucket && objectKey) withheld.add(keyOf(bucket, objectKey));
}

export function __resetWithheldObjectsForTests() {
  withheld = new Set();
  lastOkAt = 0;
  inflight = null;
}

/**
 * TEST SEAM: answer from a fixed set (pass null to use the database again). The vitest setup pins an empty set so
 * suites that stream media keep their behaviour; the fence's own tests unpin it. No environment value, setting or
 * route reaches it, a source test proves no backend source outside tests/ calls it, and it refuses in production.
 */
export function __pinWithheldObjectsForTests(objects) {
  if (String(process.env.NODE_ENV || "").toLowerCase() === "production") throw new Error("withheld-objects test seam refused in production");
  pinned = objects ? new Set([...objects].map(({ bucket, objectKey }) => keyOf(bucket, objectKey))) : null;
}
