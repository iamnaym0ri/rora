// CS-1 chunk 2b (PS-SAFE-API-906, P0; pipeline L2 / D2-L1): store the part images pipeline L1 cleared
// (PDF pages and images, audio artwork, video covers) so the nudity check screens exactly those images.
//
// Each part becomes an ordinary upload stage of the uploader: authority `owned`, audience `owner`,
// intended_use `scan_part:<parent sha256>`, image/jpeg, in the parent's private bucket. Then the set is
// registered (register_media_scan_parts_v1, migration PLATFORM_SWEEP 15), which checks that the parent is
// this owner's upload of those bytes and that every part is such a stage. The database's admission
// builder (messages) and the slot path (mediaAdmission.expandScanParts) then name the parts by
// partBucket/partKey, never objectKey: they are never published, never referenced by content, and the
// normal stage cleaner removes them 24 hours after their reservation; the account purge removes them as
// owned objects.
//
// It never fails the upload. Any storage or registry failure leaves the parent without a registered set,
// which the builder treats exactly as before chunk 2: a PDF waits for a person. Retries are idempotent:
// the request key AND the object key are derived from the parent upload (owner, bucket, its object key and
// bytes) and the part's own digest, and registering again replaces the set. Release 2.1 F2: the object key
// once omitted the parent upload, so uploading the same bytes again within the stage lifetime asked for a
// second stage at the first upload's object key and the reservation failed (UNIQUE(bucket, object_key)).
// Each parent upload now has its own parts; nothing is shared between uploads, and never between owners.
import crypto from "node:crypto";
import { logger } from "../../../shared/logger.js";

export const SCAN_PART_SCANNER = "cs1-parts.v1";
export const SCAN_PART_CLASSES = Object.freeze(new Set(["pdf", "audio", "video"]));
const KINDS = new Set(["pdf_page", "pdf_image", "pdf_thumbnail", "pdf_stream", "audio_artwork", "video_cover"]);
const MAX_PARTS = 120;
const CONCURRENCY = 4;

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const settle = async (promise) => {
  try { return await promise; } catch (error) { return { data: null, error }; }
};

/** The stage request key of one part (64 hex): the same parent bytes and part give the same key. */
export function scanPartRequestKey({ ownerId, bucket, parentKey, parentSha256, index, digest }) {
  return sha256(`scan-part:v1:${Number(ownerId)}:${bucket}:${parentKey}:${parentSha256}:${Number(index)}:${digest}`);
}

/** The parent upload's tag in a part's object key: the owner, bucket and the parent's own object key. */
export function scanPartParentTag({ ownerId, bucket, parentKey }) {
  return sha256(`scan-part-parent:v1:${Number(ownerId)}:${bucket}:${parentKey}`).slice(0, 16);
}

/** The object key of one part (private bucket, under the owner, never shown to anyone), unique per parent upload. */
export function scanPartObjectKey({ ownerId, bucket, parentKey, parentSha256, index, digest }) {
  return `scan-parts/${Number(ownerId)}/${parentSha256.slice(0, 16)}/${scanPartParentTag({ ownerId, bucket, parentKey })}/${Number(index)}-${digest.slice(0, 16)}.jpg`;
}

