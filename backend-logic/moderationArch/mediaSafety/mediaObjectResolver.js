/**
 * MEDIA REFERENCE → AUTHORITATIVE OBJECT.
 *
 * The publication gate used to classify media by URL extension, so an
 * extension-less `/media/owned/<uuid>` counted as "unknown" and a renamed file
 * counted as whatever its name said. The authoritative facts about a staged
 * object — its sha256 and the MIME `prepareUploadBytes` verified the bytes as —
 * live on `media_upload_stages`. This resolves each reference a submission
 * carries to that row, so the gate can classify by the verified MIME and bind
 * its verdict to the exact digests (contract §3).
 *
 * Every answer says how it was reached:
 *   { internal: true,  object: {...} }   a Rora object, resolved, owner-matched
 *   { internal: true,  object: null }    a Rora reference that did not resolve
 *                                        (legacy, someone else's, or deleted)
 *   { internal: false, object: null }    an external URL — unverified media
 *
 * A lookup FAILURE throws; the caller treats that as "unknown" and holds, it
 * never treats it as clean or as external.
 */

import { supabase } from "../../shared/db.js";
import { resolveOwnMediaUrl, resolveTrustedStorageUrl } from "../../mediaArch/mediaReference.js";
import { mediaClassForMime, normalizeMime } from "../../shared/mediaClasses.js";

const OWNED_PATH = /\/media\/owned\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=$|[/?#])/i;
const MEDIA_BUCKET = () => process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

function itemUrl(item) {
  return typeof item === "string" ? item : String(item?.url || item?.image || item?.src || "");
}

/** Parse one media item to an object reference, without touching the database. */
export function parseMediaReference(item) {
  const url = itemUrl(item).trim();
  const entry = item && typeof item === "object" ? item : {};
  const key = entry.storageObjectKey || entry.storage_object_key || entry.storagePath || entry.objectKey || null;
  if (key) {
    return { url, internal: true, ref: { bucket: entry.storageBucket || entry.storage_bucket || MEDIA_BUCKET(), objectKey: String(key) } };
  }
  if (!url) return { url, internal: false, ref: null };
  const owned = OWNED_PATH.exec(url);
  if (owned) return { url, internal: true, ref: { objectId: owned[1].toLowerCase() } };
  const own = resolveOwnMediaUrl(url);
  if (own) return { url, internal: true, ref: { bucket: own.bucket, objectKey: own.objectKey } };
  const stored = resolveTrustedStorageUrl(url);
  if (stored) return { url, internal: true, ref: { bucket: stored.bucket, objectKey: stored.objectKey } };
  // A relative path is served by Rora itself (a resource route, a gateway
  // path this process cannot decode). It is not external, but it is not a
  // resolvable object either.
  if (url.startsWith("/")) return { url, internal: true, ref: null };
  let parsed;
  try { parsed = new URL(url); } catch { return { url, internal: true, ref: null }; }
  if (!/^https?:$/.test(parsed.protocol)) return { url, internal: true, ref: null };
  return { url, internal: false, ref: null };
}

function toObject(stage) {
  const mime = normalizeMime(stage.mime_type);
  return {
    bucket: stage.bucket || null,
    objectKey: stage.object_key || null,
    objectId: stage.object_id || null,
    sha256: stage.sha256 || null,
    mime,
    // The shared class table (shared/mediaClasses.js); an unlisted MIME is
    // `unknown`, which the gate holds.
    class: mediaClassForMime(mime) || "unknown",
    bytes: stage.size_bytes != null ? Number(stage.size_bytes) : null,
  };
}

/**
 * Resolve every item. `ownerUserId` restricts matches to the submitter's own
 * objects: a reference to someone else's bytes is not this submission's media.
 */
export async function resolveMediaObjects(items, { ownerUserId = null, db = supabase } = {}) {
  const parsed = (Array.isArray(items) ? items : []).map(parseMediaReference);
  const byId = parsed.filter((p) => p.ref?.objectId).map((p) => p.ref.objectId);
  const byKey = parsed.filter((p) => p.ref?.objectKey).map((p) => p.ref.objectKey);
  const stages = [];
  const select = "object_id, bucket, object_key, owner_user_id, sha256, mime_type, size_bytes, status";
  if (byId.length) {
    let q = db.from("media_upload_stages").select(select).in("object_id", [...new Set(byId)]).in("status", ["stored", "published"]);
    if (ownerUserId != null) q = q.eq("owner_user_id", Number(ownerUserId));
    const { data, error } = await q;
    if (error) throw Object.assign(new Error("media_object_lookup_failed"), { code: "media_object_lookup_failed", cause: error });
    stages.push(...(data || []));
  }
  if (byKey.length) {
    let q = db.from("media_upload_stages").select(select).in("object_key", [...new Set(byKey)]).in("status", ["stored", "published"]);
    if (ownerUserId != null) q = q.eq("owner_user_id", Number(ownerUserId));
    const { data, error } = await q;
    if (error) throw Object.assign(new Error("media_object_lookup_failed"), { code: "media_object_lookup_failed", cause: error });
    stages.push(...(data || []));
  }
  return parsed.map((p) => {
    if (!p.ref) return { url: p.url, internal: p.internal, object: null };
    const stage = p.ref.objectId
      ? stages.find((s) => String(s.object_id || "").toLowerCase() === p.ref.objectId)
      : stages.find((s) => s.object_key === p.ref.objectKey && s.bucket === p.ref.bucket);
    return { url: p.url, internal: true, object: stage ? toObject(stage) : null };
  });
}
