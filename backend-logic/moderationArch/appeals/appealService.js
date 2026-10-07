import { admissionMarkerOf, decideHeldAdmission, HUMAN_DECISIONS } from "../mediaSafety/humanAdmissionDecision.js";
import { getPostReviewSnapshot, decideReviewedPost } from "../privilege/reviewedPostService.js";
/**
 * Appeal Service (V2)
 *
 * Handles content removal appeals from users.
 * Mods can view and escalate. Admins can action (uphold/overturn).
 * Root can override any appeal outcome.
 *
 * Validation:
 * - One pending appeal per subject per user (DB unique index enforces)
 * - Subject must be in soft_hidden, quarantined, or removed state
 * - 24-hour cooling-off period after the moderation decision
 */

import { supabase } from "../../shared/db.js";
import * as repository from "../moderation/repository.js";
import { recordPrivilegedEvent } from "../shared/audit.js";
import {
  APPEAL_STATUSES,
  APPEAL_EVENT_TYPES,
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
} from "../shared/contracts.js";
import { fetchAndNormalize } from "../moderation/subjectNormalizer.js";
import { logger } from "../../shared/logger.js";

const APPEALABLE_STATES = new Set([
  VISIBILITY_STATES.SOFT_HIDDEN,
  VISIBILITY_STATES.QUARANTINED,
  VISIBILITY_STATES.REMOVED,
]);

const COOLING_OFF_MS = 24 * 60 * 60 * 1000; // 24 hours

// ─── Submit (public) ────────────────────────────────────────────────

export async function submitAppeal({
  appellantUserId,
  appellantSubaccountId = null,
  subjectType,
  subjectId,
  appellantStatement,
}) {
  if (!subjectType || !subjectId || !appellantStatement) {
    throw Object.assign(new Error("Missing required fields"), { status: 400 });
  }

  // Check subject exists and is in appealable state
  const modState = await repository.getSubjectState(subjectType, subjectId);
  if (!modState) {
    throw Object.assign(new Error("Content not found"), { status: 404 });
  }

  if (!APPEALABLE_STATES.has(modState.visibility_state)) {
    throw Object.assign(new Error("Content is not in an appealable state"), { status: 400 });
  }

  // Verify the appellant owns the content
  if (modState.owner_user_id !== appellantUserId) {
    throw Object.assign(new Error("You can only appeal your own content"), { status: 403 });
  }

  // Cooling-off period: 24 hours since last state change
  const lastUpdate = new Date(modState.updated_at).getTime();
  if (Date.now() - lastUpdate < COOLING_OFF_MS) {
    throw Object.assign(new Error("Appeal cannot be submitted yet — 24-hour cooling-off period"), { status: 400 });
  }

  // Insert (unique index prevents duplicate pending appeals)
  const { data: appeal, error } = await supabase
    .from("appeal_submissions")
    .insert({
      appellant_user_id: appellantUserId,
      appellant_subaccount_id: appellantSubaccountId,
      subject_type: subjectType,
      subject_id: String(subjectId),
      original_decision: modState.visibility_state,
      original_reason_codes: modState.reason_codes || [],
      appellant_statement: appellantStatement,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw Object.assign(new Error("Appeal already submitted for this content"), { status: 409 });
    }
    throw error;
  }

  await insertEvent(appeal.id, APPEAL_EVENT_TYPES.SUBMITTED, null, null);

  return appeal;
}

// ─── List ───────────────────────────────────────────────────────────

