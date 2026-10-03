/**
 * THE BYTE GATE'S VIEW OF A POST'S CLASSIFICATION.
 *
 * Filtering a marked post out of a feed does nothing to its bytes.
 * `resolveMediaDelivery` tests anonymous authority first — on purpose, so that
 * a session cannot personalise cached bytes — which means a public post's media
 * is served to anyone holding the URL, with no session at all. Age enforcement
 * that stops at the JSON is enforcement a link can walk around.
 *
 * This records which stored objects belong to a classified post, so the media
 * authority can take a restricted object off the anonymous, publicly cacheable
 * path and resolve every request for it against a session and a current age.
 *
 * WHAT IT HONESTLY CANNOT DO, stated here because the report says it too: it
 * cannot recall bytes already delivered, and it cannot reach a copy someone has
 * already saved. It closes the origin, which is the part Rora controls.
 */

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { resolveOwnMediaUrl, resolveTrustedStorageUrl } from "./mediaReference.js";

/** Only restrictive values are stored; `general` is the absence of a row. */
const RESTRICTIVE = new Set(["mature", "prohibited"]);

/**
 * Every stored object a post publishes, from whichever record the surface kept.
 *
 * Main records `metadata.storageObjects` at upload. Verse records only the
 * rendered URLs in `media`, so those are run back through the two inverse
 * resolvers the gateway already uses — the same functions that stop a client
 * persisting a gateway URL into the database.
 */
export function objectsForPost(post) {
  const found = new Map();
  const add = (bucket, objectKey) => {
    if (!bucket || !objectKey) return;
    found.set(`${bucket}\u0000${objectKey}`, { bucket, objectKey });
  };

  for (const entry of post?.metadata?.storageObjects || []) {
    add(entry?.bucket, entry?.objectKey || entry?.object_key);
  }

  const media = post?.media;
  const urls = Array.isArray(media) ? media : (media?.visualMedia || []);
  for (const value of urls) {
    const url = typeof value === "string" ? value : (value?.url || value?.src || null);
    if (!url) continue;
    const own = resolveOwnMediaUrl(url);
    if (own) { add(own.bucket, own.objectKey); continue; }
    const trusted = resolveTrustedStorageUrl(url);
    if (trusted) add(trusted.bucket, trusted.objectKey);
  }

  return [...found.values()];
}

/**
 * Bring the restriction rows for one post in line with its classification.
 *
 * Deliberately idempotent and whole-post: it deletes the post's existing rows
 * and rewrites them, so removing media from a post, or a moderator lowering a
 * classification on review, both take effect without a second code path.
 *
 * Never throws. A failure here must not fail the write that triggered it —
 * but it must not be silent either, because a missing row is a missing gate.
 * The reconcile script (`scripts/reconcileMediaRestrictions.mjs`) exists to
 * repair exactly this, and the log line is what tells an operator to run it.
 */
export async function recordPostMediaRestriction(postId, classification, post) {
  const id = Number(postId);
  if (!Number.isFinite(id) || id <= 0) return { ok: false, reason: "invalid_post" };
  try {
    const restrictive = RESTRICTIVE.has(classification);
    const objects = restrictive ? objectsForPost(post) : [];

    const { error: clearError } = await supabase.from("media_content_restrictions").delete().eq("post_id", id);
    if (clearError) throw clearError;
    if (!objects.length) return { ok: true, restricted: 0 };

    const rows = objects.map((object) => ({
      bucket: object.bucket, object_key: object.objectKey, classification, post_id: id,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("media_content_restrictions").upsert(rows, { onConflict: "bucket,object_key,post_id" });
    if (error) throw error;
    return { ok: true, restricted: rows.length };
  } catch (err) {
    logger.error({ err, postId: id, classification, context: "recordPostMediaRestriction" },
      "Media restriction rows could not be written; run scripts/reconcileMediaRestrictions.mjs");
    return { ok: false, reason: "write_failed" };
  }
}

/**
 * The classification fencing one object, or `null` when nothing does.
 *
 * FAIL CLOSED. This is asked on the byte path, where the wrong answer serves a
 * file. If the lookup errors we report the object as restricted rather than
 * unrestricted: a restricted object wrongly withheld is an image that does not
 * load, and an unrestricted object wrongly served is the thing this exists to
 * prevent. The two are not symmetric and the code should not pretend they are.
 *
 * An object can be published by more than one post, and the strongest
 * classification wins. "Any row" is not enough for that: with one mature and
 * one prohibited post sharing an object, an unordered `limit(1)` could return
 * the mature row and serve prohibited bytes to an adult. The table's CHECK
 * allows exactly `mature` and `prohibited`, and `prohibited` sorts last, so
 * descending order puts the strongest row first in a single read.
 */
export async function restrictionForObject({ bucket, objectKey }) {
  if (!bucket || !objectKey) return null;
  try {
    const { data, error } = await supabase
      .from("media_content_restrictions")
      .select("classification")
      .eq("bucket", bucket).eq("object_key", objectKey)
      .order("classification", { ascending: false })
      .limit(1);
    if (error) throw error;
    const row = data?.[0];
    if (!row) return null;
    return row.classification === "prohibited" ? "prohibited" : "mature";
  } catch (err) {
    logger.error({ err, bucket, context: "restrictionForObject" },
      "Media restriction lookup failed; treating the object as restricted");
    return "mature";
  }
}
