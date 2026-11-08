/**
 * Moderation Repository
 *
 * All reads/writes to moderation tables. Single data-access layer
 * for moderation_subject_state, content_reports, and moderation_policy_versions.
 *
 * Never called directly by routes — only by moderation services.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { latestAdmissions } from "../../roraArch/models/mediaAdmissionModel.js";
import {
  VISIBILITY_STATES,
  DECISION_STATES,
  REPORT_STATUSES,
} from "../shared/contracts.js";

export class ModerationStateUnavailableError extends Error {
  constructor(message = "Moderation visibility state is unavailable.", options = {}) {
    super(message, options);
    this.name = "ModerationStateUnavailableError";
    this.code = "moderation_state_unavailable";
    this.status = 503;
  }
}

// ─── Subject State ──────────────────────────────────────────────────

/**
 * Get moderation state for a subject. Returns null if no record exists.
 */
/**
 * The media-admission guards (DB migration 04) refuse, with their own
 * SQLSTATEs, any write that would make a subject with an open admission
 * visible (RMS01) or rewrite an admission record (RMS02). Surface them as
 * typed refusals instead of a bare 500; the caller routes the decision through
 * media_safety_human_decision_v1.
 */
export function mapAdmissionGuardError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  if (code === "RMS01" || message.includes("media_admission_release_required")) {
    return Object.assign(new Error("This item is held for media review; release it through the media decision path."),
      { status: 409, code: "media_admission_release_required", cause: error });
  }
  if (code === "RMS02" || message.includes("media_admission_write_forbidden")) {
    return Object.assign(new Error("Media admission records are written only by the database's decision paths."),
      { status: 409, code: "media_admission_write_forbidden", cause: error });
  }
  return error;
}

export async function getSubjectState(subjectType, subjectId) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .maybeSingle();

  if (error) throw new ModerationStateUnavailableError(undefined, { cause: error });
  return data;
}

/**
 * Batch-get moderation states for multiple subjects of the same type.
 * Returns a Map of subjectId -> state row.
 */
export async function getSubjectStatesBatch(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Map();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) throw new ModerationStateUnavailableError(undefined, { cause: error });

  const map = new Map();
  for (const row of data || []) {
    map.set(row.subject_id, row);
  }
  return map;
}

// PS-FUNC-API-122: a Verse post or Showcase/Reader work that becomes `removed` (an automated decision, an async media
// review or a moderator) is shown to its Verse's owner in Verse Logs, generically and at most once per post.
// Fire-and-forget: the moderation write never waits on, or fails because of, the owner log.
function noteRemovedPost(subjectType, subjectId, visibilityState) {
  if (subjectType !== "post" || visibilityState !== VISIBILITY_STATES.REMOVED) return;
  import("../../verseArch/services/versePostOutcomeLog.js")
    .then(({ noteVersePostRemoved }) => noteVersePostRemoved(subjectId))
    .catch((err) => logger.warn({ err, context: "moderation.verseLog" }, "Removal could not be noted in Verse Logs"));
}

/**
 * Upsert a moderation subject state record.
 * Creates if not exists, updates if exists.
 */
