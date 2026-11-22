// KNOWN-CONTENT MATCH HANDLING (CHILD-SAFETY-L1 brief §4; iMac review
// PS-SAFE-API-709 to 712)
// ============================================================================
// Called by the admission stage only, after a matcher answered `match`, with
// the ORIGINAL uploaded bytes in memory and nothing written to normal media
// storage. Every step is durable before the next one depends on it:
//
//   1. block    — the caller refuses the upload with the generic answer; the
//                 bytes never reach the media bucket, a transformer, Vision, a
//                 thumbnailer, the gateway or a cache.
//   2. seal     — the original bytes and the request facts are sealed to the
//                 owner's public key (evidenceSeal.js).
//   3. durable  — BEFORE any database step, two immutable objects go to the
//                 private `child-safety-evidence` bucket under keys derived from
//                 the evidence id: the ciphertext (`<id>.seal`) and the match
//                 record (`<id>.record.json`: the exact record operation,
//                 including the seal envelope). Each write is status-first: a
//                 lost response is resolved by reading the object back and
//                 comparing digests; nothing is ever overwritten or re-sealed.
//                 If a Storage write fails, the operation and (when it did not
//                 reach Storage) the sealed ciphertext go to the restricted,
//                 write-once database table child_safety_known_content_pending
//                 (migration 04, owner decision 29 Oct: no volume), which counts
//                 toward the legal hold. Only if the database is unreachable too
//                 do they go to the local spool (mode 0600, the last resort: it
//                 does not survive a redeploy). Recovery moves either to Storage.
//   4. record   — ONE database transaction (record_known_content_match_v1):
//                 case (report_pending), evidence row (1-year hold), preserved
//                 object, suspension, audit rows and the owner-alert outbox
//                 row. Status-first and idempotent on the evidence id, so a
//                 lost commit response is never a duplicate. Then the matched
//                 parts' digests are indexed (migration 16).
//   4b. fence   — review R3-A: a real match that is not both recorded and
//                 indexed is ALSO held in the database fallback (its operation
//                 names the whole upload's and the matched parts' digests, which
//                 known_content_prior_match_v1 reads), so one healthy write makes
//                 it a known match for every admission before recovery runs. If
//                 no database write succeeds, the admission stage fences it from
//                 the durable record (matchFence.js) before any clearance reuse.
//   5. sessions — the uploader's sessions are revoked and streams closed.
//   6. report   — the active reporter files, only once a case exists.
//   7. alert    — the outbox row is delivered (and retried by recovery until it
//                 is sent or marked failed, which the portal shows). If the
//                 record could not be written yet, a truthful "pending" alert
//                 is sent from memory, and the outbox alert follows once
//                 recovery records the match.
// Anything left incomplete is finished by recoverKnownContentMatches(), which
// the essential scheduler runs (`essential.known_content_recovery`), replaying
// the SAME stored operation. A vendor `test` classification is blocked and
// recorded but never suspends, preserves bytes or opens a reportable case.
//
// Nothing here throws: a failed step is logged (ids and our own enumerated
// failure names only) and stated truthfully in the alert; the upload stays
// blocked whatever happens.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { logger as defaultLogger } from "../../shared/logger.js";
import { reporterMode } from "./reporters/index.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import { sendTransactionalEmail } from "../../roraArch/services/emailSender.js";
import { KNOWN_CONTENT_ENV } from "./contract.js";
import { loadEvidencePublicKey, sealEvidence } from "./evidenceSeal.js";
import { revokeAccountSessionCache } from "../../roraArch/services/sessionCache.js";

export const EVIDENCE_BUCKET = "child-safety-evidence";
export const EVIDENCE_PREFIX = "known-content";
export const SEAL_SUFFIX = ".seal";
export const RECORD_SUFFIX = ".record.json";
// Pending match records live in their own folder: Storage `list` filters by a
// name PREFIX (`search`), never a suffix, so recovery lists this folder alone.
export const PENDING_PREFIX = `${EVIDENCE_PREFIX}/pending`;
const RECORD_VERSION = 1;

