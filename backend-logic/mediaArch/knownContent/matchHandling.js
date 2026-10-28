// KNOWN-CONTENT MATCH HANDLING (CHILD-SAFETY-L1 brief §4)
// ============================================================================
// Called by the admission stage only, after a matcher answered `match`, with
// the bytes still in memory and nothing written to normal media storage. In
// order:
//   1. block      — the caller refuses the upload with the generic answer; the
//                   bytes never reach the media bucket, Vision, a thumbnailer,
//                   the gateway or any cache (this module never touches them);
//   2. preserve   — the bytes are sealed to the owner's public key
//                   (evidenceSeal.js) and the ciphertext is written to the
//                   private `child-safety-evidence` bucket;
//   3. record     — ONE database transaction (record_known_content_match_v1):
//                   the child-safety case (origin specialist_match, state
//                   awaiting_external_report = report_pending), the evidence
//                   row under a legal hold of at least one year, the
//                   preserved-object row that the single byte-removal gate
//                   (begin_media_storage_removal_v1) already refuses to delete,
//                   the account suspension (reason child_safety_match) and the
//                   moderation_events audit rows;
//   4. sessions   — the uploader's sessions are revoked and streams closed;
//   5. report     — the active reporter files (manual: report_pending);
//   6. alert      — the owner gets "Child-safety match — report required",
//                   IDs only: never the image, never a link that renders it.
// A vendor `test` classification is blocked and recorded but never suspends,
// preserves bytes or opens a reportable case.
//
// Nothing here throws: a failed step is logged (IDs only), named in the alert,
// and the upload stays blocked.
import crypto from "node:crypto";
import { logger as defaultLogger } from "../../shared/logger.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import { sendTransactionalEmail } from "../../roraArch/services/emailSender.js";
import { KNOWN_CONTENT_ENV } from "./contract.js";
import { loadEvidencePublicKey, sealEvidence } from "./evidenceSeal.js";

export const EVIDENCE_BUCKET = "child-safety-evidence";

const DIGITS = /\/\d+(?=\/|$)/g;

/** The upload surface as a pattern (ids replaced), plus the ids it names. */
export function describeSurface({ folder = "", intent = null, surface = null } = {}) {
  const raw = String(folder || "");
  const pattern = surface || raw.replace(DIGITS, "/:id").replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, "/:uuid") || "unknown";
  const verse = /^verse\/(\d+)\//.exec(raw)?.[1] || null;
  const thread = /^main\/messages\/([^/]+)\//.exec(raw)?.[1] || null;
  return {
    surface: pattern.slice(0, 120),
    verseId: verse,
    conversationId: thread,
    intent: typeof intent === "string" ? intent.slice(0, 120) : null,
  };
}

function alertAddress(env) {
  return String(env?.[KNOWN_CONTENT_ENV.ALERT_EMAIL] || env?.RORA_MEDIA_ALERT_EMAIL || "").trim();
}

async function settle(promise) {
  try { return await promise; } catch (error) { return { error }; }
}