async function storeOne(client, { ownerId, bucket, parentKey, parentSha256 }, part, position) {
  const bytes = Buffer.isBuffer(part?.bytes) ? part.bytes : null;
  if (!bytes || !bytes.length || part.mime !== "image/jpeg" || !KINDS.has(part.kind)) throw Object.assign(new Error("invalid scan part"), { code: "scan_part_invalid" });
  const digest = sha256(bytes);
  const { data, error } = await settle(client.rpc("reserve_media_upload_v1", {
    p_request_key: scanPartRequestKey({ ownerId, bucket, parentKey, parentSha256, index: position, digest }),
    p_owner: Number(ownerId), p_bucket: bucket, p_key: scanPartObjectKey({ ownerId, bucket, parentKey, parentSha256, index: position, digest }),
    p_authority: "owned", p_audience: "owner", p_sha256: digest, p_size: bytes.length, p_mime: "image/jpeg",
    p_intent: `scan_part:${parentSha256}`,
  }));
  if (error) throw Object.assign(new Error("scan part reservation failed"), { code: "scan_part_reserve_failed", cause: error });
  const stage = Array.isArray(data) ? data[0] : data;
  if (!stage?.id || !stage.object_key) throw Object.assign(new Error("scan part reservation empty"), { code: "scan_part_reserve_failed" });
  if (stage.status === "reserved") {
    const upload = await settle(client.storage.from(bucket).upload(stage.object_key, bytes, { contentType: "image/jpeg", upsert: false }));
    if (upload?.error) {
      // A lost response after a stored upload: accept the object only when it holds exactly these bytes.
      const existing = await settle(client.storage.from(bucket).download(stage.object_key));
      const prior = !existing?.error && existing?.data ? sha256(Buffer.from(await existing.data.arrayBuffer())) : null;
      if (prior !== digest) throw Object.assign(new Error("scan part upload failed"), { code: "scan_part_upload_failed" });
    }
  }
  if (stage.status === "reserved" || stage.status === "stored") {
    const finished = await settle(client.rpc("finish_media_upload_v1", { p_id: stage.id, p_sha256: digest }));
    if (finished?.error) throw Object.assign(new Error("scan part finish failed"), { code: "scan_part_finish_failed" });
  } else {
    throw Object.assign(new Error("scan part stage unavailable"), { code: "scan_part_stage_unavailable" });
  }
  return { stageId: stage.id, sha256: digest, kind: part.kind };
}

/**
 * Store and register the cleared part images of one uploaded file. Never throws.
 * Returns { registered: n } or { registered: 0, reason }.
 */
export async function storeScanParts({ client, ownerId, bucket, parentKey, parentSha256, parentClass, parts, log = logger }) {
  try {
    if (!SCAN_PART_CLASSES.has(String(parentClass)) || !Array.isArray(parts) || !parts.length) return { registered: 0, reason: "no_parts" };
    if (!client?.rpc || !client?.storage || !bucket || !parentKey || !/^[a-f0-9]{64}$/.test(String(parentSha256 || ""))
      || !Number.isSafeInteger(Number(ownerId)) || Number(ownerId) <= 0) return { registered: 0, reason: "invalid_parent" };
    if (parts.length > MAX_PARTS) return { registered: 0, reason: "too_many_parts" };
    const parent = { ownerId: Number(ownerId), bucket: String(bucket), parentKey: String(parentKey), parentSha256: String(parentSha256) };
    const stored = new Array(parts.length);
    for (let i = 0; i < parts.length; i += CONCURRENCY) {
      const batch = parts.slice(i, i + CONCURRENCY);
      const answers = await Promise.all(batch.map((part, k) => storeOne(client, parent, part, i + k)));
      answers.forEach((answer, k) => { stored[i + k] = answer; });
    }
    const { error } = await settle(client.rpc("register_media_scan_parts_v1", {
      p_owner: parent.ownerId, p_parent_bucket: parent.bucket, p_parent_key: parent.parentKey, p_parent_sha256: parent.parentSha256,
      p_parent_class: String(parentClass), p_scanner: SCAN_PART_SCANNER, p_parts: stored,
    }));
    if (error) throw Object.assign(new Error("scan part registration failed"), { code: "scan_part_register_failed" });
    return { registered: stored.length };
  } catch (error) {
    // No bucket, key, digest or byte value is logged: the class, the count and the step only.
    log.warn?.({ context: "knownContent.scanParts", parentClass: String(parentClass), parts: Array.isArray(parts) ? parts.length : 0,
      code: /^[a-z_]{1,60}$/.test(String(error?.code || "")) ? error.code : "scan_part_failed" },
    "Scan parts not stored; the upload waits for a person instead");
    return { registered: 0, reason: "store_failed" };
  }
}