const DIGITS = /\/\d+(?=\/|$)/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The upload surface as a pattern (ids replaced), plus the ids it names. */
export function describeSurface({ folder = "", intent = null, surface = null } = {}) {
  const raw = String(folder || "");
  const pattern = surface || raw.replace(DIGITS, "/:id").replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, "/:uuid") || "unknown";
  const verse = /^verse\/(\d+)\//.exec(raw)?.[1] || null;
  const thread = /^main\/messages\/([^/]+)\//.exec(raw)?.[1] || null;
  // CS-3 (PS-SAFE-API-908): a Verse DM upload names its thread too (the DM send folder verse/<type>/dm/<thread>, and the
  // staged Look Into folder verse-dm/<verse key>/<verse id>/<thread>/...), so a match there preserves that conversation
  // (migration PLATFORM_SWEEP 18). A Main thread id is digits; a Verse DM thread id is a uuid.
  const verseDm = /^verse\/[^/]+\/dm\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i.exec(raw)?.[1]
    || /^verse-dm\/[^/]+\/[^/]+\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//i.exec(raw)?.[1] || null;
  return {
    surface: pattern.slice(0, 120),
    verseId: verse,
    conversationId: thread || (verseDm ? verseDm.toLowerCase() : null),
    intent: typeof intent === "string" ? intent.slice(0, 120) : null,
  };
}

export function alertAddress(env) {
  return String(env?.[KNOWN_CONTENT_ENV.ALERT_EMAIL] || env?.RORA_MEDIA_ALERT_EMAIL || "").trim();
}

export function spoolDirectory(env = process.env) {
  return String(env?.RORA_CHILD_SAFETY_SPOOL_DIR || "").trim() || path.join(os.tmpdir(), "rora-known-content-spool");
}

const sealKey = (id) => `${EVIDENCE_PREFIX}/${id}${SEAL_SUFFIX}`;
const recordKey = (id) => `${PENDING_PREFIX}/${id}${RECORD_SUFFIX}`;
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

async function settle(promise) {
  try { return await promise; } catch (error) { return { error }; }
}

async function blobBytes(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data && typeof data.arrayBuffer === "function") return Buffer.from(await data.arrayBuffer());
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return Buffer.from(data.buffer || data);
  return null;
}

/**
 * Write an immutable object exactly once under a stable key (PS-SAFE-API-711).
 * A failed or lost response is resolved by reading the key back: the expected
 * digest means it committed; other bytes mean a conflict (never overwritten);
 * an unreadable key means the state is unknown (the locator is kept and the
 * caller spools the same bytes for recovery).
 */
export async function putExactlyOnce(bucket, key, bytes, contentType = "application/octet-stream") {
  const expected = sha256(bytes);
  const first = await settle(bucket.upload(key, bytes, { contentType, upsert: false, cacheControl: "no-store" }));
  if (!first.error) return { state: "stored", recovered: false };
  const read = await settle(bucket.download(key));
  if (!read.error && read.data) {
    const existing = await blobBytes(read.data);
    if (existing) return sha256(existing) === expected ? { state: "stored", recovered: true } : { state: "conflict" };
  }
  return { state: "unknown" };
}

const EVIDENCE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A Storage answer that proves the object is absent (not merely unreadable). */
export function storageObjectMissing(error) {
  const status = String(error?.statusCode ?? error?.status ?? "");
  return status === "404" || /not[\s_-]*found/i.test(String(error?.message || error?.error || ""));
}

/**
 * Whether a match-handling attempt with this evidence id left a durable record anywhere: the database (a recorded
 * match, with its case, or the migration 04 fallback), the evidence bucket's pending record, or this host's spool.
 * { known: false } when that cannot be established (then nothing may be started again); otherwise { known: true,
 * exists, durable, spoolOnly, caseReference }. Used by the Cloudflare notice intake so a resumed notice never opens a
 * second case.
 */
export async function knownContentAttemptState(db, evidenceId, { env = process.env, spoolDir = null } = {}) {
  if (!EVIDENCE_ID.test(String(evidenceId || ""))) return { known: false };
  const { data, error } = await settle(db.rpc("known_content_attempt_recorded_v1", { p_evidence_id: evidenceId }));
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row || !["recorded", "pending", "none"].includes(row.state)) return { known: false };
  // `durable`: a record recovery replays from anywhere (the database, the evidence bucket). A record only in this
  // host's spool is NOT durable (a redeploy loses it): it means "wait", never "done" and never "run again".
  if (row.state !== "none") return { known: true, exists: true, durable: true, caseReference: row.caseReference ?? null };
  const read = await settle(db.storage.from(EVIDENCE_BUCKET).download(recordKey(evidenceId)));
  if (!read.error && read.data) return { known: true, exists: true, durable: true, caseReference: null };
  if (!storageObjectMissing(read.error)) return { known: false };
  try {
    await fs.access(path.join(spoolDir || spoolDirectory(env), `${evidenceId}${RECORD_SUFFIX}`));
    return { known: true, exists: true, durable: false, spoolOnly: true, caseReference: null };
  } catch (spoolError) {
    return spoolError?.code === "ENOENT" ? { known: true, exists: false, durable: false } : { known: false };
  }
}

async function readObject(bucket, key) {
  const read = await settle(bucket.download(key));
  if (read.error || !read.data) return null;
  return blobBytes(read.data);
}

