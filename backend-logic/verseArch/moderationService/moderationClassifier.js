// COMMAND PANEL V2 — Phase 5b. What "review" actually consists of.
//
// ─── THE VISION INTEGRATION, AS IT ACTUALLY IS ─────────────────────────────
//
// The brief describes Google Vision as "used platform-side in the admin panel"
// and asks what happens when it fails. Repository truth is different in a way
// that decides this file's whole shape:
//
//   * Vision (images) and Video Intelligence (video) live in the PYTHON EMBED
//     WORKER (`embed-worker/`), not in this process. The worker drains
//     `moderation_media_jobs` (`POST /moderation/dispatch` wakes it; its
//     essential tick is the recovery sweep) and writes its verdict through
//     `media_safety_apply_automated_decision_v1` / the publication-gate release
//     into `moderation_subject_state` and `media_admissions`.
//   * The worker has no "is this image safe" call for this process to make
//     (its endpoints are `/embed/text`, `/embed/image`, `/process`,
//     `/moderation/scan-media`, `/moderation/dispatch`). This service can only
//     read a verdict the worker already reached.
//   * A check that cannot run is NOT a pass (media safety, 2026-10): new media
//     is admitted held, and a required capability that errors, times out or is
//     unconfigured leaves the subject held with an operational reason
//     (`screening_unavailable`, `required_capability_unavailable`) for retry
//     and then for a person. The old fail-open path — a Vision error returning
//     `{}` and the image skipped with no state recorded — no longer exists.
//
// So the image half of a verdict is not something this service performs — it is
// something it READS. That is not a workaround; given 5a §I12 (an
// out-of-process service needs an in-process host), reading an already-computed
// verdict is the only shape that does not require adding an HTTP surface to the
// tap or a new endpoint to a separately deployed worker.
//
// ─── AND THAT IS WHY "UNREVIEWED" IS EXPRESSIBLE AT ALL ────────────────────
//
// Because the media verdict is a row rather than a call, its ABSENCE is
// observable. Content that carries media and has no subject-state row has not
// been looked at, and this classifier returns `PENDING` rather than a clean
// verdict. The runner does not acknowledge a pending item, so the cursor does
// not advance and the item is re-offered on the next pull. Content is
// UNREVIEWED, which is honest, rather than APPROVED, which is not.
//
// A text-only item never depends on the worker, so a worker outage degrades
// this service rather than stopping it — and the panel is told which, through
// `moderation.classifier_state`.

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import * as defaultDecisionService from "../../moderationArch/moderation/decisionService.js";
import { DECISION_STATES, VISIBILITY_STATES } from "../../moderationArch/shared/contracts.js";
import { CONTENT_KIND } from "../operationalTelemetry/operationalTelemetryVocabulary.js";
import { SUBJECT_TYPE_FOR_KIND } from "./moderationContentResolver.js";

export const VERDICT = Object.freeze({
  CLEAN: "clean",
  FLAGGED: "flagged",
  PENDING: "pending",
  UNAVAILABLE: "unavailable",
});

export const SEVERITY = Object.freeze({
  LOW: "low",
  NORMAL: "normal",
  HIGH: "high",
  URGENT: "urgent",
});

// `verse_moderation_reports.severity` CHECK admits exactly these four. The map
// is from the platform's own decision state, so this service does not invent a
// second severity scale beside the one `moderationArch` already computes.
function severityFor({ visibility, decision, confidence }) {
  if (visibility === VISIBILITY_STATES.REMOVED) return SEVERITY.URGENT;
  if (visibility === VISIBILITY_STATES.QUARANTINED) return SEVERITY.HIGH;
  if (decision === DECISION_STATES.FLAGGED && Number(confidence) >= 0.6) return SEVERITY.NORMAL;
  return SEVERITY.LOW;
}

function maxConfidence(scores) {
  const values = Object.values(scores || {}).map(Number).filter(Number.isFinite);
  return values.length ? Math.max(...values) : 0;
}