export function createMatchHandler({
  env = process.env,
  db = supabaseAdmin,
  reporter,
  send = sendTransactionalEmail,
  log = defaultLogger,
  endStreams = null,
  now = () => new Date(),
} = {}) {
  async function closeStreams(userId) {
    try {
      const fn = endStreams || (await import("../../realtimeArch/realtimeSessions.js")).endAccountStreams;
      fn({ userId });
    } catch { /* sessions are already revoked in the database */ }
  }

  return async function handleKnownContentMatch({ bytes, mime, mediaClass, uploaderUserId, context = {}, matches = [] }) {
    const evidenceId = crypto.randomUUID();
    const occurredAt = now().toISOString();
    const primary = matches.find((m) => !m?.matchRef?.test) || matches[0];
    const vendorTest = matches.length > 0 && matches.every((m) => m?.matchRef?.test === true);
    const steps = { sealed: false, bytesPreserved: false, recorded: false, sessionsRevoked: null, reported: null, alerted: false };
    const where = describeSurface(context);
    const contentSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    let caseReference = null;

    // 2. Preserve (not for a vendor test image, which is not evidence of anything).
    let envelope = null;
    let objectKey = null;
    if (!vendorTest) {
      const { key, keyId, reason } = loadEvidencePublicKey(env);
      if (key) {
        try {
          const sealed = sealEvidence({
            content: bytes,
            publicKey: key,
            keyId,
            facts: {
              clientAddress: context.uploadContext?.ip ?? null,
              userAgent: context.uploadContext?.userAgent ?? null,
              originalName: context.originalName ?? null,
              folder: context.folder ?? null,
              receivedAt: context.uploadContext?.receivedAt ?? null,
            },
          });
          envelope = sealed.envelope;
          steps.sealed = true;
          objectKey = `known-content/${evidenceId}.seal`;
          for (let i = 0; i < 2 && !steps.bytesPreserved; i++) {
            const { error } = await settle(db.storage.from(EVIDENCE_BUCKET).upload(objectKey, sealed.contentCiphertext, {
              contentType: "application/octet-stream", upsert: false, cacheControl: "no-store",
            }));
            if (!error) steps.bytesPreserved = true;
          }
        } catch (error) {
          log.error({ context: "knownContent.match", evidenceId, code: error?.code || error?.name }, "Evidence seal failed");
        }
      } else {
        log.error({ context: "knownContent.match", evidenceId, reason }, "Evidence key unavailable at match time");
      }
    }

    // 3. Record, in one transaction.
    const payload = {
      p_evidence_id: evidenceId,
      p_uploader: Number(uploaderUserId) || null,
      p_match: {
        provider: primary?.provider ?? null,
        providers: matches.map((m) => m?.provider).filter(Boolean),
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
        contentSha256,
        mime: String(mime || ""),
        mediaClass: String(mediaClass || ""),
        sizeBytes: bytes.length,
        coarseAddress: minimizeStoredAddress(context.uploadContext?.ip) ?? null,
        bucket: steps.bytesPreserved ? EVIDENCE_BUCKET : null,
        objectKey: steps.bytesPreserved ? objectKey : null,
        bytesPreserved: steps.bytesPreserved,
        envelope: steps.sealed ? envelope : null,
      },
    };
    for (let i = 0; i < 2 && !steps.recorded; i++) {
      const { data, error } = await settle(db.rpc("record_known_content_match_v1", payload));
      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        caseReference = row?.case_reference ?? null;
        steps.recorded = true;
      } else if (i === 1) {
        log.error({ context: "knownContent.match", evidenceId, code: error?.code || null }, "Known-content match record failed");
      }
    }

    // 4. Sessions (a suspended account is signed out everywhere now).
    if (!vendorTest && payload.p_uploader) {
      const { error } = await settle(db.rpc("revoke_user_sessions", { p_user_id: payload.p_uploader }));
      steps.sessionsRevoked = !error;
      if (!error) await closeStreams(payload.p_uploader);
    }

    // 5. Report.
    if (!vendorTest && reporter) {
      try {
        const filed = await reporter.file({ caseReference, evidenceId });
        steps.reported = filed?.state ?? null;
      } catch {
        steps.reported = "reporter_failed";
      }
    }

    // 6. Alert the owner: IDs only.
    const to = alertAddress(env);
    if (to) {
      const lines = vendorTest
        ? [
          "A known-content matcher returned its vendor TEST classification for an upload.",
          "The upload was blocked. No account was suspended and no report is required.",
        ]
        : [
          "A known-content matcher reported a match for an upload. The upload was blocked and the account suspended.",
          "A CyberTipline report is required. File it, then record the NCMEC report ID on the case in the portal.",
        ];
      lines.push(
        "",
        `Case: ${caseReference || "NOT RECORDED (see the API logs for the evidence id)"}`,
        `Evidence id: ${evidenceId}`,
        `Detected at: ${occurredAt}`,
        `Provider: ${payload.p_match.provider || "unknown"}`,
        `Evidence bytes preserved: ${vendorTest ? "not applicable" : steps.bytesPreserved ? "yes (sealed)" : "NO"}`,
        `Case recorded: ${steps.recorded ? "yes" : "NO"}`,
        "",
        "Do not download, forward or open the material outside the evidence runbook. Do not reply with user data.",
      );
      const result = await settle(send({
        to,
        purpose: "child_safety_known_content_match",
        subject: vendorTest ? "Child-safety TEST match — no report required" : "Child-safety match — report required",
        text: lines.join("\n"),
      }));
      steps.alerted = result?.sent === true;
    }

    const level = steps.recorded && (vendorTest || steps.bytesPreserved) && (vendorTest || steps.alerted) ? "warn" : "error";
    log[level]({ context: "knownContent.match", evidenceId, caseReference, vendorTest, ...steps }, "Known-content match handled; upload blocked");
    return { evidenceId, caseReference, vendorTest, steps };
  };
}