export async function upsertSubjectState({
  subjectType,
  subjectId,
  originArchitecture,
  verseType = null,
  ownerUserId,
  ownerSubaccountId = null,
  visibilityState = VISIBILITY_STATES.VISIBLE,
  decisionState = DECISION_STATES.CLEAN,
  reasonCodes = [],
  confidenceScores = {},
  policyVersion = null,
  actionedBy = null,
  metadata = {},
  automatic = false,
}) {
  const row = {
    subject_type: subjectType,
    subject_id: String(subjectId),
    origin_architecture: originArchitecture,
    verse_type: verseType,
    owner_user_id: ownerUserId,
    owner_subaccount_id: ownerSubaccountId,
    visibility_state: visibilityState,
    decision_state: decisionState,
    reason_codes: reasonCodes,
    confidence_scores: confidenceScores,
    policy_version: policyVersion,
    actioned_by: actionedBy,
    metadata,
    updated_at: new Date().toISOString(),
  };

  let result;
  if (automatic) {
    const current = await getSubjectState(subjectType, subjectId);
    if (current) {
      if (current.actioned_by || current.visibility_state !== VISIBILITY_STATES.VISIBLE
          || ![DECISION_STATES.CLEAN, DECISION_STATES.FLAGGED].includes(current.decision_state)) return null;
      result = await supabase.from("moderation_subject_state").update(row)
        .eq("subject_type", subjectType).eq("subject_id", String(subjectId))
        .eq("updated_at", current.updated_at).is("actioned_by", null)
        .eq("visibility_state", VISIBILITY_STATES.VISIBLE)
        .in("decision_state", [DECISION_STATES.CLEAN, DECISION_STATES.FLAGGED])
        .select().maybeSingle();
    } else {
      // A trigger or human can insert between the read and write. Never replace it.
      result = await supabase.from("moderation_subject_state")
        .upsert(row, { onConflict: "subject_type,subject_id", ignoreDuplicates: true })
        .select().maybeSingle();
    }
  } else {
    result = await supabase.from("moderation_subject_state")
      .upsert(row, { onConflict: "subject_type,subject_id" }).select().single();
  }
  const { data, error } = result;

  if (error) throw mapAdmissionGuardError(error);
  if (!data) return null;
  noteRemovedPost(subjectType, subjectId, data.visibility_state);

  // Tell the owner their content was actioned.
  //
  // Only the privilege PORTAL notified anyone before this — the automated path
  // that runs on posts, comments, DMs and Verse content told nobody at all, so
  // content could be hidden and its author never learn why. 118 actions had
  // been taken platform-wide with zero notices delivered.
  //
  // Fire-and-forget: this is the moderation write path, and a notice that
  // cannot be delivered must never fail the action itself. `visible` is skipped
  // — a clean evaluation is not news — and the idempotency key includes the
  // state so a re-evaluation landing on the SAME verdict does not notify twice.
  if (ownerUserId && visibilityState && visibilityState !== VISIBILITY_STATES.VISIBLE) {
    import("../../roraArch/services/inboxService.js")
      .then(({ emitModerationNotice }) => emitModerationNotice({
        userId: ownerUserId,
        subjectType,
        subjectId,
        notificationType: visibilityState,
        idempotencyKey: `mod_notice_${subjectType}_${subjectId}_${visibilityState}`,
      }))
      .catch((err) => logger.warn(
        { err, subjectType, subjectId, context: "moderation.notice" },
        "Moderation applied but the owner could not be notified",
      ));
  }

  return data;
}

/**
 * Update visibility and decision state for a subject.
 * Used by moderation actions (clear, soft_hide, quarantine, remove, restore).
 */
export async function updateSubjectState(subjectType, subjectId, updates) {
  if (subjectType === "post" && updates?.visibility_state === VISIBILITY_STATES.VISIBLE) {
    throw Object.assign(new Error("Post approval requires the reviewed decision transaction"), { status: 428, code: "review_precondition_required" });
  }
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .select()
    .single();

  if (error) throw mapAdmissionGuardError(error);
  noteRemovedPost(subjectType, subjectId, data?.visibility_state);
  return data;
}

/** Automated callbacks cannot replace a decision made after their state read. */
export async function updateAutomatedSubjectState(subjectType, subjectId, current, updates) {
  if (!current?.updated_at || current.actioned_by
      || [VISIBILITY_STATES.REMOVED, VISIBILITY_STATES.QUARANTINED].includes(current.visibility_state)
      || current.decision_state === DECISION_STATES.ACTIONED) return null;
  const { data, error } = await supabase.from("moderation_subject_state")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("subject_type", subjectType).eq("subject_id", String(subjectId))
    .eq("updated_at", current.updated_at).is("actioned_by", null)
    .select().maybeSingle();
  if (error) throw mapAdmissionGuardError(error);
  if (data) noteRemovedPost(subjectType, subjectId, data.visibility_state);
  return data;
}

/**
 * Restore a subject with actor-aware ownership enforcement.
 *
 * Scope rules:
 * - Root: can restore any decision
 * - Admin: can restore decisions made by Mods or by the system;
 *          cannot restore decisions made by other Admins or Root
 * - Mod: can only restore their own decisions
 *
 * @param {string} subjectType
 * @param {string} subjectId
 * @param {{ actorAccountId: string, actorTier: 'mod'|'admin'|'root' }} actorContext
 * @returns {Promise<{ prev: object, updated: object, restoredOwnDecision: boolean }>}
 */
