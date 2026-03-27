/**
 * Feedback Service (V2)
 *
 * Handles user feedback submission and Admin review workflow.
 * Admin+ can read, respond, assign, and close feedback.
 */

import { supabase } from "../../shared/db.js";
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

export async function countOpen() {
  const { count, error } = await supabase
    .from("feedback_submissions")
    .select("*", { count: "exact", head: true })
    .in("status", [FEEDBACK_STATUSES.OPEN, FEEDBACK_STATUSES.UNDER_REVIEW]);

  if (error) return 0;
  return count || 0;
}
