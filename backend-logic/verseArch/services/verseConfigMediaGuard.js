/**
 * VERSE CONFIGURATION IMAGES MAY ONLY NAME ADMITTED MEDIA (media safety M04.4).
 *
 * The byte authority grants any object a Verse's `builder_config` /
 * `compiled_payload` references to everyone who may see the Verse. The owner
 * config PATCH used to accept any string in an image field, so a URL could put
 * an unscreened upload (or someone else's object, or an outside image) behind
 * a public Verse without any check. This guard runs on the incoming patch:
 * a NEW value in an image-like field must be one of
 *
 *   - empty (clearing),
 *   - unchanged from the current configuration,
 *   - a bundled Rora asset (`/brand/…`),
 *   - a Resource of THIS Verse — its bytes are served only while the Resource
 *     is admitted (`moderation_status = 'clean'`), so referencing it cannot
 *     expose a pending upload,
 *   - a value a Verse-visual admission for this Verse already released.
 *
 * Anything else is refused (`external_media_unverified`). New design images
 * are uploaded through POST /verses/:id/design/visuals, which admits them into
 * a pending slot (verseSlotMediaAdmission.js).
 */

import { supabase } from "../../shared/db.js";
import { canonicalizeMediaUrl } from "../../mediaArch/mediaProjection.js";
import { resolveMediaObjects } from "../../moderationArch/mediaSafety/mediaObjectResolver.js";

const IMAGE_KEY = /(image|img|photo|picture|avatar|banner|cover|background|hero|thumbnail|thumb|icon|logo|animation|gif|poster)(url|uri|src|_url)?$/i;
const BUNDLED = /^\/brand\/[a-z0-9._-]{1,80}\.(?:png|jpe?g|webp|gif|svg)$/i;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

function looksLikeMediaReference(value) {
  if (typeof value !== "string") return false;
  const text = value.trim();
  return Boolean(text) && (/^https?:\/\//i.test(text) || text.startsWith("/"));
}

/** Every (path, value) pair under image-like keys, recursively. */
export function imageFieldEntries(value, path = [], out = []) {
  if (!value || typeof value !== "object") return out;
  for (const [key, child] of Object.entries(value)) {
    const nextPath = [...path, key];
    if (typeof child === "string") {
      if (IMAGE_KEY.test(key) && looksLikeMediaReference(child)) out.push({ path: nextPath, value: child.trim() });
    } else if (child && typeof child === "object") {
      imageFieldEntries(child, nextPath, out);
    }
  }
  return out;
}

function valueAt(source, path) {
  let cur = source;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[key];
  }
  return cur;
}

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  return a === b || (canonicalizeMediaUrl(a) || a) === (canonicalizeMediaUrl(b) || b);
}

function verseResourcePath(verseId) {
  return new RegExp(`(?:^|//[^/]+)/verses/${Number(verseId)}/resources/${UUID}/(?:content|renditions/[a-z0-9_-]{1,40})(?:[?#]|$)`, "i");
}

async function releasedVisualValues(verseId, db) {
  const { data, error } = await db.from("media_admissions").select("pending_target")
    .eq("subject_type", "verse_visual").like("subject_id", `${Number(verseId)}:%`).eq("state", "released")
    .order("released_at", { ascending: false }).limit(50);
  if (error) return [];
  return (data || []).map((row) => row?.pending_target?.value).filter((value) => typeof value === "string" && value);
}

/**
 * Check a builder_config patch. Returns `{ ok: true }` or
 * `{ ok: false, path }` naming the first refused field. Lookups that fail
 * refuse (fail closed).
 */
export async function checkVerseConfigImages({ verseId, incoming, current, db = supabase, resolve = resolveMediaObjects } = {}) {
  const entries = imageFieldEntries(incoming).filter(({ path, value }) => !same(value, valueAt(current, path)));
  if (!entries.length) return { ok: true };
  const resourcePath = verseResourcePath(verseId);
  const remaining = entries.filter(({ value }) => !BUNDLED.test(value) && !resourcePath.test(value));
  if (!remaining.length) return { ok: true };

  let resolved = [];
  try {
    resolved = await resolve(remaining.map(({ value }) => value), { db });
  } catch {
    return { ok: false, path: remaining[0].path.join("."), reason: "lookup_failed" };
  }
  const resourcePrefix = `verse/${Number(verseId)}/resources/`;
  const stillUnverified = remaining.filter((entry, index) => {
    const object = resolved[index]?.object;
    return !(object?.objectKey && String(object.objectKey).startsWith(resourcePrefix));
  });
  if (!stillUnverified.length) return { ok: true };

  const released = await releasedVisualValues(verseId, db);
  const refused = stillUnverified.find(({ value }) => !released.some((candidate) => same(value, candidate)));
  return refused ? { ok: false, path: refused.path.join(".") } : { ok: true };
}