export async function restoreSubject(subjectType, subjectId, actorContext, { apply = null } = {}) {
  if (subjectType === "post") {
    throw Object.assign(new Error("Post restores require the reviewed decision transaction"), { status: 428, code: "review_precondition_required" });
  }
  const prev = await getSubjectState(subjectType, subjectId);
  if (!prev) {
    throw Object.assign(new Error("Subject not found"), { status: 404 });
  }

  const { actorAccountId, actorTier } = actorContext;
  const restoredOwnDecision = prev.actioned_by === actorAccountId;

  if (actorTier === "root") {
    // Root can restore anything — no ownership check
  } else if (actorTier === "admin") {
    // Admin can restore Mod or system decisions
    // Admin cannot restore decisions made by other Admins or Root
    if (prev.actioned_by && prev.actioned_by !== actorAccountId) {
      const actionedByTier = await lookupAccountTier(prev.actioned_by);
      if (actionedByTier === "admin" || actionedByTier === "root") {
        throw Object.assign(
          new Error("Admins cannot restore decisions made by Admin or Root tier"),
          { status: 403 }
        );
      }
    }
  } else if (actorTier === "mod") {
    // Mod can only restore their own decisions
    if (!restoredOwnDecision) {
      throw Object.assign(
        new Error("Mods can only restore their own decisions"),
        { status: 403 }
      );
    }
  } else {
    throw Object.assign(new Error("Unknown actor tier"), { status: 403 });
  }

  // `apply` lets a caller route the write elsewhere after the scope check —
  // an admission-held subject is restored only through the database's
  // human-decision/release path (media safety contract §3.4).
  const updated = typeof apply === "function"
    ? await apply(prev)
    : await updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
      actioned_by: actorAccountId,
    });

  return { prev, updated, restoredOwnDecision };
}

/**
 * Look up the tier of a privileged account by ID.
 * Returns null for system actions or unknown accounts.
 */
async function lookupAccountTier(accountId) {
  try {
    const { data, error } = await supabase
      .from("privileged_accounts")
      .select("tier")
      .eq("id", accountId)
      .maybeSingle();

    if (error) {
      logger.error({ err: error, accountId }, "Failed to look up account tier for restore scope check");
      return null;
    }
    return data?.tier || null;
  } catch (err) {
    logger.error({ err, accountId }, "Failed to look up account tier for restore scope check");
    return null;
  }
}

/**
 * List subjects by decision state (for review queue).
 */
/**
 * R3 / F-15 — QUEUE FILTERING AND SORTING, OVER THE WHOLE DATASET.
 *
 * `origin` and `reasonCode` used to be applied in the browser to the fifty rows
 * already loaded, while `subjectType` went to the server: selecting
 * "Origin: Verse" filtered one page and then reported "3 items loaded", which
 * an operator reasonably reads as "three verse items in the queue".
 *
 * Both are server predicates now, applied BEFORE pagination, and the result
 * carries a real `total` from the same filtered query so the count and the
 * pager describe the same set.
 *
 * ─── SORTING, AND WHAT IS HONESTLY NOT SUPPORTED ───────────────────────────
 *
 * Time sorts are server-side with `id` as a deterministic tie-breaker, so two
 * rows written in the same millisecond cannot swap places between pages.
 *
 * Confidence sorts are NOT: the value an operator sorts by is the highest
 * score inside the `confidence_scores` jsonb, and ordering by that needs a
 * computed column PostgREST can index. `scripts/sql/PREPARED_2026-09-06_queue_top_confidence.sql`
 * prepares one and is deliberately unapplied. Until it is, the caller is told
 * `sortScope: "page"` so the UI can say the sort covers the loaded page rather
 * than implying it covers the queue.
 *
 * @returns {{ items: object[], total: number|null, hasMore: boolean, sortScope: "dataset"|"page" }}
 */
const QUEUE_SORTS = {
  "time-desc": { column: "updated_at", ascending: false },
  "time-asc": { column: "updated_at", ascending: true },
};