export function createModerationClassifier({
  db = supabase,
  decisionService = defaultDecisionService,
  logger = defaultLogger,
} = {}) {
  /**
   * The platform's already-computed verdict for this item, or the honest
   * absence of one.
   *
   * Returns `{ ok, row }` — `row: null` means "no verdict exists", which is a
   * successful read of an empty result. `{ ok: false }` means the read failed,
   * which is NOT the same thing and must never collapse into "clean".
   */
  async function readPlatformVerdict({ contentKind, contentId }) {
    const subjectType = SUBJECT_TYPE_FOR_KIND[String(contentKind)];
    if (!subjectType) return { ok: true, row: null, applicable: false };
    const { data, error } = await db
      .from("moderation_subject_state")
      .select("subject_type, subject_id, visibility_state, decision_state, reason_codes, confidence_scores, updated_at")
      .eq("subject_type", subjectType)
      .eq("subject_id", String(contentId))
      .maybeSingle();
    if (error) {
      logger.warn({ err: error, subjectType, contentId }, "Platform moderation verdict read failed");
      return { ok: false, row: null, applicable: true };
    }
    return { ok: true, row: data || null, applicable: true };
  }

  /**
   * Evaluate one resolved item.
   *
   * TEXT is evaluated in-process through the platform's own decision service,
   * so this phase does not grow a second policy. `platformFloorOnly: false`
   * is the normal path; the caller never chooses a policy.
   *
   * MEDIA is not evaluated here at all — it is looked up. An item with media
   * and no platform verdict is PENDING.
   */
  async function classify({ contentKind, item }) {
    const reasonCodes = new Set();
    let visibility = VISIBILITY_STATES.VISIBLE;
    let decision = DECISION_STATES.CLEAN;
    let confidence = 0;
    let textEvaluated = false;

    // ── Text ────────────────────────────────────────────────────────────────
    if (item?.text) {
      try {
        const result = await decisionService.evaluate({
          subject_type: SUBJECT_TYPE_FOR_KIND[String(contentKind)] || String(contentKind),
          subject_id: String(item.contentId),
          text_payload: String(item.text),
          media_payload: null,
          user_id: item.authorUserId ?? null,
          verse_subaccount_id: item.authorSubaccountId ?? null,
        });
        textEvaluated = true;
        for (const code of result?.reasonCodes || []) reasonCodes.add(String(code));
        confidence = Math.max(confidence, maxConfidence(result?.confidenceScores));
        if (result?.visibility && result.visibility !== VISIBILITY_STATES.VISIBLE) {
          visibility = result.visibility;
        }
        if (result?.decision && result.decision !== DECISION_STATES.CLEAN) {
          decision = result.decision;
        }
      } catch (error) {
        // The text classifier is in-process and should not fail. If it does,
        // the item is UNAVAILABLE — not clean, not flagged.
        logger.warn({ err: error, contentKind, contentId: item?.contentId },
          "Text classification threw");
        return {
          verdict: VERDICT.UNAVAILABLE,
          reason: "text_classifier_failed",
          reasonCodes: [],
          severity: SEVERITY.LOW,
        };
      }
    }

    // ── Media ───────────────────────────────────────────────────────────────
    let mediaReviewed = true;
    if (item?.hasMedia) {
      const platform = await readPlatformVerdict({
        contentKind,
        contentId: item.contentId,
      });
      if (!platform.ok) {
        return {
          verdict: VERDICT.UNAVAILABLE,
          reason: "platform_verdict_read_failed",
          reasonCodes: [],
          severity: SEVERITY.LOW,
        };
      }
      if (!platform.applicable) {
        // A resource's bytes have no platform subject type, so its media is
        // genuinely not reviewable by anything that exists today. Say so; do
        // not stall the cursor on something that can never arrive.
        mediaReviewed = false;
      } else if (!platform.row) {
        // The verdict has not been computed. THIS is the unreviewed case, and
        // it is the whole reason the cursor does not advance.
        return {
          verdict: VERDICT.PENDING,
          reason: "awaiting_media_review",
          reasonCodes: [],
          severity: SEVERITY.LOW,
        };
      } else {
        for (const code of platform.row.reason_codes || []) reasonCodes.add(String(code));
        confidence = Math.max(confidence, maxConfidence(platform.row.confidence_scores));
        if (platform.row.visibility_state !== VISIBILITY_STATES.VISIBLE) {
          visibility = platform.row.visibility_state;
        }
        if (platform.row.decision_state !== DECISION_STATES.CLEAN) {
          decision = platform.row.decision_state;
        }
      }
    }

    if (!textEvaluated && !item?.hasMedia) {
      // Nothing to look at. An empty item is not a violation.
      return { verdict: VERDICT.CLEAN, reason: "nothing_to_review", reasonCodes: [], severity: SEVERITY.LOW, mediaReviewed };
    }

    if (reasonCodes.size === 0 && visibility === VISIBILITY_STATES.VISIBLE
        && decision === DECISION_STATES.CLEAN) {
      return { verdict: VERDICT.CLEAN, reason: null, reasonCodes: [], severity: SEVERITY.LOW, mediaReviewed };
    }

    return {
      verdict: VERDICT.FLAGGED,
      reason: null,
      reasonCodes: [...reasonCodes].sort(),
      severity: severityFor({ visibility, decision, confidence }),
      platformVisibility: visibility,
      platformDecision: decision,
      confidence,
      mediaReviewed,
    };
  }

  /**
   * Is the media half of this classifier able to answer at all right now?
   *
   * A probe rather than a claim: it reads the platform verdict store. If that
   * read fails the service is UNAVAILABLE for media; if the store is reachable
   * the service is READY. There is no third source to be degraded by, so
   * `degraded` is reported by the runner when it saw pending items, not here.
   */
  async function probe() {
    const { error } = await db
      .from("moderation_subject_state")
      .select("subject_type", { head: true, count: "exact" })
      .limit(1);
    if (error) {
      logger.warn({ err: error }, "Moderation classifier probe failed");
      return { ok: false, reason: "verdict_store_unreachable" };
    }
    return { ok: true, reason: null };
  }

  return Object.freeze({ classify, probe, readPlatformVerdict });
}

export const moderationClassifier = createModerationClassifier();
export { CONTENT_KIND };
