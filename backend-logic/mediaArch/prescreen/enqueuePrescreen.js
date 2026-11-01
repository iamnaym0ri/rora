// PLATFORM-SWEEP release 2.2, CS6-PRESEND-1 part B (contract cs6-presend; migration 23): queue the L2 prescreen of a
// stage that was just stored and cleared by L1, so the nudity screening runs while the user is still composing.
// The media worker stores only the provider's answer (media_screening_results, per owner by content); after Send,
// the subject's own screening reuses it. Nothing here decides anything, and nothing here can fail an upload: every
// error is logged by code only and swallowed (the subject's screening after Send runs exactly as today).
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { logger } from "../../shared/logger.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";

export const PRESCREEN_CLASSES = Object.freeze(new Set(["image", "animated_image", "video"]));
export const PRESCREEN_SURFACES = Object.freeze(new Set(["message_stage", "channel_hub"]));
const MISSING = new Set(["PGRST202", "42883"]);

/** 'queued' | 'duplicate' | 'skipped' | 'not_applicable' | 'unavailable' | 'error'. Never throws. */
export async function enqueueMediaPrescreen({ ownerId, sha256, bucket, objectKey, mime, mediaClass, surface, stageExpiresAt },
  { db = supabaseAdmin, wake = requestMediaWorkerDispatch } = {}) {
  try {
    if (!PRESCREEN_CLASSES.has(String(mediaClass)) || !PRESCREEN_SURFACES.has(String(surface))) return "not_applicable";
    const expires = stageExpiresAt ? new Date(stageExpiresAt) : null;
    if (!Number.isSafeInteger(Number(ownerId)) || Number(ownerId) <= 0 || !/^[a-f0-9]{64}$/.test(String(sha256 || ""))
      || !bucket || !objectKey || !mime || !expires || Number.isNaN(expires.getTime())) return "not_applicable";
    const { data, error } = await db.rpc("enqueue_media_prescreen_v1", {
      p_owner: Number(ownerId), p_sha256: String(sha256), p_bucket: String(bucket), p_object_key: String(objectKey),
      p_mime: String(mime), p_class: String(mediaClass), p_surface: String(surface), p_stage_expires_at: expires.toISOString(),
    });
    if (error) {
      if (MISSING.has(String(error.code || ""))) return "unavailable";
      logger.warn({ code: error.code, context: "mediaPrescreen.enqueue" }, "Prescreen not queued (the screening after Send is unchanged)");
      return "error";
    }
    const outcome = typeof data === "string" ? data : (Array.isArray(data) ? data[0] : null);
    if (outcome === "queued") { try { wake(); } catch { /* the next wake or the sweeper finds it */ } }
    return ["queued", "duplicate", "skipped"].includes(outcome) ? outcome : "error";
  } catch (err) {
    logger.warn({ code: err?.code, context: "mediaPrescreen.enqueue" }, "Prescreen not queued (the screening after Send is unchanged)");
    return "error";
  }
}