export async function listByDecisionState(
  decisionState,
  {
    limit = 50, offset = 0, subjectType = null, verseType = null, assignedTo = null,
    origin = null, reasonCode = null, sort = "time-desc",
  } = {}
) {
  const order = QUEUE_SORTS[sort] || QUEUE_SORTS["time-desc"];

  let query = supabase
    .from("moderation_subject_state")
    .select("*", { count: "exact" })
    .eq("decision_state", decisionState)
    .order(order.column, { ascending: order.ascending })
    // Without a tie-breaker two rows sharing a timestamp can appear on two
    // pages or on neither, which is exactly the failure pagination hides.
    .order("id", { ascending: order.ascending })
    .range(offset, offset + limit - 1);

  if (subjectType) query = query.eq("subject_type", subjectType);
  if (verseType) query = query.eq("verse_type", verseType);
  if (assignedTo) query = query.eq("assigned_to", assignedTo);
  if (origin) query = query.eq("origin_architecture", origin);
  // `reason_codes` is an array column; `contains` matches a row holding the
  // code among others rather than a row whose codes are exactly [code].
  if (reasonCode) query = query.contains("reason_codes", [reasonCode]);

  const { data, error, count } = await query;
  if (error) throw error;

  const items = data || [];
  return {
    items,
    total: typeof count === "number" ? count : null,
    hasMore: typeof count === "number" ? offset + items.length < count : items.length === limit,
    sortScope: QUEUE_SORTS[sort] ? "dataset" : "page",
  };
}

/**
 * List subjects by visibility state (for moderation dashboard).
 */
export async function listByVisibilityState(
  visibilityState,
  { limit = 50, offset = 0 } = {}
) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("visibility_state", visibilityState)
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return data || [];
}

/**
 * Count subjects by decision state (for dashboard stats).
 */
export async function countByDecisionState(decisionState) {
  const { count, error } = await supabase
    .from("moderation_subject_state")
    .select("*", { count: "exact", head: true })
    .eq("decision_state", decisionState);

  if (error) throw error;
  return count || 0;
}

/**
 * Get moderation state for the read filter — returns IDs that are NOT visible.
 * Optimized for batch filtering: returns Set of subject_ids that should be hidden.
 */
export async function getNonVisibleSubjectIds(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Set();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("subject_id, visibility_state")
    .eq("subject_type", subjectType)
    .in("subject_id", ids)
    .neq("visibility_state", VISIBILITY_STATES.VISIBLE);

  if (error) {
    logger.error({ err: error, context: 'getNonVisibleSubjectIds' }, 'Failed to query non-visible subject IDs');
    throw new ModerationStateUnavailableError(undefined, { cause: error });
  }

  return new Set((data || []).map((r) => r.subject_id));
}

/**
 * Get detailed moderation states for the read filter.
 * Returns Map of subjectId -> { visibility_state, decision_state, reason_codes }.
 */
export async function getSubjectModerationMap(subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Map();

  const ids = subjectIds.map(String);
  // The read filter derives owner admission/review status from this marker
  // and its decision actor/timestamps. Omitting them turns automatic checks
  // into a generic review notice even though the database stored the state.
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("subject_id, visibility_state, decision_state, reason_codes, owner_user_id, metadata, actioned_by, created_at, updated_at")
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) {
    logger.error({ err: error, context: 'getSubjectModerationMap' }, 'Failed to query subject moderation map');
    throw new ModerationStateUnavailableError(undefined, { cause: error });
  }

  const map = new Map();
  for (const row of data || []) {
    map.set(row.subject_id, row);
  }
  return map;
}

/** Current ledger rows matching the moderation marker, never another revision. */
export async function getMatchingMediaAdmissions(subjectType, states) {
  const eligible = [...states].filter(([, state]) =>
    state.metadata?.admission?.admissionId && state.metadata?.admission?.revision);
  const matched = new Map();
  if (!eligible.length) return matched;
  let rows;
  try {
    rows = await latestAdmissions(subjectType, eligible.map(([id]) => id));
  } catch (error) {
    logger.error({ err: error, context: "getMatchingMediaAdmissions" }, "Owner admission status is unavailable");
    return matched; // Withhold status; never fall back to a stale checking marker.
  }
  for (const [id, state] of eligible) {
    const row = rows.get(id);
    const marker = state.metadata.admission;
    if (row && row.subject_type === subjectType && String(row.subject_id) === id
      && row.id === marker.admissionId && row.revision === marker.revision
      && Number(row.owner_user_id) === Number(state.owner_user_id)) matched.set(id, row);
  }
  return matched;
}

// ─── Content Reports ────────────────────────────────────────────────

/**
 * Create a content report.
 */