/**
 * The database fallback (migration 04): hold the exact operation and, when it
 * is not in Storage, the sealed ciphertext. Idempotent on the evidence id, so a
 * second call settles a lost response. True only when the row is held.
 */
async function holdInDatabase(db, operation, { sealSha256 = null, ciphertext = null } = {}) {
  const args = {
    p_evidence_id: operation.p_evidence_id,
    p_operation: operation,
    p_seal_sha256: sealSha256,
    p_seal_base64: ciphertext ? ciphertext.toString("base64") : null,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await settle(db.rpc("hold_known_content_pending_v1", args));
    if (!error) return data === "held";
  }
  return false;
}

async function spoolWrite(dir, evidenceId, recordBytes, ciphertext) {
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  if (ciphertext) await fs.writeFile(path.join(dir, `${evidenceId}${SEAL_SUFFIX}`), ciphertext, { mode: 0o600, flag: "wx" }).catch((error) => { if (error?.code !== "EEXIST") throw error; });
  await fs.writeFile(path.join(dir, `${evidenceId}${RECORD_SUFFIX}`), recordBytes, { mode: 0o600, flag: "wx" }).catch((error) => { if (error?.code !== "EEXIST") throw error; });
}

/**
 * Review R3: index a RECORDED match's matched-part digests (migration 16). True when there is nothing to index, the
 * index holds them, or the database has no index (migration 16 absent: then there is no clearance to reuse either).
 * False otherwise: the durable copy of the match is then kept, so recovery indexes it later.
 */
async function indexMatchedDigests(db, operation) {
  const digests = Array.isArray(operation?.p_evidence?.matchedSha256s) ? operation.p_evidence.matchedSha256s : [];
  if (!digests.length) return true;
  const { error } = await settle(db.rpc("index_known_content_matched_digests_v1", { p_evidence_id: operation.p_evidence_id, p_sha256s: digests }));
  if (!error) return true;
  return ["PGRST202", "42883"].includes(String(error?.code || "").toUpperCase());
}

/** Record the match, status-first: an ambiguous answer is resolved by asking, never by guessing. */
async function recordStatusFirst(db, payload) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await settle(db.rpc("record_known_content_match_v1", payload));
    if (!error) {
      const row = Array.isArray(data) ? data[0] : data;
      return { recorded: true, caseReference: row?.case_reference ?? null, suspended: row?.suspended === true };
    }
    const status = await matchStatus(db, payload.p_evidence_id);
    if (status?.recorded) return { recorded: true, caseReference: status.case_reference ?? null, suspended: status.suspended === true };
  }
  return { recorded: false, caseReference: null, suspended: false };
}

async function matchStatus(db, evidenceId) {
  const { data, error } = await settle(db.rpc("known_content_match_status_v1", { p_evidence_id: evidenceId }));
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return row || null;
}

function pendingAlertText({ evidenceId, occurredAt, provider, vendorTest, steps }) {
  return [
    vendorTest
      ? "A known-content matcher returned its vendor TEST classification for an upload. The upload was blocked."
      : "A known-content matcher reported a match for an upload. The upload was blocked.",
    "The match could NOT be recorded yet. Recovery retries it automatically; the case and the suspension exist only once it succeeds.",
    "",
    `Evidence id: ${evidenceId}`,
    `Detected at: ${occurredAt}`,
    `Provider: ${provider || "unknown"}`,
    `Case recorded: NO (pending recovery)`,
    `Account suspended: NO (pending recovery; sessions revoked: ${steps.sessionsRevoked === true ? "yes" : "no"})`,
    `Evidence bytes: ${vendorTest ? "not applicable" : ({ bucket: "sealed, in the evidence store", database: "sealed, in the restricted database fallback", spool: "sealed, in the local recovery spool (lost on a redeploy)" })[steps.durable] || "NOT preserved durably"}`,
    "",
    "Do not download, forward or open the material outside the evidence runbook. Do not reply with user data.",
  ].join("\n");
}

