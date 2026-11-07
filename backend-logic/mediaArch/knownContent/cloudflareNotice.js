// CLOUDFLARE CSAM SCANNING TOOL NOTICE (round 2.2.6 S-04; resumable since iMac #2152 R1 / PS-SAFE-API-756)
// ============================================================================
// Cloudflare exposes no detection API or webhook for its CSAM Scanning Tool: it emails the file paths it matched,
// once a day, and blocks the content at its edge where it can (developers.cloudflare.com/cache/reference/
// csam-scanning, 1 May 2026; the zone API has settings only). So the owner pastes a path or URL from that email into
// the portal action "Cloudflare CSAM notice" (root, step-up, audited) and this runs the same flow as any known match.
// Withholding is necessary but does not complete the notice: each notice is a durable INTAKE (migration 45) that
// a re-paste resumes until the evidence, case, suspension, report and alert are done, or it is handed to the owner.
//
//   1. resolve   the gateway URL (/media/v1/o/<reference>, a bare path gets the public media origin) or a trusted
//                storage URL → { bucket, objectKey }; media buckets only, never the evidence bucket
//   2. begin     ONE serialized database step: withhold the object at once on every byte path (the object fence,
//                its append-only event and the durable CDN invalidation) and create or resume the ONE intake for
//                this withhold episode, with a short claim. Two first submissions are serialized; a completed
//                intake answers its outcome (already_handled) and runs nothing again; a live claim answers in_progress.
//   3. resume    an intake whose handling already started (its worker never reported back) is checked by its
//                recorded evidence id: a DURABLE match record means recovery owns it (handled); a record only in this
//                host's spool means wait; nothing at all means the owner finishes it by hand (manual) once the orphan
//                window has passed. A second handler is NEVER started for an unfinished attempt (iMac #2156 R1b): the
//                earlier worker may still be running, and this begin has just taken its claim, so its next heartbeat
//                fails and it stops before any further durable side effect.
//   4. owner     read with service authority. A FAILED read is not an ownerless object: the intake stays open and
//                the answer says retry. Only a proven empty answer means "no owner on record".
//   5. bytes     read from storage with service authority, never through the public edge. A missing object, or a
//                read still failing after NOTICE_MAX_ATTEMPTS, hands the notice to the owner (manual + alert).
//   6. handle    the evidence id is recorded BEFORE the NORMAL known-content match handling (matchHandling.js): seal
//                to the owner's key, case and 1-year hold, suspend the owner account, revoke its sessions, the
//                reporter (S-03 automated with publiclyAvailable=true, or manual), the owner alert. The handler
//                heartbeats this intake's claim before each durable side effect (`guard`) and stops if it is lost.
//   7. complete  only on the handler's ACTUAL outcome (iMac #2156 R1a): a recorded case or a durable record that
//                recovery replays → handled; a record only in the local spool → pending recovery (the intake stays
//                open to a later re-paste); nothing durable → back to retryable with a NEW evidence id next time
//                (this worker has finished, so no other attempt can be writing), and manual after the bounded attempts.
// Answers ids and states only. Nobody at Rora views the material: the bytes go straight to the seal and the report.
import crypto from "node:crypto";
import { logger as defaultLogger } from "../../shared/logger.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { mediaPublicOrigin, resolveOwnMediaUrl, resolveTrustedStorageUrl } from "../mediaReference.js";
import { mediaClassForMime } from "../../shared/mediaClasses.js";
import { noteMediaObjectWithheld } from "../withheldObjects.js";
import { EVIDENCE_BUCKET, alertAddress, createMatchHandler, knownContentAttemptState, storageObjectMissing } from "./matchHandling.js";
import { activeReporter } from "./reporters/index.js";