export async function createReport({
  reporterUserId,
  reporterSubaccountId = null,
  subjectType,
  subjectId,
  originArchitecture,
  verseType = null,
  reasonCode,
  details = null,
}) {
  const { data, error } = await supabase
    .from("content_reports")
    .insert({
      reporter_user_id: reporterUserId,
      reporter_subaccount_id: reporterSubaccountId,
      subject_type: subjectType,
      subject_id: String(subjectId),
      origin_architecture: originArchitecture,
      verse_type: verseType,
      reason_code: reasonCode,
      details,
    })
    .select()
    .single();

  if (error) {
    // The release's unique index serializes simultaneous reports. Confirm the
    // exact reporter/target before mapping a unique violation to a duplicate.
    if (error.code === "23505" && await hasUserReported(reporterUserId, subjectType, subjectId)) {
      throw Object.assign(new Error("You have already reported this content"), { status: 409, code: "report_duplicate" });
    }
    // A reason the code offers but the table's CHECK does not yet accept is a
    // release-order defect (MAIN-B5: migrate before deploy), not the member's.
    if (error.code === "23514") {
      logger.error({ err: error, reasonCode, context: "moderation.createReport" }, "Report reason rejected by content_reports CHECK");
      throw Object.assign(new Error("Unable to file this report right now"), { status: 503, code: "report_unavailable" });
    }
    throw error;
  }
  return data;
}

/**
 * Check if a user has already reported a specific subject.
 */
export async function hasUserReported(reporterUserId, subjectType, subjectId) {
  const { count, error } = await supabase
    .from("content_reports")
    .select("*", { count: "exact", head: true })
    .eq("reporter_user_id", reporterUserId)
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId));

  if (error) throw error;
  return (count || 0) > 0;
}

/**
 * Count open reports for a subject (for threshold checks).
 */
export async function countOpenReportsForSubject(subjectType, subjectId) {
  const { count, error } = await supabase
    .from("content_reports")
    .select("*", { count: "exact", head: true })
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .in("status", [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW, REPORT_STATUSES.ESCALATED]);

  if (error) throw error;
  return count || 0;
}

/**
 * List reports (for review queue).
 */
/**
 * R3 / F-18 — REPORTS, FILTERED AND COUNTED IN ONE PLACE.
 *
 * The screen showed two different counts of the same set: `table-meta` printed
 * the length AFTER a browser-side reason/subject filter, `Paginator` printed
 * the length BEFORE it. Both were labelled "reports". Reason and subject type
 * are server predicates now, applied before pagination, and the count comes
 * from the same query — so there is one number and it describes one set.
 *
 * @returns {{ reports: object[], total: number|null }} `total` is `null`, not 0,
 *   when the store did not supply a count.
 */