// PS-SAFE-API-758 (iMac #2152): what the owner is told about the report follows the CASE's automated report state
// (migration 44), never the configuration alone: a case whose report was never started (a failed claim, or a case
// recovery recorded after the in-memory bytes were gone) is the owner's to file.
const MANUAL_REPORT_LINE = "A CyberTipline report is required. File it, then record the NCMEC report ID on the case in the portal.";
export function reportStatusLine(mode, report = {}) {
  if (report?.unreadable) {
    return mode?.mode === "automated"
      ? "The automated report state could not be read. Check the case in the portal before filing: it shows the NCMEC report ID once an automated report finished, or \"manual\" if you must file it yourself."
      : MANUAL_REPORT_LINE;
  }
  const where = report?.environment === "production" ? "NCMEC production" : "NCMEC TEST environment: a real report is still required";
  switch (report?.state) {
    case "claimed": case "opened": case "uploaded": case "described":
      return `An automated CyberTipline report is being filed (${where}). Check the case in the portal before filing by hand: it shows the NCMEC report ID once finished, or "manual" if you must file it yourself.`;
    case "finished":
      return report.environment === "production"
        ? "An automated CyberTipline report was filed (NCMEC production). Its NCMEC report ID is on the case in the portal."
        : `An automated report was filed in the NCMEC TEST environment only. ${MANUAL_REPORT_LINE}`;
    case "manual":
      return "The automated CyberTipline report did not complete. File it by hand, then record the NCMEC report ID on the case in the portal.";
    default:
      return mode?.mode === "automated" ? `No automated report was started for this case. ${MANUAL_REPORT_LINE}` : MANUAL_REPORT_LINE;
  }
}

async function caseReportState(db, caseReference) {
  if (!caseReference) return { state: null };
  try {
    const { data, error } = await db.from("child_safety_cases").select("ncmec_report_state,ncmec_environment").eq("case_reference", caseReference).maybeSingle();
    if (error) return { unreadable: true };
    return { state: data?.ncmec_report_state ?? null, environment: data?.ncmec_environment ?? null };
  } catch {
    return { unreadable: true };
  }
}

function outboxAlertText(row, env = process.env, report = {}) {
  const test = row.kind === "vendor_test";
  return [
    test
      ? "A known-content matcher returned its vendor TEST classification for an upload. The upload was blocked. No account was suspended and no report is required."
      : "A known-content matcher reported a match for an upload. The upload was blocked.",
    test ? "" : reportStatusLine(reporterMode(env), report),
    "",
    `Case: ${row.case_reference || "not applicable"}`,
    `Evidence id: ${row.evidence_id}`,
    `Detected at: ${row.detected_at}`,
    `Provider: ${row.provider || "unknown"}`,
    `Account suspended: ${test ? "not applicable" : row.suspended ? "yes" : "NO (no uploader account on the upload)"}`,
    `Evidence bytes preserved: ${test ? "not applicable" : row.bytes_preserved ? "yes (sealed)" : "NOT YET (recovery pending)"}`,
    "",
    "Do not download, forward or open the material outside the evidence runbook. Do not reply with user data.",
  ].filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n");
}

/**
 * Deliver due owner alerts from the database outbox (PS-SAFE-API-712). Each row
 * is claimed with a lease, sent, and finished as sent, or as failed after its
 * bounded attempts; the portal shows the state. Never throws.
 */
export async function deliverKnownContentAlerts({ db = supabaseAdmin, env = process.env, send = sendTransactionalEmail, log = defaultLogger, limit = 10 } = {}) {
  const to = alertAddress(env);
  const { data, error } = await settle(db.rpc("claim_known_content_alerts_v1", { p_limit: limit }));
  if (error) { log.warn({ context: "knownContent.alerts", failure: "claim_unavailable" }, "Owner alert outbox unavailable"); return { delivered: 0, failed: 0 }; }
  let delivered = 0, failed = 0;
  for (const row of Array.isArray(data) ? data : []) {
    let ok = false, failure = to ? "send_failed" : "alert_route_absent";
    if (to) {
      const report = row.kind === "vendor_test" ? {} : await caseReportState(db, row.case_reference);
      const result = await settle(send({
        to,
        purpose: "child_safety_known_content_match",
        subject: row.kind === "vendor_test" ? "Child-safety TEST match — no report required" : "Child-safety match — report required",
        text: outboxAlertText(row, env, report),
      }));
      ok = result?.sent === true;
    }
    await settle(db.rpc("finish_known_content_alert_v1", { p_alert_id: row.alert_id, p_sent: ok, p_failure: ok ? null : failure }));
    if (ok) delivered++; else failed++;
  }
  if (failed) log.error({ context: "knownContent.alerts", failure: to ? "send_failed" : "alert_route_absent" }, "Owner alert delivery failed; it is retried and its state is visible on the case");
  return { delivered, failed };
}