export const CLOUDFLARE_PROVIDER = "cloudflare_csam_scanning";
export const NOTICE_LEASE_SECONDS = 120;
export const NOTICE_HANDLING_LEASE_SECONDS = 600;
export const NOTICE_MAX_ATTEMPTS = 3;
// A handling attempt that left no record is run again only after this long (its own spool or a slow first attempt).
export const NOTICE_HANDLING_ORPHAN_MS = 15 * 60 * 1000;
const MAX_LOCATION = 2048;
const ALERT_BACKOFF_MS = Object.freeze([1000, 2000]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

/** The owner hand-off for a notice Rora could not finish: no path, URL or user data, only the intake and the reason. */
export async function sendNoticeManualAlert({ to, intakeId, failure, send = null }) {
  if (!to) return { sent: false };
  const deliver = send || (await import("../../roraArch/services/emailSender.js")).sendTransactionalEmail;
  return deliver({
    to,
    purpose: "child_safety_known_content_match",
    subject: "Cloudflare CSAM notice — finish it by hand",
    text: [
      "A Cloudflare CSAM Scanning Tool notice was recorded and the file is withheld (Rora no longer serves it), but Rora could not finish its handling automatically.",
      failure === "attempt_unfinished"
        ? "An earlier handling attempt did not finish and left no durable record. Check Safety cases in the portal first: if no case for this notice appears, preserve and report it by hand under the evidence runbook, using the path in Cloudflare's email."
        : "No evidence was sealed, no case was opened and no report was filed for this notice by Rora. Preserve and report it by hand under the evidence runbook, using the path in Cloudflare's email.",
      "",
      `Notice intake: ${intakeId}`,
      `Reason: ${failure}`,
      "",
      "Do not download, forward or open the material outside the evidence runbook. Do not reply with user data.",
    ].join("\n"),
  });
}

/**
 * Process one notice. `actorId` is the root account (for the withhold event and the intake). Injected by tests:
 * db, handleMatch, dispatchInvalidation, resolve, attemptState, manualAlert, now, newEvidenceId, sleepImpl.
 * Throws CloudflareNoticeError only for a refusal before anything is written; every later outcome is an answer:
 *   handled | already_handled | in_progress | pending_recovery | incomplete (retry: paste it again) |
 *   manual (owner alerted) | stopped (this attempt lost its claim to a later one)
 */
export async function processCloudflareCsamNotice({
  location, actorId, db = supabaseAdmin, handleMatch = null, log = defaultLogger, env = process.env,
  dispatchInvalidation = async () => (await import("../mediaInvalidation.js")).dispatchMediaInvalidation(),
  resolve = resolveNoticeLocation, attemptState = knownContentAttemptState, manualAlert = sendNoticeManualAlert,
  now = () => Date.now(), newEvidenceId = () => crypto.randomUUID(), sleepImpl = sleep,
} = {}) {
  const target = resolve(location);
  if (!target) throw new CloudflareNoticeError("notice_location_unknown", 400);
  if (target.bucket === EVIDENCE_BUCKET) throw new CloudflareNoticeError("notice_location_unknown", 400);
  if (!/^[0-9a-f-]{36}$/i.test(String(actorId || ""))) throw new CloudflareNoticeError("notice_actor_required", 403);
  const context = "knownContent.cloudflareNotice";

  // 2. Withhold and the intake, in one serialized step: the object stops being served before anything can fail.
  let begun = null;
  try {
    const { data, error } = await db.rpc("begin_cloudflare_notice_v1", {
      p_bucket: target.bucket, p_key: target.objectKey, p_actor: `cloudflare_notice:${String(actorId).toLowerCase()}`, p_lease_seconds: NOTICE_LEASE_SECONDS,
    });
    begun = error ? null : data;
  } catch { begun = null; }
  if (!begun?.intakeId || !["withheld", "already_withheld"].includes(begun.withhold)) throw new CloudflareNoticeError("notice_withhold_unavailable", 503);
  noteMediaObjectWithheld({ bucket: target.bucket, objectKey: target.objectKey });
  try { await dispatchInvalidation(); } catch { log.warn({ context }, "CDN purge after a notice withhold failed; the durable invalidation retries it"); }
  const intakeId = String(begun.intakeId);
  if (begun.state === "handled" || begun.state === "manual") {
    return { status: "already_handled", intakeId, outcome: begun.state, caseReference: begun.caseReference ?? null };
  }
  if (begun.busy || !begun.token) return { status: "in_progress", intakeId };

  const advance = async (state, extra = {}) => {
    const { error } = await db.rpc("advance_cloudflare_notice_v1", {
      p_intake: intakeId, p_token: begun.token, p_state: state, p_evidence: extra.evidenceId ?? null, p_owner_state: extra.ownerState ?? null,
      p_case: extra.caseReference ?? null, p_failure: extra.failure ?? null,
      p_lease_seconds: state === "handling" ? NOTICE_HANDLING_LEASE_SECONDS : NOTICE_LEASE_SECONDS,
    });
    if (error) throw Object.assign(new Error("notice intake unavailable"), { code: "notice_intake_unavailable" });
  };
  async function alertOwner(failure) {
    const to = alertAddress(env);
    for (let attempt = 0; attempt <= ALERT_BACKOFF_MS.length; attempt += 1) {
      try { if ((await manualAlert({ to, intakeId, failure }))?.sent === true) return true; } catch { /* retried */ }
      if (!to) break;
      if (attempt < ALERT_BACKOFF_MS.length) await sleepImpl(ALERT_BACKOFF_MS[attempt]);
    }
    return false;
  }
  async function toManual(failure) {
    let recorded = true;
    try { await advance("manual", { failure }); } catch { recorded = false; }
    const alerted = await alertOwner(failure);
    log.error({ context, intakeId, failure, recorded, alerted }, "Cloudflare notice handed to the owner to finish by hand; the file stays withheld");
    return { status: "manual", intakeId, reason: failure, alerted, recorded };
  }
  async function incomplete(failure, step) {
    const attempts = Number(begun.attempts || 0) + 1;
    if (attempts >= NOTICE_MAX_ATTEMPTS) return toManual(failure);
    try { await advance("open", { failure }); } catch { /* the claim expires; a re-paste resumes */ }
    log.error({ context, intakeId, failure, attempts }, "Cloudflare notice not finished yet; the file stays withheld and a re-paste resumes it");
    return { status: "incomplete", intakeId, step, reason: failure, retry: true, attempts };
  }

  // 3. A handling attempt whose worker never reported back: finish it from its durable record, wait, or hand it over;
  // never a second handler. (This begin took the claim, so that worker's next heartbeat fails and it stops.)
  if (begun.state === "handling") {
    const prior = await attemptState(db, begun.evidenceId, { env });
    if (!prior?.known) return { status: "incomplete", intakeId, step: "resume", reason: "attempt_state_unavailable", retry: true };
    if (prior.exists && prior.durable !== false) {
      try { await advance("handled", { caseReference: prior.caseReference ?? null }); } catch { log.error({ context, intakeId, failure: "intake_state_unrecorded" }, "Notice handled; its intake state write failed"); }
      return { status: "handled", intakeId, resumed: true, caseReference: prior.caseReference ?? null, evidenceId: begun.evidenceId };
    }
    const last = Date.parse(begun.lastActivityAt || begun.handlingStartedAt || "");
    if (prior.spoolOnly || !Number.isFinite(last) || now() - last < NOTICE_HANDLING_ORPHAN_MS) return { status: "in_progress", intakeId };
    return toManual("attempt_unfinished");
  }

  // 4. The owner, with service authority. A failed read is NOT an ownerless object.
  let ownerUserId = null;
  try {
    const { data, error } = await db.from("owned_media_objects").select("owner_user_id").eq("bucket", target.bucket).eq("object_key", target.objectKey).maybeSingle();
    if (error) throw error;
    ownerUserId = data?.owner_user_id ?? null;
  } catch {
    return incomplete("owner_unavailable", "owner");
  }
  const ownerState = ownerUserId != null ? "known" : "absent";

  // 5. The bytes. A missing object is handed over at once; a failed read is retried on re-paste, then handed over.
  let bytes = null, mime = null, missing = false;
  try {
    const { data: blob, error } = await db.storage.from(target.bucket).download(target.objectKey);
    if (error) missing = storageObjectMissing(error);
    else { bytes = await bytesOf(blob); mime = (blob && typeof blob.type === "string" && blob.type) || null; }
  } catch { bytes = null; }
  if (missing) return toManual("bytes_absent");
  if (!bytes?.length) return incomplete("bytes_unavailable", "bytes");

  // 6. The evidence id is recorded before handling, so an interrupted attempt is recognised on re-paste.
  const evidenceId = newEvidenceId();
  try { await advance("handling", { evidenceId, ownerState }); } catch { return { status: "incomplete", intakeId, step: "handling", reason: "notice_intake_unavailable", retry: true }; }
  const handler = handleMatch || createMatchHandler({ db, reporter: activeReporter(), log });
  const folder = String(target.objectKey).split("/").slice(0, -1).join("/");
  const guard = async () => { try { await advance("heartbeat"); return true; } catch { return false; } };
  const outcome = await handler({
    bytes, mime: mime || "application/octet-stream", mediaClass: mediaClassForMime(mime) || null, uploaderUserId: ownerUserId, evidenceId, guard,
    context: { folder, surface: "cloudflare_notice", publiclyAvailable: true, intent: "cloudflare_csam_notice" },
    matches: [{ provider: CLOUDFLARE_PROVIDER, matchRef: { classification: "cloudflare_csam_match", test: false } }],
  });
  // 7. Complete only on what the handler actually achieved.
  if (outcome?.aborted) {
    log.warn({ context, intakeId, failure: "claim_lost" }, "Cloudflare notice attempt stopped: its claim was taken over");
    return { status: "stopped", intakeId, reason: "claim_lost" };
  }
  const done = outcome?.steps || {};
  const durable = done.recorded === true || ["bucket", "database"].includes(done.durable);
  if (!durable && done.durable === "spool") {
    log.error({ context, intakeId, failure: "match_spool_only" }, "Cloudflare notice match held only in the local spool; recovery moves it, a re-paste then finishes the notice");
    return { status: "pending_recovery", intakeId, evidenceId };
  }
  if (!durable) return incomplete("match_not_durable", "handling");
  try { await advance("handled", { caseReference: outcome?.caseReference ?? null }); }
  catch { log.error({ context, intakeId, failure: "intake_state_unrecorded" }, "Notice handled; its intake state write failed (a re-paste finds the match record)"); }
  return {
    status: "handled",
    intakeId,
    caseReference: outcome?.caseReference ?? null,
    evidenceId,
    steps: outcome?.steps ? {
      recorded: outcome.steps.recorded === true, suspended: outcome.steps.suspended === true,
      sealed: outcome.steps.sealed === true, reported: outcome.steps.reported ?? null, alerted: outcome.steps.alerted === true,
    } : null,
    ownerKnown: ownerState === "known",
  };
}
