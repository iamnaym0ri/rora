// CS-6 item 5 (migration PLATFORM_SWEEP 24, contract cs6-recheck-2026-11-01.1): re-check on view. The byte
// streamer calls noteMediaViewed in the background for every object it serves (never awaited, never delaying
// display, never changing the response). An object opened while its last check predates the current cycle moves to
// the front of the re-check (request_media_recheck_v1). It notes anything only while THIS process's scheduler tick
// saw the switch ON in the last few minutes (observeRecheckMode, from runMediaRecheck), so with the switch OFF it
// makes no call at all. Throttled per object; an 'off' answer silences it until a tick says ON again.
// No static imports: the database client is loaded on first use, so the streamer's import graph is unchanged.
export const EVIDENCE_BUCKET_NAME = "child-safety-evidence"; // = knownContent/matchHandling.js EVIDENCE_BUCKET (pinned by a test)
const MISSING = new Set(["PGRST202", "42883"]);
const NOTE_TTL_MS = 10 * 60_000;
const ON_FRESH_MS = 5 * 60_000;
const NOTE_LIMIT = 5_000;
const noted = new Map();
let activeUntil = 0;

/** The essential job reports each tick's mode here: 'on' keeps noting active for a few minutes; anything else stops it. */
export function observeRecheckMode(mode, now = Date.now()) {
  activeUntil = mode === "on" ? now + ON_FRESH_MS : 0;
}

async function defaultDb() {
  return (await import("../../shared/supabaseAdmin.js")).supabaseAdmin;
}

/** Never throws; returns nothing (a promise only for tests that inject `db`). */
export function noteMediaViewed({ bucket, objectKey } = {}, { db = null, now = Date.now } = {}) {
  try {
    const at = now();
    if (at >= activeUntil || !bucket || !objectKey || bucket === EVIDENCE_BUCKET_NAME) return undefined;
    const key = `${bucket}\u0000${objectKey}`;
    if ((noted.get(key) || 0) > at) return undefined;
    if (noted.size >= NOTE_LIMIT) noted.clear();
    noted.set(key, at + NOTE_TTL_MS);
    return (async () => {
      const client = db || (await defaultDb());
      const { data, error } = (await client.rpc("request_media_recheck_v1", { p_bucket: String(bucket), p_key: String(objectKey) })) || {};
      if (data === "off" || (error && MISSING.has(String(error.code || "")))) activeUntil = 0;
      return data ?? null;
    })().catch(() => null);
  } catch {
    return undefined;
  }
}

export function __resetMediaViewNotesForTests() {
  noted.clear();
  activeUntil = 0;
}