export function createMatchHandler({
  env = process.env,
  db = supabaseAdmin,
  reporter,
  send = sendTransactionalEmail,
  log = defaultLogger,
  endStreams = null,
  now = () => new Date(),
  spoolDir = null,
} = {}) {
  async function closeStreams(userId) {
    try {
      const fn = endStreams || (await import("../../realtimeArch/realtimeSessions.js")).endAccountStreams;
      fn({ userId });
    } catch { /* sessions are already revoked in the database */ }
  }

  return async function handleKnownContentMatch({ bytes, mime, mediaClass, uploaderUserId, context = {}, matches = [], matchedSha256s = [], evidenceId: givenEvidenceId = null, guard = null }) {
    // A caller that must recognise its own attempt later (the Cloudflare notice intake, PS-SAFE-API-756) records the
    // evidence id BEFORE calling and passes it; everyone else gets a fresh one.
    const evidenceId = EVIDENCE_ID.test(String(givenEvidenceId || "")) ? String(givenEvidenceId).toLowerCase() : crypto.randomUUID();
    const occurredAt = now().toISOString();
    const primary = matches.find((m) => !m?.matchRef?.test) || matches[0];
    const vendorTest = matches.length > 0 && matches.every((m) => m?.matchRef?.test === true);
    const steps = { sealed: false, bytesPreserved: false, durable: "none", recorded: false, suspended: false, sessionsRevoked: null, reported: null, alerted: false };
    const where = describeSurface(context);
    const bucket = db.storage.from(EVIDENCE_BUCKET);
    let caseReference = null;

    // 2. Seal the ORIGINAL bytes (not for a vendor test image).
    let sealed = null;
    if (!vendorTest) {
      const { key, keyId, reason } = loadEvidencePublicKey(env);
      if (key) {
        try {
          sealed = sealEvidence({
            content: bytes, publicKey: key, keyId,
            facts: {
              clientAddress: context.uploadContext?.ip ?? null,
              userAgent: context.uploadContext?.userAgent ?? null,
              originalName: context.originalName ?? null,
              folder: context.folder ?? null,
              receivedAt: context.uploadContext?.receivedAt ?? null,
              // Round 2.2.6 S-02: each matcher's own answer, sealed with the bytes (a PhotoDNA match keeps its
              // Source, Violations, MatchDistance, MatchId and TrackingId here; Arachnid's are in the record too).
              matchDetails: matches.slice(0, 10).map((m) => ({
                provider: m?.provider ?? null,
                classification: m?.matchRef?.classification ?? null,
                ...(Array.isArray(m?.matchRef?.matches) ? { matches: m.matchRef.matches } : {}),
                ...(m?.matchRef?.trackingId ? { trackingId: m.matchRef.trackingId } : {}),
              })),
            },
          });
          steps.sealed = true;
        } catch {
          log.error({ context: "knownContent.match", evidenceId, failure: "seal_failed" }, "Evidence seal failed");
        }
      } else {
        log.error({ context: "knownContent.match", evidenceId, failure: String(reason || "evidence_key_unavailable") }, "Evidence key unavailable at match time");
      }
    }

    // iMac #2156 R1b: a caller that owns a claim (the Cloudflare notice intake) passes `guard`; it is asked right
    // before each durable side effect (storage, the record, the report) and a lost claim stops the attempt there,
    // with nothing further written. Admission passes no guard: unchanged.
    const stopped = async (stage) => {
      if (typeof guard !== "function") return false;
      let held = false;
      try { held = (await guard(stage)) === true; } catch { held = false; }
      if (!held) log.warn({ context: "knownContent.match", evidenceId, stage, failure: "claim_lost" }, "Known-content match attempt stopped: its claim was lost");
      return !held;
    };
    const abort = () => ({ evidenceId, caseReference, vendorTest, steps, aborted: true });

    // The one operation every later step (and recovery) replays unchanged.
    const payload = {
      p_evidence_id: evidenceId,
      p_uploader: Number(uploaderUserId) || null,
      p_match: {
        provider: primary?.provider ?? null,
        providers: [...new Set(matches.map((m) => m?.provider).filter(Boolean))],
        classification: primary?.matchRef?.classification ?? null,
        matchType: primary?.matchRef?.matchType ?? null,
        vendorTest,
        scannedSha256: primary?.matchRef?.scannedSha256 ?? null,
        scannedSha1Base32: primary?.matchRef?.scannedSha1Base32 ?? null,
        nearMatches: primary?.matchRef?.nearMatches ?? [],
      },
      p_evidence: {
        occurredAt,
        surface: where.surface,
        verseId: where.verseId,
        conversationId: where.conversationId,
        intent: where.intent,
        contentSha256: sha256(bytes),
        // Review R3: the server's digests of the matched PARTS (a page, an image, artwork, a cover), so the same
        // bytes are known matches on their own and inside other files; indexed after the record (below).
        matchedSha256s: [...new Set((Array.isArray(matchedSha256s) ? matchedSha256s : []).map(String).filter((d) => /^[a-f0-9]{64}$/.test(d)))].slice(0, 50),
        mime: String(mime || ""),
        mediaClass: String(mediaClass || ""),
        sizeBytes: bytes.length,
        coarseAddress: minimizeStoredAddress(context.uploadContext?.ip) ?? null,
        bucket: sealed ? EVIDENCE_BUCKET : null,
        objectKey: sealed ? sealKey(evidenceId) : null,
        bytesPreserved: false,
        envelope: sealed ? sealed.envelope : null,
      },
    };

    // 3. Durable before any database step.
    if (await stopped("durable")) return abort();
    let sealState = sealed ? (await putExactlyOnce(bucket, sealKey(evidenceId), sealed.contentCiphertext)).state : "none";
    steps.bytesPreserved = sealState === "stored";
    payload.p_evidence.bytesPreserved = steps.bytesPreserved;
    const record = {
      v: RECORD_VERSION, evidenceId, createdAt: occurredAt, vendorTest,
      sealSha256: sealed ? sha256(sealed.contentCiphertext) : null,
      operation: payload,
    };
    const recordBytes = Buffer.from(JSON.stringify(record));
    const recordState = (await putExactlyOnce(bucket, recordKey(evidenceId), recordBytes)).state;
    const sealSha256 = sealed ? sha256(sealed.contentCiphertext) : null;
    if (recordState === "stored" && (sealState === "stored" || sealState === "none")) {
      steps.durable = "bucket";
    } else if (await holdInDatabase(db, payload, { sealSha256, ciphertext: sealState === "stored" ? null : sealed?.contentCiphertext })) {
      steps.durable = "database";
    } else {
      try {
        await spoolWrite(spoolDir || spoolDirectory(env), evidenceId, recordBytes, sealState === "stored" ? null : sealed?.contentCiphertext);
        steps.durable = "spool";
      } catch {
        steps.durable = "memory_only";
        log.error({ context: "knownContent.match", evidenceId, failure: "spool_failed" }, "Match record could not be made durable");
      }
    }

    // 4. Record (status-first, idempotent on the evidence id).
    if (await stopped("record")) return abort();
    const recordedResult = await recordStatusFirst(db, payload);
    steps.recorded = recordedResult.recorded;
    steps.suspended = recordedResult.suspended;
    caseReference = recordedResult.caseReference;
    if (!steps.recorded) log.error({ context: "knownContent.match", evidenceId, failure: "record_failed" }, "Known-content match record failed; recovery will replay it");
    steps.indexed = steps.recorded ? await indexMatchedDigests(db, payload) : false;
    if (steps.recorded && !steps.indexed) log.error({ context: "knownContent.match", evidenceId, failure: "index_failed" }, "Matched part digests not indexed yet; recovery will index them");

    // 4b. Review R3-A (iMac #1517): a real match the database cannot answer for yet (not recorded, or its part
    // digests not indexed) is ALSO held in the database fallback, whose operation known_content_prior_match_v1 reads
    // (contentSha256 and matchedSha256s): one healthy write makes it a known match for every admission, before
    // recovery runs. The same write-once operation recovery replays (idempotent on the evidence id); the ciphertext
    // goes with it only when Storage does not hold it. A vendor test never counts and is not held for this.
    steps.fenced = steps.durable === "database" ? "database" : null;
    if (!vendorTest && !(steps.recorded && steps.indexed) && steps.durable !== "database") {
      if (await holdInDatabase(db, payload, { sealSha256, ciphertext: steps.bytesPreserved ? null : (sealed?.contentCiphertext ?? null) })) {
        steps.fenced = "database";
        if (steps.durable === "spool" || steps.durable === "memory_only") steps.durable = "database";
      } else {
        log.error({ context: "knownContent.match", evidenceId, failure: "fence_failed" }, "Match not yet visible to the database; admission fences it from the durable record");
      }
    }

    // The bucket record is complete once the database holds the match and the
    // bytes; recovery finishes anything else from the same record.
    if (steps.recorded && steps.indexed && steps.durable === "bucket" && (steps.bytesPreserved || !sealed)) {
      await settle(bucket.remove([recordKey(evidenceId)]));
    }
    // A database copy whose ciphertext already reached Storage is settled now;
    // one holding the ciphertext waits for recovery's digest-checked store.
    if (steps.recorded && steps.indexed && steps.durable === "database" && (steps.bytesPreserved || !sealed)) {
      await settle(db.rpc("clear_known_content_pending_v1", { p_evidence_id: evidenceId, p_stored_sha256: sealSha256 }));
    }

    // 5. Sessions.
    if (!vendorTest && payload.p_uploader) {
      const { error } = await settle(db.rpc("revoke_user_sessions", { p_user_id: payload.p_uploader }));
      steps.sessionsRevoked = !error;
      // The Redis copies of the account's session lookups end with the rows (never throws).
      if (!error) await revokeAccountSessionCache(payload.p_uploader);
      if (!error) await closeStreams(payload.p_uploader);
    }

    // 6. Report: only a recorded case can be reported.
    if (!vendorTest && reporter && caseReference && (await stopped("report"))) return abort();
    if (!vendorTest && reporter && caseReference) {
      try {
        // Round 2.2.6 S-03: the automated reporter attaches the ORIGINAL bytes from memory (the sealed copy is
        // unreadable to the API by design); the manual reporter ignores everything but the case.
        const filed = await reporter.file({ caseReference, evidenceId, bytes, mime, uploaderUserId, occurredAt, matches,
          uploadContext: context.uploadContext || null, originalName: context.originalName ?? null,
          publiclyAvailable: context.publiclyAvailable === true });
        steps.reported = filed?.state ?? null;
      } catch {
        steps.reported = "reporter_failed";
      }
    }

    // 7. Alert: the durable outbox when recorded, a truthful pending notice otherwise.
    if (steps.recorded) {
      const delivery = await deliverKnownContentAlerts({ db, env, send, log });
      steps.alerted = delivery.delivered > 0;
    } else {
      const to = alertAddress(env);
      if (to) {
        const result = await settle(send({
          to, purpose: "child_safety_known_content_match",
          subject: vendorTest ? "Child-safety TEST match — recording pending" : "Child-safety match — recording pending",
          text: pendingAlertText({ evidenceId, occurredAt, provider: payload.p_match.provider, vendorTest, steps }),
        }));
        steps.alerted = result?.sent === true;
      }
    }

    const complete = steps.recorded && (vendorTest || steps.bytesPreserved) && steps.alerted;
    log[complete ? "warn" : "error"]({ context: "knownContent.match", evidenceId, caseReference, vendorTest, ...steps }, "Known-content match handled; upload blocked");
    return { evidenceId, caseReference, vendorTest, steps };
  };
}

