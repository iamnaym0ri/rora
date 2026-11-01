// CS-6 item 5 (PS-SAFE-API-912; migration PLATFORM_SWEEP 24, contract cs6-recheck-2026-11-01.1): the rolling
// re-check of stored media against the known-content lists. A file cleared today can match a hash the providers add
// later, and the hosted APIs do not tell customers when their lists change, so stored media is re-checked
// continuously at a low rate.
//
//   runMediaRecheck   the essential scheduler's job (essential.media_recheck, once a minute under its lease): one
//                     media_recheck_tick_v1 call. While the switch is OFF (the default, until the owner's grant) it
//                     does nothing at all. ON: each claimed object's bytes are read from storage and re-checked by the
//                     L1 stage (recheckKnownContent: every matcher, no clearance reused, the normal match handling on
//                     a match). Then the outcome is recorded. A 'held' answer (provider or stage trouble) ends the
//                     batch, so a failing provider is not called again until the next tick.
//   noteMediaViewed   re-check on view (viewNote.js, kept free of the stage so the byte streamer stays light).
//
// Users see nothing: no response, label, notice or timing changes. Returns no counts, so the public worker summary
// never reveals match activity.
import crypto from "node:crypto";
import os from "node:os";
import { logger } from "../../shared/logger.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { extensionForMime, mediaClassForMime, normalizeMime } from "../../shared/mediaClasses.js";
import { bucketEntryForAlias, extensionHintForKey } from "../mediaContract.js";
import { EVIDENCE_BUCKET } from "../knownContent/matchHandling.js";
import { recheckKnownContent } from "../knownContent/admissionStage.js";
import { observeRecheckMode } from "./viewNote.js";
import { noteMediaObjectWithheld } from "../withheldObjects.js";

const MISSING = new Set(["PGRST202", "42883"]);
const OUTCOMES = new Set(["clear", "match", "refused", "held"]);
const GUESSABLE = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif", "image/avif",
  "video/mp4", "video/quicktime", "video/webm", "application/pdf", "audio/mpeg", "audio/mp4"];

/** The API's media buckets (mediaContract: the public bucket and both private ones), never the evidence bucket. */
export function recheckBuckets() {
  return [...new Set(["m", "r", "c"].map((alias) => bucketEntryForAlias(alias)?.bucket).filter(Boolean))]
    .filter((bucket) => bucket !== EVIDENCE_BUCKET);
}

export function workerId() {
  return `api:${String(os.hostname() || "host").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40) || "host"}:${process.pid}`;
}

/** The stored type, else the object key's extension when it names a scannable type; null when neither does. */
export function mimeForRecheck(item) {
  const stored = normalizeMime(item?.mime);
  if (stored && mediaClassForMime(stored)) return stored;
  const ext = extensionHintForKey(item?.objectKey);
  return (ext && GUESSABLE.find((mime) => extensionForMime(mime) === ext)) || stored || null;
}

async function bytesOf(data) {
  if (!data) return null;
  if (Buffer.isBuffer(data)) return data;
  if (typeof data.arrayBuffer === "function") return Buffer.from(await data.arrayBuffer());
  return null;
}

const dispatchInvalidation = async () => (await import("../mediaInvalidation.js")).dispatchMediaInvalidation();

export async function runMediaRecheck({ db = supabaseAdmin, recheck = recheckKnownContent, buckets = recheckBuckets(),
  worker = workerId(), log = logger, invalidate = dispatchInvalidation } = {}) {
  const { data, error } = await db.rpc("media_recheck_tick_v1", { p_buckets: buckets, p_worker: worker });
  observeRecheckMode(error ? "unknown" : data?.mode);
  if (error) {
    if (MISSING.has(String(error.code || ""))) return {};
    throw Object.assign(new Error("media re-check tick failed"), { code: "media_recheck_tick_failed" });
  }
  if (data?.mode !== "on") return {};
  const cycle = Number(data.cycle);
  for (const item of Array.isArray(data.items) ? data.items : []) {
    let outcome = "held";
    let digest = null;
    try {
      const { data: blob, error: readError } = await db.storage.from(item.bucket).download(item.objectKey);
      const bytes = readError ? null : await bytesOf(blob);
      const mime = mimeForRecheck(item);
      if (bytes?.length && mime) {
        digest = crypto.createHash("sha256").update(bytes).digest("hex");
        outcome = await recheck({ bytes, mime, mediaClass: null, ownerUserId: item.ownerUserId ?? null,
          context: { folder: String(item.objectKey).split("/").slice(0, -1).join("/"), surface: item.surface ?? null } });
      } else if (bytes?.length) {
        outcome = "refused";
      }
    } catch {
      outcome = "held";
    }
    if (!OUTCOMES.has(outcome)) outcome = "held";
    // The L1 object fence: a matched object is withheld in this process at once, and in the database (every process,
    // every byte path) by the same call that records the outcome; then the CDN copies are purged.
    if (outcome === "match") noteMediaObjectWithheld({ bucket: item.bucket, objectKey: item.objectKey });
    const { error: finishError } = await db.rpc("finish_media_recheck_v1", { p_bucket: item.bucket, p_key: item.objectKey,
      p_worker: worker, p_cycle: cycle, p_outcome: outcome, ...(outcome === "match" && digest ? { p_sha256: digest } : {}) });
    if (finishError) {
      log.warn({ context: "mediaRecheck.finish", code: finishError.code || null }, "Re-check outcome not recorded; it is claimed again later");
      if (outcome === "match") throw Object.assign(new Error("media re-check match not recorded"), { code: "media_recheck_withhold_unrecorded" });
    } else if (outcome === "match") {
      try { await invalidate(); } catch { log.warn({ context: "mediaRecheck.invalidate" }, "CDN purge after a withhold failed; the durable invalidation retries it"); }
    }
    if (outcome === "held") break;
  }
  return {};
}