export async function getAppealList({ status, limit = 50, offset = 0 } = {}) {
  let query = supabase
    .from("appeal_submissions")
    .select("*")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// ─── Detail ─────────────────────────────────────────────────────────

export async function getAppealDetail(appealId) {
  const { data: appeal, error } = await supabase
    .from("appeal_submissions")
    .select("*")
    .eq("id", appealId)
    .maybeSingle();

  if (error) throw error;
  if (!appeal) throw Object.assign(new Error("Appeal not found"), { status: 404 });

  const snapshot = appeal.subject_type === "post" ? await getPostReviewSnapshot(appeal.subject_id) : null;
  const [contentDetail, currentModState, eventsResult] = await Promise.all([
    snapshot ? snapshot.rawContent : fetchAndNormalize(appeal.subject_type, appeal.subject_id).catch((err) => {
      logger.error({ err, context: "appealService.getAppealDetail", appealId }, "Failed to normalize appealed content");
      return null;
    }),
    snapshot ? snapshot.modState : repository.getSubjectState(appeal.subject_type, appeal.subject_id),
    supabase.from("appeal_events").select("*").eq("appeal_id", appealId).order("created_at", { ascending: true }),
  ]);

  return {
    appeal,
    contentDetail,
    currentModerationState: currentModState,
    ...(snapshot ? { reviewVersion: snapshot.reviewVersion } : {}),
    events: eventsResult.data || [],
  };
}

// ─── Uphold ─────────────────────────────────────────────────────────

export async function upholdAppeal(appealId, notes, callerAccount) {
  const appeal = await getAppeal(appealId);
  if (!appeal) throw Object.assign(new Error("Appeal not found"), { status: 404 });

  const { data: updated, error } = await supabase
    .from("appeal_submissions")
    .update({
      status: APPEAL_STATUSES.UPHELD,
      reviewed_by: callerAccount.id,
      review_notes: notes,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", appealId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(appealId, APPEAL_EVENT_TYPES.UPHELD, callerAccount.id, notes);

  return updated;
}

// ─── Overturn ───────────────────────────────────────────────────────

export async function overturnAppeal(appealId, notes, callerAccount, reviewContext = {}) {
  const appeal = await getAppeal(appealId);
  if (!appeal) throw Object.assign(new Error("Appeal not found"), { status: 404 });

  if (appeal.subject_type === "post") {
    const { onReviewedDecision, restricted: _restricted, ...decisionContext } = reviewContext;
    const result = await decideReviewedPost({ postId: appeal.subject_id, action: "overturn", appealId,
      actor: callerAccount, note: notes, ...decisionContext });
    onReviewedDecision?.(result);
    return result.appeal;
  }

  // Restore the content via repository-enforced scope check. An
  // admission-held subject becomes visible only through the database's
  // human-decision/release path (media safety contract §3.4); its event is
  // written in that transaction.
  let viaAdmission = false;
  const { prev } = await repository.restoreSubject(
    appeal.subject_type,
    appeal.subject_id,
    { actorAccountId: callerAccount.id, actorTier: callerAccount.tier },
    {
      apply: async (current) => {
        const marker = admissionMarkerOf(current);
        if (!marker) {
          return repository.updateSubjectState(appeal.subject_type, appeal.subject_id, {
            visibility_state: VISIBILITY_STATES.VISIBLE,
            decision_state: DECISION_STATES.CLEAN,
            actioned_by: callerAccount.id,
          });
        }
        const decision = await decideHeldAdmission({
          marker, decision: HUMAN_DECISIONS.CLEAR, actor: callerAccount,
          sessionId: reviewContext.sessionId || null, ipAddress: reviewContext.ipAddress || null,
          note: `Appeal overturned: ${notes || ""}`,
          // The router's guard already required a safety operator for a
          // restricted subject; the database re-checks the tier.
          restricted: reviewContext.restricted === true,
        });
        viaAdmission = true;
        return decision.subjectState || repository.getSubjectState(appeal.subject_type, appeal.subject_id);
      },
    },
  );

  if (prev && !viaAdmission) {
    recordPrivilegedEvent({
      subjectType: appeal.subject_type,
      subjectId: appeal.subject_id,
      eventType: MOD_EVENT_TYPES.RESTORED,
      actor: callerAccount,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.VISIBLE, decision: DECISION_STATES.CLEAN },
      ipAddress: null,
      notes: `Appeal overturned: ${notes}`,
    }).catch((err) => {
      logger.error({ err, context: "appealService.overturnAppeal", appealId }, "Failed to record privileged restore event");
    });
  }

  const { data: updated, error } = await supabase
    .from("appeal_submissions")
    .update({
      status: APPEAL_STATUSES.OVERTURNED,
      reviewed_by: callerAccount.id,
      review_notes: notes,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", appealId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(appealId, APPEAL_EVENT_TYPES.OVERTURNED, callerAccount.id, notes);

  return updated;
}

// ─── Escalate ───────────────────────────────────────────────────────

export async function escalateAppeal(appealId, callerAccount) {
  const appeal = await getAppeal(appealId);
  if (!appeal) throw Object.assign(new Error("Appeal not found"), { status: 404 });

  const { data: updated, error } = await supabase
    .from("appeal_submissions")
    .update({
      status: APPEAL_STATUSES.ESCALATED,
      updated_at: new Date().toISOString(),
    })
    .eq("id", appealId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(appealId, APPEAL_EVENT_TYPES.ESCALATED, callerAccount.id, null);

  return updated;
}

// ─── Count (for stats) ─────────────────────────────────────────────

export async function countOpen() {
  const { count, error } = await supabase
    .from("appeal_submissions")
    .select("*", { count: "exact", head: true })
    .in("status", [APPEAL_STATUSES.OPEN, APPEAL_STATUSES.UNDER_REVIEW, APPEAL_STATUSES.ESCALATED]);

  if (error) return 0;
  return count || 0;
}

// ─── For transparency report ───────────────────────────────────────

export async function getAppealStats(from, to) {
  const base = supabase.from("appeal_submissions").select("*", { count: "exact", head: true });
  const range = (q) => q.gte("created_at", from).lte("created_at", to);

  const [total, upheld, overturned, pending] = await Promise.all([
    range(supabase.from("appeal_submissions").select("*", { count: "exact", head: true })),
    range(supabase.from("appeal_submissions").select("*", { count: "exact", head: true }).eq("status", APPEAL_STATUSES.UPHELD)),
    range(supabase.from("appeal_submissions").select("*", { count: "exact", head: true }).eq("status", APPEAL_STATUSES.OVERTURNED)),
    range(supabase.from("appeal_submissions").select("*", { count: "exact", head: true }).in("status", [APPEAL_STATUSES.OPEN, APPEAL_STATUSES.UNDER_REVIEW, APPEAL_STATUSES.ESCALATED])),
  ]);

  const totalCount = total.count || 0;
  const upheldCount = upheld.count || 0;
  const overturnedCount = overturned.count || 0;
  const pendingCount = pending.count || 0;

  return {
    total_received: totalCount,
    upheld: upheldCount,
    overturned: overturnedCount,
    pending: pendingCount,
    overturn_rate: totalCount > 0 ? +(overturnedCount / totalCount).toFixed(4) : 0,
  };
}

// ─── Internal ───────────────────────────────────────────────────────

async function getAppeal(appealId) {
  const { data, error } = await supabase
    .from("appeal_submissions")
    .select("*")
    .eq("id", appealId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function insertEvent(appealId, eventType, actorAccountId, notes) {
  await supabase
    .from("appeal_events")
    .insert({
      appeal_id: appealId,
      event_type: eventType,
      actor_account_id: actorAccountId,
      notes,
    })
    .catch((err) => {
      logger.error({ err, context: "appealService.insertEvent", appealId, eventType }, "Failed to insert appeal event");
    });
}
