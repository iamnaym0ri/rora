// CLOUDFLARE CSAM SCANNING TOOL NOTICE (round 2.2.6 S-04)
// ============================================================================
// Cloudflare exposes no detection API or webhook for its CSAM Scanning Tool: it emails the file paths it matched,
// once a day, and blocks the content at its edge where it can (developers.cloudflare.com/cache/reference/
// csam-scanning, 1 May 2026; the zone API has settings only). So the owner pastes a path or URL from that email into
// the portal action "Cloudflare CSAM notice" (root, step-up, audited) and this runs the same flow as any known match:
//
//   1. resolve   the gateway URL (/media/v1/o/<reference>, a bare path gets the public media origin) or a trusted
//                storage URL → { bucket, objectKey }; media buckets only, never the evidence bucket
//   2. withhold  AT ONCE on every byte path (migration 45 withhold_media_object_v1: the object fence, its append-only
//                event and the durable CDN invalidation; this process too). A re-paste answers already_withheld
//                and runs nothing again, so one notice never opens two cases or two reports.
//   3. read      the bytes from storage with service authority, never through the public edge
//   4. handle    the NORMAL known-content match handling (matchHandling.js): seal to the owner's key, case and 1-year
//                hold, suspend the owner account, revoke its sessions, the reporter (S-03 automated with
//                publiclyAvailable=true, or manual), the owner alert. Provider cloudflare_csam_scanning.
//   5. purge     dispatch the CDN invalidation now (the durable one retries it).
// Answers ids and states only. Nobody at Rora views the material: the bytes go straight to the seal and the report.
import { logger as defaultLogger } from "../../shared/logger.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { mediaPublicOrigin, resolveOwnMediaUrl, resolveTrustedStorageUrl } from "../mediaReference.js";
import { mediaClassForMime } from "../../shared/mediaClasses.js";
import { noteMediaObjectWithheld } from "../withheldObjects.js";
import { EVIDENCE_BUCKET, createMatchHandler } from "./matchHandling.js";
import { activeReporter } from "./reporters/index.js";

export const CLOUDFLARE_PROVIDER = "cloudflare_csam_scanning";
const MAX_LOCATION = 2048;

export class CloudflareNoticeError extends Error {
  constructor(code, status = 400) { super(code); this.name = "CloudflareNoticeError"; this.code = code; this.status = status; }
}

/** A gateway URL, a bare gateway path, or a trusted storage URL → { bucket, objectKey }; null otherwise. */
export function resolveNoticeLocation(input, { origin = mediaPublicOrigin() } = {}) {
  const raw = String(input ?? "").trim();
  if (!raw || raw.length > MAX_LOCATION || /\s/.test(raw)) return null;
  const candidates = raw.startsWith("/") ? (origin ? [`${origin}${raw}`] : []) : [raw];
  for (const value of candidates) {
    const own = resolveOwnMediaUrl(value);
    if (own?.bucket && own?.objectKey) return { bucket: own.bucket, objectKey: own.objectKey };
    const stored = resolveTrustedStorageUrl(value);
    if (stored?.bucket && stored?.objectKey) return { bucket: stored.bucket, objectKey: stored.objectKey };
  }
  return null;
}

async function bytesOf(data) {
  if (!data) return null;
  if (Buffer.isBuffer(data)) return data;
  if (typeof data.arrayBuffer === "function") return Buffer.from(await data.arrayBuffer());
  return null;
}

/**
 * Process one notice. `actorId` is the root account (for the withhold event). Injected by tests: db, handleMatch,
 * dispatchInvalidation, resolve. Throws CloudflareNoticeError for a refusal before anything is written.
 */
export async function processCloudflareCsamNotice({
  location, actorId, db = supabaseAdmin, handleMatch = null, log = defaultLogger,
  dispatchInvalidation = async () => (await import("../mediaInvalidation.js")).dispatchMediaInvalidation(),
  resolve = resolveNoticeLocation,
} = {}) {
  const target = resolve(location);
  if (!target) throw new CloudflareNoticeError("notice_location_unknown", 400);
  if (target.bucket === EVIDENCE_BUCKET) throw new CloudflareNoticeError("notice_location_unknown", 400);
  if (!/^[0-9a-f-]{36}$/i.test(String(actorId || ""))) throw new CloudflareNoticeError("notice_actor_required", 403);

  // 2. Withhold first: the object stops being served before anything else can fail.
  const { data: withheld, error: withholdError } = await db.rpc("withhold_media_object_v1", {
    p_bucket: target.bucket, p_key: target.objectKey, p_sha256: null, p_actor: `cloudflare_notice:${String(actorId).toLowerCase()}`,
  });
  if (withholdError || !["withheld", "already_withheld"].includes(withheld)) throw new CloudflareNoticeError("notice_withhold_unavailable", 503);
  noteMediaObjectWithheld({ bucket: target.bucket, objectKey: target.objectKey });
  try { await dispatchInvalidation(); } catch { log.warn({ context: "knownContent.cloudflareNotice" }, "CDN purge after a notice withhold failed; the durable invalidation retries it"); }
  if (withheld === "already_withheld") return { status: "already_withheld" };

  // 3. The owner and the bytes, with service authority.
  let ownerUserId = null, mime = null;
  try {
    const { data } = await db.from("owned_media_objects").select("owner_user_id").eq("bucket", target.bucket).eq("object_key", target.objectKey).maybeSingle();
    ownerUserId = data?.owner_user_id ?? null;
  } catch { ownerUserId = null; }
  let bytes = null;
  try {
    const { data: blob, error } = await db.storage.from(target.bucket).download(target.objectKey);
    bytes = error ? null : await bytesOf(blob);
    mime = (blob && typeof blob.type === "string" && blob.type) || null;
  } catch { bytes = null; }
  if (!bytes?.length) {
    log.error({ context: "knownContent.cloudflareNotice", failure: "bytes_unavailable" }, "Notice withheld; stored bytes unavailable, so the case is the owner's to file by hand");
    return { status: "withheld", bytes: "unavailable" };
  }

  // 4. The normal match handling (never throws).
  const handler = handleMatch || createMatchHandler({ db, reporter: activeReporter(), log });
  const folder = String(target.objectKey).split("/").slice(0, -1).join("/");
  const outcome = await handler({
    bytes, mime: mime || "application/octet-stream", mediaClass: mediaClassForMime(mime) || null, uploaderUserId: ownerUserId,
    context: { folder, surface: "cloudflare_notice", publiclyAvailable: true, intent: "cloudflare_csam_notice" },
    matches: [{ provider: CLOUDFLARE_PROVIDER, matchRef: { classification: "cloudflare_csam_match", test: false } }],
  });
  return {
    status: "withheld",
    bytes: "sealed_and_handled",
    caseReference: outcome?.caseReference ?? null,
    evidenceId: outcome?.evidenceId ?? null,
    steps: outcome?.steps ? {
      recorded: outcome.steps.recorded === true, suspended: outcome.steps.suspended === true,
      sealed: outcome.steps.sealed === true, reported: outcome.steps.reported ?? null, alerted: outcome.steps.alerted === true,
    } : null,
    ownerKnown: ownerUserId != null,
  };
}
