/**
 * Feedback Service (V2)
 *
 * Handles user feedback submission and Admin review workflow.
 * Admin+ can read, respond, assign, and close feedback.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  FEEDBACK_CATEGORIES,
  ALL_FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
} from "../shared/contracts.js";

// ─── Submit (public) ────────────────────────────────────────────────

export async function submitFeedback({
  reporterUserId,
  category,
  subject,
  body,
  verseType = null,
  originArchitecture = null,
  // Track A / A2c. Defaulted, so the second caller of this function
  // (`accountLifecycleService.recordLifecycleFeedback`) is unaffected.
  verseId = null,
  recipeKey = null,
  recipeInstanceId = null,
}) {
  if (!category || !subject || !body) {
    throw Object.assign(new Error("Missing required fields: category, subject, body"), { status: 400 });
  }
  if (!ALL_FEEDBACK_CATEGORIES.includes(category)) {
    throw Object.assign(new Error("Invalid feedback category"), { status: 400 });
  }

  const { data: feedback, error } = await supabase
    .from("feedback_submissions")
    .insert({
      reporter_user_id: reporterUserId,
      category,
      subject,
      body,
      verse_type: verseType,
      origin_architecture: originArchitecture,
      // Written only when the caller proved access to the Verse. The recipe
      // pair is a SNAPSHOT: it is never refreshed, so a later recipe change
      // cannot re-file old feedback.
      verse_id: verseId,
      recipe_key: recipeKey,
      recipe_instance_id: recipeInstanceId,
    })
    .select()
    .single();

  if (error) throw error;
  return feedback;
}

// ─── List ───────────────────────────────────────────────────────────

export async function getFeedbackList({ category, status, limit = 50, offset = 0 } = {}) {
  let query = supabase
    .from("feedback_submissions")
    .select("*")
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (category) query = query.eq("category", category);
  if (status === "active") {
    query = query.in("status", [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW]);
  } else if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * How many submissions nobody has opened yet.
 *
 * Feedback has no severity, so unlike bug reports there is no tier scoping to
 * apply — every operator who can read feedback can read all of it.
 *
 * `null` on failure, never 0: an unreadable count is not an empty inbox.
 */
export async function countUnviewedFeedback() {
  const { count, error } = await supabase
    .from("feedback_submissions")
    .select("id", { count: "exact", head: true })
    .is("first_viewed_at", null);
  return error ? null : (count ?? null);
}

/**
 * Record that an operator has seen a submission.
 *
 * First view only — the `.is(null)` guard makes that a condition of the write,
 * so a second reader cannot overwrite who got there first.
 */
export async function markFeedbackViewed(feedbackId, viewerAccountId) {
  const { data, error } = await supabase
    .from("feedback_submissions")
    .update({ first_viewed_at: new Date().toISOString(), first_viewed_by: viewerAccountId || null })
    .eq("id", feedbackId)
    .is("first_viewed_at", null)
    .select("id");

  if (error) {
    logger.warn({ err: error, feedbackId, context: "feedbackService" }, "Could not mark feedback viewed");
    return false;
  }
  return (data || []).length > 0;
}

// ─── Detail ─────────────────────────────────────────────────────────

export async function getFeedbackDetail(feedbackId) {
  const { data: feedback, error } = await supabase
    .from("feedback_submissions")
    .select("*")
    .eq("id", feedbackId)
    .maybeSingle();

  if (error) throw error;
  if (!feedback) throw Object.assign(new Error("Feedback not found"), { status: 404 });

  const { data: responses } = await supabase
    .from("feedback_responses")
    .select("*")
    .eq("feedback_id", feedbackId)
    .order("created_at", { ascending: true });

  return { feedback, responses: responses || [] };
}

// ─── Respond ────────────────────────────────────────────────────────

export async function respondToFeedback(feedbackId, body, isInternal, callerAccount) {
  const { data: feedback } = await supabase
    .from("feedback_submissions")
    .select("id, status")
    .eq("id", feedbackId)
    .maybeSingle();

  if (!feedback) throw Object.assign(new Error("Feedback not found"), { status: 404 });

  const { data: response, error } = await supabase
    .from("feedback_responses")
    .insert({
      feedback_id: feedbackId,
      responder_account_id: callerAccount.id,
      body,
      is_internal: isInternal,
    })
    .select()
    .single();

  if (error) throw error;

  // Move to responded if currently open/under_review and this is an external response
  if (!isInternal && [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW].includes(feedback.status)) {
    await supabase
      .from("feedback_submissions")
      .update({ status: FEEDBACK_STATUSES.RESPONDED, updated_at: new Date().toISOString() })
      .eq("id", feedbackId);
  }

  return response;
}

// ─── Close ──────────────────────────────────────────────────────────

export async function closeFeedback(feedbackId, callerAccount) {
  const { data: feedback, error } = await supabase
    .from("feedback_submissions")
    .update({ status: FEEDBACK_STATUSES.CLOSED, updated_at: new Date().toISOString() })
    .eq("id", feedbackId)
    .select()
    .single();

  if (error) throw error;
  return feedback;
}

// ─── Assign ─────────────────────────────────────────────────────────

export async function assignFeedback(feedbackId, assigneeAccountId, callerAccount) {
  const { data: current, error: currentError } = await supabase
    .from("feedback_submissions")
    .select("id, status")
    .eq("id", feedbackId)
    .maybeSingle();

  if (currentError) throw currentError;
  if (!current) throw Object.assign(new Error("Feedback not found"), { status: 404 });

  const normalizedAssignee = assigneeAccountId || null;
  const nextStatus = normalizedAssignee
    ? FEEDBACK_STATUSES.UNDER_REVIEW
    : [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW].includes(current.status)
      ? FEEDBACK_STATUSES.OPEN
      : current.status;

  const { data: feedback, error } = await supabase
    .from("feedback_submissions")
    .update({
      assigned_to: normalizedAssignee,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", feedbackId)
    .select()
    .single();

  if (error) throw error;
  return feedback;
}

// ─── Count (for stats) ─────────────────────────────────────────────

/**
 * Open requests for ONE Verse (Track A / A2c, R5).
 *
 * Returns null — never 0 — when the count cannot be read, so the metric can
 * report `unavailable` instead of a confident zero. `countOpen` above keeps
 * its 0-on-error behaviour because its caller is a dashboard tile that
 * predates the three-state rule.
 */
export async function countOpenForVerse(verseId) {
  const id = Number(verseId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const { count, error } = await supabase
    .from("feedback_submissions")
    .select("*", { count: "exact", head: true })
    .eq("verse_id", id)
    .in("status", [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW]);
  if (error) return null;
  return count || 0;
}

export async function countOpen() {
  const { count, error } = await supabase
    .from("feedback_submissions")
    .select("*", { count: "exact", head: true })
    .in("status", [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW]);

  if (error) return 0;
  return count || 0;
}