/**
 * Finish every incomplete match (PS-SAFE-API-710/711, owner decision 29 Oct):
 * move spooled records into the evidence bucket, or the database fallback if
 * the bucket is still down; move database-held ciphertext into the bucket and
 * clear the database copy only after a read-back digest check; replay each
 * stored record operation unchanged (idempotent on the evidence id), mark
 * preserved bytes, revoke the uploader's sessions, then deliver due alerts.
 * Returns no counts on purpose: the essential scheduler's public summary must
 * not reveal match activity. Never throws for one bad record.
 */
export async function recoverKnownContentMatches({
  db = supabaseAdmin, env = process.env, send = sendTransactionalEmail, log = defaultLogger, spoolDir = null, limit = 50,
} = {}) {
  const bucket = db.storage.from(EVIDENCE_BUCKET);
  const dir = spoolDir || spoolDirectory(env);

  // a. Spool → bucket.
  let names = [];
  try { names = (await fs.readdir(dir)).filter((n) => n.endsWith(RECORD_SUFFIX)); } catch { names = []; }
  for (const name of names.slice(0, limit)) {
    const evidenceId = name.slice(0, -RECORD_SUFFIX.length);
    if (!UUID.test(evidenceId)) continue;
    try {
      const recordBytes = await fs.readFile(path.join(dir, name));
      const record = JSON.parse(recordBytes.toString("utf8"));
      let sealOk = !record.sealSha256;
      if (record.sealSha256) {
        const spooled = await fs.readFile(path.join(dir, `${evidenceId}${SEAL_SUFFIX}`)).catch(() => null);
        if (spooled && sha256(spooled) === record.sealSha256) sealOk = (await putExactlyOnce(bucket, sealKey(evidenceId), spooled)).state === "stored";
        else sealOk = sha256((await readObject(bucket, sealKey(evidenceId))) || Buffer.alloc(0)) === record.sealSha256;
      }
      const recordOk = (await putExactlyOnce(bucket, recordKey(evidenceId), recordBytes)).state === "stored";
      let moved = sealOk && recordOk;
      if (!moved && record.operation?.p_evidence_id === evidenceId) {
        const spooled = record.sealSha256 && !sealOk ? await fs.readFile(path.join(dir, `${evidenceId}${SEAL_SUFFIX}`)).catch(() => null) : null;
        if (!record.sealSha256 || sealOk || (spooled && sha256(spooled) === record.sealSha256)) {
          moved = await holdInDatabase(db, record.operation, { sealSha256: record.sealSha256 || null, ciphertext: sealOk ? null : spooled });
        }
      }
      if (moved) {
        await fs.rm(path.join(dir, `${evidenceId}${SEAL_SUFFIX}`), { force: true });
        await fs.rm(path.join(dir, name), { force: true });
      }
    } catch {
      log.error({ context: "knownContent.recovery", evidenceId, failure: "spool_move_failed" }, "Spooled match could not be moved yet");
    }
  }

  // b. Database-held matches → Storage, then the record (bounded: rows can be large).
  const held = await settle(db.rpc("list_known_content_pending_v1", { p_limit: 20 }));
  for (const row of Array.isArray(held?.data) ? held.data : []) {
    const evidenceId = String(row?.evidence_id || "");
    const operation = row?.operation;
    if (!UUID.test(evidenceId) || operation?.p_evidence_id !== evidenceId) continue;
    try {
      const digest = row.seal_sha256 || null;
      let sealStored = !digest;
      if (digest) {
        if (row.has_ciphertext) {
          const read = await settle(db.rpc("read_known_content_pending_seal_v1", { p_evidence_id: evidenceId }));
          const bytes = typeof read?.data === "string" ? Buffer.from(read.data, "base64") : null;
          if (bytes && sha256(bytes) === digest) await putExactlyOnce(bucket, sealKey(evidenceId), bytes);
        }
        // The database copy may be the last one: trust only a read-back digest.
        sealStored = sha256((await readObject(bucket, sealKey(evidenceId))) || Buffer.alloc(0)) === digest;
        if (!sealStored) log.warn({ context: "knownContent.recovery", evidenceId, failure: "pending_store_unverified" }, "Database-held evidence not yet verified in Storage; the database copy is kept");
      }
      let status = await matchStatus(db, evidenceId);
      if (!status?.recorded) {
        const result = await recordStatusFirst(db, operation);
        if (!result.recorded) continue;
        status = await matchStatus(db, evidenceId);
      }
      if (digest && sealStored && status && !status.bytes_preserved) {
        await settle(db.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: evidenceId, p_ciphertext_sha256: digest }));
        status = await matchStatus(db, evidenceId);
      }
      if (!operation.p_match?.vendorTest && operation.p_uploader) {
        await settle(db.rpc("revoke_user_sessions", { p_user_id: operation.p_uploader }));
        await revokeAccountSessionCache(operation.p_uploader);
      }
      const indexed = status?.recorded ? await indexMatchedDigests(db, operation) : false;
      if (status?.recorded && indexed && (!digest || (sealStored && status.bytes_preserved))) {
        await settle(db.rpc("clear_known_content_pending_v1", { p_evidence_id: evidenceId, p_stored_sha256: digest }));
      }
    } catch {
      log.error({ context: "knownContent.recovery", evidenceId, failure: "pending_replay_failed" }, "Database-held match could not be finished yet; retried next run");
    }
  }

  // c. Bucket records → database.
  const listing = await settle(bucket.list(PENDING_PREFIX, { limit: 100, sortBy: { column: "name", order: "asc" } }));
  const entries = Array.isArray(listing?.data) ? listing.data.filter((o) => String(o?.name || "").endsWith(RECORD_SUFFIX)) : [];
  for (const entry of entries.slice(0, limit)) {
    const evidenceId = String(entry.name).slice(0, -RECORD_SUFFIX.length);
    if (!UUID.test(evidenceId)) continue;
    try {
      const raw = await readObject(bucket, recordKey(evidenceId));
      if (!raw) continue;
      const record = JSON.parse(raw.toString("utf8"));
      const operation = record.operation;
      if (!operation || operation.p_evidence_id !== evidenceId) continue;
      const sealStored = record.sealSha256
        ? sha256((await readObject(bucket, sealKey(evidenceId))) || Buffer.alloc(0)) === record.sealSha256
        : false;
      let status = await matchStatus(db, evidenceId);
      if (!status?.recorded) {
        // The exact stored operation; preservation is marked separately below.
        const result = await recordStatusFirst(db, operation);
        if (!result.recorded) continue;
        status = await matchStatus(db, evidenceId);
      }
      if (sealStored && status && !status.bytes_preserved) {
        await settle(db.rpc("mark_known_content_bytes_preserved_v1", { p_evidence_id: evidenceId, p_ciphertext_sha256: record.sealSha256 }));
        status = await matchStatus(db, evidenceId);
      }
      if (!record.vendorTest && operation.p_uploader) {
        await settle(db.rpc("revoke_user_sessions", { p_user_id: operation.p_uploader }));
        await revokeAccountSessionCache(operation.p_uploader);
      }
      const indexed = status?.recorded ? await indexMatchedDigests(db, operation) : false;
      if (status?.recorded && indexed && (status.bytes_preserved || !record.sealSha256)) await settle(bucket.remove([recordKey(evidenceId)]));
    } catch {
      log.error({ context: "knownContent.recovery", evidenceId, failure: "record_replay_failed" }, "Match record replay failed; retried next run");
    }
  }

  // d. Owner alerts.
  await deliverKnownContentAlerts({ db, env, send, log });
  return {};
}