export async function listReports({
  status = null,
  limit = 50,
  offset = 0,
  subjectType = null,
  reasonCode = null,
  // MAIN-B5 C5-6.7: CSAM reports are listed apart from ordinary ones.
  onlyReasonCodes = null,
  excludeReasonCodes = null,
} = {}) {
  let query = supabase
    .from("content_reports")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    // A total order, so a row cannot slip between pages when two reports share
    // a creation timestamp.
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq("status", status);
  if (subjectType) query = query.eq("subject_type", subjectType);
  if (reasonCode) query = query.eq("reason_code", reasonCode);
  if (Array.isArray(onlyReasonCodes)) query = query.in("reason_code", onlyReasonCodes);
  if (Array.isArray(excludeReasonCodes) && excludeReasonCodes.length) {
    query = query.not("reason_code", "in", `(${excludeReasonCodes.join(",")})`);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return { reports: data || [], total: typeof count === "number" ? count : null };
}

/**
 * Get a single report by ID.
 */
export async function getReport(reportId) {
  const { data, error } = await supabase
    .from("content_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Update report status.
 */
export async function updateReportStatus(reportId, { status, resolvedBy = null }) {
  const updates = { status };
  if (resolvedBy) {
    updates.resolved_by = resolvedBy;
    updates.resolved_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("content_reports")
    .update(updates)
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

const UNDECIDED_REPORT_STATUSES = [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW, REPORT_STATUSES.ESCALATED];

/**
 * MAIN-B5 C5-6.3: record a moderator's decision on reports that are still
 * undecided. Guarded on the undecided statuses, so a report another moderator
 * already decided is never rewritten. With `reportId`, only that report; with
 * `allForSubject`, every undecided report on the same subject (a removal
 * answers all of them). Returns the rows actually changed.
 */
export async function decideReports({ reportId = null, subjectType, subjectId, status, resolvedBy, allForSubject = false,
  excludeReasonCodes = null }) {
  let query = supabase
    .from("content_reports")
    .update({ status, resolved_by: resolvedBy, resolved_at: new Date().toISOString() })
    .in("status", UNDECIDED_REPORT_STATUSES);
  query = allForSubject
    ? query.eq("subject_type", subjectType).eq("subject_id", String(subjectId))
    : query.eq("id", reportId);
  // MAIN-B5 R6: an ordinary removal never closes a CSAM report.
  if (Array.isArray(excludeReasonCodes) && excludeReasonCodes.length) {
    query = query.not("reason_code", "in", `(${excludeReasonCodes.join(",")})`);
  }
  const { data, error } = await query.select();
  if (error) throw error;
  return data || [];
}

/**
 * MAIN-B5 C5-6.3 (R2): give back a decision claim whose effect failed. Only
 * the claimer's own claim, still in the claimed status, is reverted to the
 * report's previous undecided status.
 */
export async function releaseReportClaim({ reportId, previousStatus, claimedStatus, claimedBy }) {
  const { data, error } = await supabase
    .from("content_reports")
    .update({ status: previousStatus, resolved_by: null, resolved_at: null })
    .eq("id", reportId)
    .eq("status", claimedStatus)
    .eq("resolved_by", claimedBy)
    .select();
  if (error) throw error;
  return data || [];
}

/**
 * MAIN-B5 R6 (iMac review of f7b06040): a subject's UNDECIDED reports with
 * the given reason codes, oldest first. Status and reason are filtered in the
 * query BEFORE the limit, so no amount of other report history hides one.
 */
export async function listUndecidedReportsForSubject(subjectType, subjectId, { reasonCodes = null, limit = 50 } = {}) {
  let query = supabase
    .from("content_reports")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .in("status", UNDECIDED_REPORT_STATUSES);
  if (Array.isArray(reasonCodes)) query = query.in("reason_code", reasonCodes);
  const { data, error } = await query
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export function isUndecidedReport(report) {
  return UNDECIDED_REPORT_STATUSES.includes(report?.status);
}

/**
 * List reports for a specific subject.
 */
export async function listReportsForSubject(subjectType, subjectId, { limit = 50 } = {}) {
  const { data, error } = await supabase
    .from("content_reports")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

/**
 * Batch check which subjects have been reported by a specific user.
 * Returns Set of subject_ids that this user has already reported.
 */
export async function getUserReportedSubjectIds(reporterUserId, subjectType, subjectIds) {
  if (!subjectIds || subjectIds.length === 0) return new Set();

  const ids = subjectIds.map(String);
  const { data, error } = await supabase
    .from("content_reports")
    .select("subject_id")
    .eq("reporter_user_id", reporterUserId)
    .eq("subject_type", subjectType)
    .in("subject_id", ids);

  if (error) {
    logger.error({ err: error, context: 'getUserReportedSubjectIds' }, 'Failed to query user reported subject IDs');
    return new Set();
  }

  return new Set((data || []).map((r) => r.subject_id));
}

// ─── Policy Versions ────────────────────────────────────────────────

/**
 * Get the currently active policy version.
 */
export async function getActivePolicy() {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Create a new policy version (Root only).
 */
export async function createPolicyVersion({ version, policyConfig, createdBy }) {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .insert({
      version,
      policy_config: policyConfig,
      created_by: createdBy,
      is_active: false,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Activate a policy version (deactivates others automatically via unique index).
 */
export async function activatePolicyVersion(policyId) {
  // Deactivate current
  await supabase
    .from("moderation_policy_versions")
    .update({ is_active: false })
    .eq("is_active", true);

  // Activate target
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .update({ is_active: true, activated_at: new Date().toISOString() })
    .eq("id", policyId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * List all policy versions.
 */
export async function listPolicyVersions({ limit = 20 } = {}) {
  const { data, error } = await supabase
    .from("moderation_policy_versions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

// ─── Platform Emergency State ───────────────────────────────────────

/**
 * Get current platform emergency state.
 */
export async function getEmergencyState() {
  const { data, error } = await supabase
    .from("platform_emergency_state")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Update platform emergency state.
 */
export async function updateEmergencyState({ state, activatedBy = null, message = null }) {
  const updates = {
    state,
    updated_at: new Date().toISOString(),
  };
  if (state !== "normal") {
    updates.activated_by = activatedBy;
    updates.activated_at = new Date().toISOString();
    updates.message = message;
  } else {
    updates.activated_by = null;
    updates.activated_at = null;
    updates.message = null;
  }

  const { data, error } = await supabase
    .from("platform_emergency_state")
    .update(updates)
    .eq("id", 1)
    .select()
    .single();

  if (error) throw error;
  return data;
}
