// CS-6 item 4 (PS-SAFE-API-912; coordinator decision 31 Oct 2026, the server's recommendation in
// phase3-round3.md §8.4): a Main DM forward of a released source the forwarder can already see keeps its OWN
// object (media-safety design M04.6: ownership, deletion and takedown stay per user), but is not scanned again:
//
//   - the source's stored bytes are copied server-side, unchanged (no client upload, no second decode), once
//     verifiedForwardSource proves they are exactly a published object of the source sender (the stage record's
//     owner, digest and state);
//   - L1 (known content): the stage reuses the source owner's clearance for those bytes, recorded when the source
//     was uploaded and checked (admissionStage reuseFrom / recordDerivedClearance), inside the ordinary clearance
//     window and never past a prior match;
//   - L2 (nudity): copySourceScreening copies the source owner's completed screening answers for those bytes to the
//     forwarder before the forward is written, so the worker's ordinary same-owner reuse finds them (no provider
//     call). The copy keeps the source's completion time, so the 30-day reuse window is never extended.
//
// No oracle: the forwarder already sees the content, and nothing about anyone else's uploads is read for it.
// Images only (a PDF, audio or video forward needs its own registered part set, so it is checked as today).
// Every failure means "check as usual": reuse can only skip work, never a check that hasn't passed.
import crypto from "node:crypto";
import { supabaseAdmin } from "./supabaseAdmin.js";
import { logger } from "./logger.js";
import { admissionClassFor, MEDIA_CLASS, normalizeMime } from "./mediaClasses.js";

export const FORWARD_REUSE_CLASSES = Object.freeze(new Set([MEDIA_CLASS.IMAGE, MEDIA_CLASS.ANIMATED_IMAGE]));
/** The worker's reuse window (embed-worker/screening_store.py REUSE_TTL_SECONDS). */
export const SCREENING_REUSE_TTL_SECONDS = 30 * 24 * 3600;
const SCREENING_KEY = "sha256,capability,provider,model,rendition_version,owner_user_id";

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const validId = (id) => Number.isSafeInteger(Number(id)) && Number(id) > 0;

/**
 * The forward copy descriptor ({ sourceOwnerId, sha256 }) when `bytes` are exactly the published stored object
 * `bucket`/`objectKey` of `sourceUserId`, an image; otherwise null (the forward is checked as a new upload).
 */
export async function verifiedForwardSource({ bucket, objectKey, sourceUserId, bytes, mime }, { db = supabaseAdmin } = {}) {
  try {
    if (!Buffer.isBuffer(bytes) || !bytes.length || !bucket || !objectKey || !validId(sourceUserId)) return null;
    if (!FORWARD_REUSE_CLASSES.has(admissionClassFor({ mime: normalizeMime(mime), buffer: bytes }))) return null;
    const digest = sha256(bytes);
    const { data, error } = await db.from("media_upload_stages").select("owner_user_id,sha256,status")
      .eq("bucket", String(bucket)).eq("object_key", String(objectKey)).maybeSingle();
    if (error || !data) return null;
    if (Number(data.owner_user_id) !== Number(sourceUserId) || data.sha256 !== digest || data.status !== "published") return null;
    return Object.freeze({ sourceOwnerId: Number(sourceUserId), sha256: digest });
  } catch {
    return null;
  }
}

/**
 * Copy the source owner's completed L2 screening answers for `sha256s` to the forwarder (ON CONFLICT DO NOTHING).
 * Returns the number of rows offered; 0 on any failure (the worker then screens the forward as usual).
 */
export async function copySourceScreening({ sourceOwnerId, forwarderId, sha256s }, { db = supabaseAdmin, now = () => Date.now(), log = logger } = {}) {
  const digests = [...new Set((sha256s || []).map(String))].filter((d) => /^[a-f0-9]{64}$/.test(d));
  if (!validId(sourceOwnerId) || !validId(forwarderId) || Number(sourceOwnerId) === Number(forwarderId) || !digests.length) return 0;
  try {
    const since = new Date(now() - SCREENING_REUSE_TTL_SECONDS * 1000).toISOString();
    const { data, error } = await db.from("media_screening_results")
      .select("sha256,capability,provider,model,rendition_version,status,signals,coverage,submitted_at,completed_at")
      .eq("owner_user_id", Number(sourceOwnerId)).in("sha256", digests).eq("status", "completed").gte("completed_at", since);
    if (error || !Array.isArray(data)) throw error || new Error("screening rows unreadable");
    const rows = data.filter((row) => row.signals != null && row.completed_at).map((row) => ({
      sha256: row.sha256, capability: row.capability, provider: row.provider, model: row.model, rendition_version: row.rendition_version,
      owner_user_id: Number(forwarderId), status: "completed", signals: row.signals, coverage: row.coverage ?? null,
      submitted_at: row.submitted_at ?? null, completed_at: row.completed_at, error: null,
    }));
    if (!rows.length) return 0;
    const { error: writeError } = await db.from("media_screening_results").upsert(rows, { onConflict: SCREENING_KEY, ignoreDuplicates: true });
    if (writeError) throw writeError;
    return rows.length;
  } catch (err) {
    log.warn({ code: err?.code, context: "media.forwardReuse.screening" }, "Forward screening reuse unavailable; the forward is screened as usual");
    return 0;
  }
}
