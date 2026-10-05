/**
 * THE MODERATOR-ENFORCED CLASSIFICATION — its one writer.
 *
 * `metadata.contentClassification` (general | mature | prohibited) is the
 * ACCESS decision every read path and the byte fence already honour
 * (roraArch/contracts/contentEligibility.js); "only moderation writes it". Until
 * this module nothing did. It is distinct from the author's own disclosure,
 * `metadata.contentWarning`, which this never reads as a decision and never
 * writes: the effective classification is the stronger of the two, so a
 * moderator can raise a post above its author's mark but never below it.
 *
 * The write itself is `decide_reviewed_post_v1`
 * (TRACK_B_2026-10-05_reviewed_post_decisions.sql): one transaction that
 * checks the privileged account and session, locks the post, refuses a lowering
 * by a `mod`, changes only that key, and appends the moderation event and the
 * privilege audit row. The database also stops every other writer (an author's
 * Verse edit included) from lowering or removing the value.
 *
 * Then the bytes. The fence rows are rewritten from the STORED classification
 * the function returns, through the same recorder the create and update paths
 * use, and the purge worker is woken. Both writes already enqueue the edge purge
 * through the media authority triggers; the wake only shortens the wait. A
 * restrictive classification whose fence could not be written answers 503: the
 * read paths already enforce it, the bytes do not yet, and a retry re-fences
 * (the function replays an identical reviewed request only while the stored
 * result is unchanged, without recording another decision).
 */

import { decideReviewedPost } from "./reviewedPostService.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  CONTENT_CLASSIFICATIONS,
  classifyContent,
  readEnforcedClassification,
} from "../../roraArch/contracts/contentEligibility.js";
import { recordPostMediaRestriction } from "../../mediaArch/mediaRestrictions.js";
import { dispatchMediaInvalidation } from "../../mediaArch/mediaInvalidation.js";

const RANK = Object.freeze({ general: 0, mature: 1, prohibited: 2 });
const RESTRICTIVE = new Set(["mature", "prohibited"]);

export function isClassification(value) {
  return typeof value === "string" && CONTENT_CLASSIFICATIONS.includes(value);
}

/** True when `next` moves below the enforced value already stored. */
export function isLowering(current, next) {
  if (!isClassification(current) || !isClassification(next)) return false;
  return RANK[next] < RANK[current];
}

/** A positive post id, or null. */
export function parsePostId(value) {
  const text = String(value ?? "").trim();
  if (!/^[1-9][0-9]{0,18}$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) ? id : null;
}

/** What a reviewer needs to see: the two concepts apart, and their effect. */
export function describeClassification(metadata) {
  const c = classifyContent(metadata);
  return { authorWarning: c.authorWarning, enforced: c.enforced, effective: c.effective, adultOnly: c.adultOnly };
}

/**
 * The post's stored classification, read fresh.
 * Returns null when the post does not exist.
 */
export async function readPostClassification(postId, { db = supabase } = {}) {
  const { data, error } = await db.from("rora_posts").select("id, metadata").eq("id", postId).maybeSingle();
  if (error) throw Object.assign(new Error("classification_unavailable"), { status: 503, code: "classification_unavailable" });
  if (!data) return null;
  return { id: data.id, enforced: readEnforcedClassification(data.metadata), ...describeClassification(data.metadata) };
}

/**
 * Set a post's enforced classification as a privileged actor.
 *
 * The caller has already applied the tier gate (`classify_content`, plus
 * `declassify_content` for a lowering). The database applies its own floor.
 */
export async function setPostClassification({
  actor, sessionId, ipAddress = null, postId, classification, reasonCodes = [], note = null, expectedReviewVersion,
}, { db = supabase, recordRestriction = recordPostMediaRestriction, dispatch = dispatchMediaInvalidation } = {}) {
  if (!isClassification(classification)) throw Object.assign(new Error("invalid_classification"), { status: 400, code: "invalid_classification" });
  const data = await decideReviewedPost({
    postId, action: "classify", expectedReviewVersion, actor, sessionId, ipAddress,
    classification, reasonCodes, note,
  }, { db });

  const post = data?.post || {};
  // The fence follows what is STORED, so the author's own mark still counts
  // when it is the stronger of the two.
  const stored = describeClassification(post.metadata);
  const fence = await recordRestriction(post.id ?? postId, stored.effective, { media: post.media, metadata: post.metadata });
  await dispatch();
  if (!fence?.ok && RESTRICTIVE.has(stored.effective)) {
    logger.error({ postId, context: "contentClassification" }, "Classification stored but its byte fence is incomplete; retry the action");
    throw Object.assign(new Error("fence_incomplete"), { status: 503, code: "fence_incomplete" });
  }
  return {
    changed: data?.changed === true,
    reviewVersion: data?.reviewVersion,
    replayed: data?.replayed === true,
    previous: data?.previous ?? null,
    classification: stored.enforced,
    lowered: data?.lowered === true,
    ...stored,
    fence: { ok: fence?.ok === true, restrictedObjects: fence?.restricted ?? 0 },
  };
}
