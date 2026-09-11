// COMMAND PANEL V2 — Phase 5b. How a finding reaches the moderation queue.
//
// ─── THE SEPARATION THIS FILE EXISTS TO ENFORCE ────────────────────────────
//
// The tap grants NO write authority. A finding does not travel back through the
// outlet; it goes to `verse_moderation_reports` through
// `verseModerationService.createReport` — the same canonical writer a human
// reporter uses, with the same target validation, the same action row, the same
// `verse_audit_events` audit, and the same transition table afterwards.
//
// This module can therefore do exactly one thing: OPEN A REPORT. It cannot
// hide, remove, resolve, dismiss or restore anything, because it holds no
// function that does. `patchReport`, `moderateResource` and the moderation
// routes are not imported here and never will be — hiding and removing are what
// an owner or a moderator does, through the Command Panel's moderation section,
// with controls Phase 4 already built.
//
// ─── THE REPORTER IDENTITY, AS OF PHASE 5b.1 ───────────────────────────────
//
// 5b could not say "a machine filed this". `verse_moderation_reports.reporter_user_id`
// was `bigint NOT NULL` and `verse_moderation_actions.actor_user_id` likewise —
// the Verse plane had no representation for a non-human reporter, while the
// PLATFORM plane already did. So 5b filed under a CONFIGURED PLATFORM ACCOUNT
// (`RORA_MODERATION_SERVICE_ACTOR_USER_ID`) and, when that was unset, refused to
// file and stalled its own cursor — correct under the old constraint, and a bug
// the moment the constraint changed.
//
// `2026-08-20_moderation_plane_hardening.sql` removed the constraint. A finding
// now files as `reporter_type: 'service'` with `reporter_ref` naming the service
// and NO user id at all, and the database's shape CHECK refuses a service report
// that still carries a person's id. **THE WORKAROUND IS GONE**: there is no env
// var, no `actor_unconfigured`, and no path on which a finding stalls because
// nobody configured an account.

import { logger as defaultLogger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { createReport as defaultCreateReport } from "../services/verseModerationService.js";
import { REPORT_TARGET_FOR_KIND } from "./moderationContentResolver.js";
import { MODERATION_SERVICE_KEY } from "./moderationServiceDeclaration.js";

export const FILING_STATE = Object.freeze({
  FILED: "filed",
  DUPLICATE: "duplicate",
  FAILED: "failed",
});

// The reporter kind a bound service files under. `service` is one of the three
// values `verse_moderation_reports_reporter_type_check` admits, and the `ref` is
// the service's own key — the same opaque identifier the panel never branches on.
export const SERVICE_REPORTER_TYPE = "service";

// A finding's `reason` is stored in an 80-character column and is what the
// owner reads first in the queue. It names the policy, not the mechanism.
function reasonFor(reasonCodes) {
  const codes = Array.isArray(reasonCodes) ? reasonCodes.filter(Boolean) : [];
  if (codes.length === 0) return "automated_review";
  return codes.slice(0, 3).join(", ").slice(0, 80);
}

export function createModerationFindingWriter({
  db = supabase,
  createReport = defaultCreateReport,
  logger = defaultLogger,
  serviceKey = MODERATION_SERVICE_KEY,
} = {}) {
  /**
   * Has this service already filed an unresolved finding for this item?
   *
   * At-least-once delivery means the same item can be served twice — after a
   * crash, after a `resetTap`, or simply because an update event followed a
   * create. Filing a second report for content a moderator is already looking
   * at would turn a useful queue into noise, so this is a READ (never a write)
   * that scopes by the exact coordinate a finding is stored at.
   */
  async function hasOpenFinding({ verseId, targetType, contentId }) {
    const { data, error } = await db
      .from("verse_moderation_reports")
      .select("id, status")
      .eq("verse_id", Number(verseId))
      .eq("target_type", String(targetType))
      // Post, resource and message target ids all ride in `message_id`; the
      // table has no per-kind id column and `target_type` disambiguates.
      .eq("message_id", String(contentId))
      .in("status", ["open", "reviewing", "escalated"])
      .limit(1);
    if (error) return { ok: false, code: "finding_lookup_failed" };
    return { ok: true, exists: Array.isArray(data) && data.length > 0 };
  }

  /**
   * File one finding. Returns a named state; never throws.
   *
   * `reporterRole: "owner"` is passed because the resource branch of
   * `ensureTargetBelongsToVerse` gates on what the reporter can SEE, and a
   * platform reviewer must be able to see an owner-only resource. It is a
   * VISIBILITY argument to a read, not a grant of owner authority: the only
   * function reachable from here still opens a report.
   */
  async function fileFinding({ verseId, contentKind, contentId, verdict }) {
    const targetType = REPORT_TARGET_FOR_KIND[String(contentKind)];
    if (!targetType) return { state: FILING_STATE.FAILED, reason: "unknown_target_type" };

    const existing = await hasOpenFinding({ verseId, targetType, contentId });
    if (!existing.ok) return { state: FILING_STATE.FAILED, reason: existing.code };
    if (existing.exists) return { state: FILING_STATE.DUPLICATE, reason: null };

    try {
      const created = await createReport({
        verseId: Number(verseId),
        // No person is named. The database's shape CHECK refuses a `service`
        // report that carries a user id, so this is enforced rather than
        // promised.
        reporterUserId: null,
        reporterType: SERVICE_REPORTER_TYPE,
        reporterRef: String(serviceKey),
        reporterRole: "owner",
        body: {
          target_type: targetType,
          // PHASE 5b.1 — every object-carrying target now takes the id in
          // `message_id`; the canonical writer is what decides which column it
          // lands in, and since 5b.1 it accepts either field for every kind.
          // `post` keeps `post_id` as well, because that is the field the HTTP
          // schema names for it and the writer reads both.
          message_id: String(contentId),
          ...(targetType === "post" ? { post_id: String(contentId) } : {}),
          reason: reasonFor(verdict?.reasonCodes),
          details: [
            "Filed by the moderation pipeline.",
            verdict?.reasonCodes?.length ? `Reason codes: ${verdict.reasonCodes.join(", ")}` : null,
            verdict?.platformVisibility ? `Platform visibility: ${verdict.platformVisibility}` : null,
            verdict?.mediaReviewed === false ? "Attached media could not be reviewed." : null,
            "No content has been hidden or removed by this finding; an owner or moderator decides.",
          ].filter(Boolean).join(" "),
          severity: verdict?.severity || "low",
        },
        db,
      });
      if (!created?.ok) {
        logger.warn({ verseId, contentKind, contentId, code: created?.code, error: created?.error },
          "Moderation finding was refused by the canonical writer");
        return { state: FILING_STATE.FAILED, reason: created?.error || "create_report_refused" };
      }
      return { state: FILING_STATE.FILED, reportId: created.report?.id ?? null };
    } catch (error) {
      logger.error({ err: error, verseId, contentKind, contentId }, "Moderation finding filing threw");
      return { state: FILING_STATE.FAILED, reason: "file_finding_threw" };
    }
  }

  return Object.freeze({ fileFinding, hasOpenFinding });
}

export const moderationFindingWriter = createModerationFindingWriter();
