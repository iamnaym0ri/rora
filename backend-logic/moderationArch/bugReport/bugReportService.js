/**
 * Bug Report Service (V2)
 *
 * Handles bug report submission, severity classification, and lifecycle.
 * Level 1 (critical) bugs route to Root only.
 * Level 2/3 bugs route to Admin.
 */

import { supabase } from "../../shared/db.js";
import {
  BUG_CATEGORIES,
  ALL_BUG_CATEGORIES,
  LEVEL_1_CATEGORIES,
  LEVEL_2_CATEGORIES,
  LEVEL_1_KEYWORDS,
  BUG_SEVERITY_LEVELS,
  BUG_STATUSES,
  BUG_EVENT_TYPES,
  PRIVILEGE_TIERS,
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  isTierAtLeast,
} from "../shared/contracts.js";
import { logger } from "../../shared/logger.js";

// ─── Severity Classification ────────────────────────────────────────

/**
 * Classify severity based on category and text content.
 * Category takes precedence; keyword scan elevates if needed.
 */
export function classifySeverity(category, title, description) {
  if (LEVEL_1_CATEGORIES.has(category)) return BUG_SEVERITY_LEVELS.CRITICAL;
  if (LEVEL_2_CATEGORIES.has(category)) {
    // Check for L1 keywords that might elevate
    const text = `${title} ${description}`.toLowerCase();
    for (const kw of LEVEL_1_KEYWORDS) {
      if (text.includes(kw)) return BUG_SEVERITY_LEVELS.CRITICAL;
    }
    return BUG_SEVERITY_LEVELS.MODERATE;
  }
  // Level 3 categories — still check for L1 keyword escalation
  const text = `${title} ${description}`.toLowerCase();
  for (const kw of LEVEL_1_KEYWORDS) {
    if (text.includes(kw)) return BUG_SEVERITY_LEVELS.CRITICAL;
  }
  return BUG_SEVERITY_LEVELS.MINOR;
}

// ─── Submit ─────────────────────────────────────────────────────────

export async function submitBugReport({
  reporterUserId = null,
  reporterAccountId = null,
  title,
  description,
  category,
  stepsToReproduce = null,
  affectedArea = null,
  verseType = null,
  originArchitecture = null,
  attachments = null,
}) {
  if (!title || !description || !category) {
    throw Object.assign(new Error("Missing required fields: title, description, category"), { status: 400 });
  }
  if (!ALL_BUG_CATEGORIES.includes(category)) {
    throw Object.assign(new Error("Invalid bug category"), { status: 400 });
  }

  const severityLevel = classifySeverity(category, title, description);

  const { data: report, error } = await supabase
    .from("bug_reports")
    .insert({
      reporter_user_id: reporterUserId,
      reporter_account_id: reporterAccountId,
      title,
      description,
      category,
      severity_level: severityLevel,
      steps_to_reproduce: stepsToReproduce,
      affected_area: affectedArea,
      verse_type: verseType,
      origin_architecture: originArchitecture,
      attachments,
    })
    .select()
    .single();

  if (error) throw error;

  // Write initial events
  await insertEvent(report.id, BUG_EVENT_TYPES.SUBMITTED, "system", null, {
    newStatus: BUG_STATUSES.OPEN,
  });
  await insertEvent(report.id, BUG_EVENT_TYPES.SEVERITY_CLASSIFIED, "system", null, {
    newSeverity: severityLevel,
    notes: `Auto-classified from category: ${category}`,
  });

  return { report, severity: severityLevel };
}

/**
 * MAIN-B5 C5-1.5: the account's existing report for one failed operation, so a
 * repeated "Report bug" on the same failure never files a second report.
 */
export async function findFailureReport(reporterUserId, operationId) {
  const { data, error } = await supabase
    .from("bug_reports")
    .select("id, status, created_at")
    .eq("reporter_user_id", reporterUserId)
    .contains("attachments", { failure: { operationId } })
    .limit(1);
  if (error) throw error;
  return (data || [])[0] || null;
}

// ─── List ───────────────────────────────────────────────────────────

/**
 * A page of bug reports, and the size of the set it was drawn from.
 *
 * R3: returns `{ reports, total }`. The portal previously inferred "is there a
 * next page" from whether the page came back full, so the last page always
 * offered a Next that led nowhere and no screen could state how many reports
 * existed. `total` is `null` when PostgREST did not return a count — never 0,
 * which would read as "no bug reports".
 */
export async function getBugReports({ severity, status, limit = 50, offset = 0 } = {}, callerTier) {
  let query = supabase
    .from("bug_reports")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    // `created_at` alone is not a total order; two reports filed in the same
    // second can otherwise appear on two pages or on neither.
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  // Admin cannot see Level 1 bugs
  if (callerTier === PRIVILEGE_TIERS.ADMIN) {
    query = query.neq("severity_level", BUG_SEVERITY_LEVELS.CRITICAL);
  }

  if (severity) query = query.eq("severity_level", severity);
  if (status === "active") {
    query = query.in("status", [
      BUG_STATUSES.OPEN,
      BUG_STATUSES.IN_PROGRESS,
      BUG_STATUSES.NEEDS_INFO,
      BUG_STATUSES.ESCALATED,
    ]);
  } else if (status) {
    query = query.eq("status", status);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return { reports: data || [], total: typeof count === "number" ? count : null };
}

/**
 * How many reports nobody has opened yet.
 *
 * NOT the same as "how many are open". A report can sit at `open` after three
 * operators have read it and decided it needs nothing; a report nobody has
 * looked at is the one that needs a person. This is the number the navigation
 * badge shows, and it is what makes the screen answerable at a glance.
 *
 * Tier-scoped exactly like the list: an admin's badge never counts a Critical
 * report they cannot open, because a badge you cannot clear is worse than none.
 */
export async function countUnviewedBugReports(callerTier) {
  let query = supabase
    .from("bug_reports")
    .select("id", { count: "exact", head: true })
    .is("first_viewed_at", null);

  if (callerTier === PRIVILEGE_TIERS.ADMIN) {
    query = query.neq("severity_level", BUG_SEVERITY_LEVELS.CRITICAL);
  }

  const { count, error } = await query;
  // `null`, never 0 — an unreadable count is not an empty inbox.
  return error ? null : (count ?? null);
}

/**
 * Record that an operator has seen a report.
 *
 * First view only: the column answers "has anyone looked at this", so a second
 * reader must not overwrite who got there first. The `.is(null)` guard makes
 * that a condition of the write rather than a race between two readers.
 */
export async function markBugReportViewed(reportId, viewerAccountId) {
  const { data, error } = await supabase
    .from("bug_reports")
    .update({ first_viewed_at: new Date().toISOString(), first_viewed_by: viewerAccountId || null })
    .eq("id", reportId)
    .is("first_viewed_at", null)
    .select("id");

  if (error) {
    logger.warn({ err: error, reportId, context: "bugReportService" }, "Could not mark bug report viewed");
    return false;
  }
  return (data || []).length > 0;
}

/**
 * R3 / F-17 — the severity summary, over the whole matching set.
 *
 * The portal computed this from the page it happened to have, inside the
 * severity tab it happened to be on, so the Critical tab necessarily reported
 * "Critical n, Moderate 0, Minor 0". That reads as a platform total and is a
 * page-local artefact of the current tab.
 *
 * Deliberately takes the NON-severity filters only: the tab selects which slice
 * the list shows, and the counts describe every severity the caller may read
 * under the same status window. Tier scoping is identical to `getBugReports`,
 * so an admin's counts never include a Critical report they cannot open.
 *
 * A failed count is `null`, never 0 — the recon's rule that an unavailable
 * number must not masquerade as an empty one.
 */
export async function countBugReportsBySeverity({ status } = {}, callerTier) {
  const severities = callerTier === PRIVILEGE_TIERS.ADMIN
    ? [BUG_SEVERITY_LEVELS.MODERATE, BUG_SEVERITY_LEVELS.MINOR]
    : [BUG_SEVERITY_LEVELS.CRITICAL, BUG_SEVERITY_LEVELS.MODERATE, BUG_SEVERITY_LEVELS.MINOR];

  const counts = {};
  await Promise.all(severities.map(async (severity) => {
    let query = supabase
      .from("bug_reports")
      .select("*", { count: "exact", head: true })
      .eq("severity_level", severity);

    if (status === "active" || !status) {
      query = query.in("status", [
        BUG_STATUSES.OPEN,
        BUG_STATUSES.IN_PROGRESS,
        BUG_STATUSES.NEEDS_INFO,
        BUG_STATUSES.ESCALATED,
      ]);
    } else if (status !== "all") {
      query = query.eq("status", status);
    }

    const { count, error } = await query;
    counts[severity] = error ? null : (count ?? null);
  }));

  return counts;
}

// ─── Detail ─────────────────────────────────────────────────────────

export async function getBugReportDetail(reportId, callerTier) {
  const { data: report, error } = await supabase
    .from("bug_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (error) throw error;
  if (!report) throw Object.assign(new Error("Bug report not found"), { status: 404 });

  // Admin cannot see Level 1
  if (callerTier === PRIVILEGE_TIERS.ADMIN && report.severity_level === BUG_SEVERITY_LEVELS.CRITICAL) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }

  const [eventsResult, commentsResult] = await Promise.all([
    supabase.from("bug_report_events").select("*").eq("bug_report_id", reportId).order("created_at", { ascending: true }),
    supabase.from("bug_report_comments").select("*").eq("bug_report_id", reportId).order("created_at", { ascending: true }),
  ]);

  return {
    report,
    events: eventsResult.data || [],
    comments: commentsResult.data || [],
  };
}

// ─── Status Update ──────────────────────────────────────────────────

export async function updateBugStatus(reportId, newStatus, notes, callerAccount) {
  const report = await getAndEnforceTier(reportId, callerAccount.tier);
  const previousStatus = report.status;

  if (!Object.values(BUG_STATUSES).includes(newStatus)) {
    throw Object.assign(new Error("Invalid status"), { status: 400 });
  }

  const updates = { status: newStatus, updated_at: new Date().toISOString() };
  const { data: updated, error } = await supabase
    .from("bug_reports")
    .update(updates)
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(reportId, BUG_EVENT_TYPES.STATUS_CHANGED, callerAccount.tier, callerAccount.id, {
    previousStatus,
    newStatus,
    notes,
  });

  return updated;
}

// ─── Severity Override ──────────────────────────────────────────────

export async function overrideSeverity(reportId, newSeverity, reason, callerAccount) {
  const report = await getReport(reportId);
  if (!report) throw Object.assign(new Error("Bug report not found"), { status: 404 });

  if (!Object.values(BUG_SEVERITY_LEVELS).includes(newSeverity)) {
    throw Object.assign(new Error("Invalid severity level"), { status: 400 });
  }

  // Admin can only escalate to critical, Root can change in any direction
  if (callerAccount.tier === PRIVILEGE_TIERS.ADMIN) {
    if (report.severity_level === BUG_SEVERITY_LEVELS.CRITICAL) {
      throw Object.assign(new Error("Admin cannot modify Level 1 bug severity"), { status: 403 });
    }
    if (newSeverity !== BUG_SEVERITY_LEVELS.CRITICAL) {
      throw Object.assign(new Error("Admin can only escalate bugs to critical"), { status: 403 });
    }
  }

  const previousSeverity = report.severity_level;
  const { data: updated, error } = await supabase
    .from("bug_reports")
    .update({
      severity_level: newSeverity,
      severity_override_by: callerAccount.id,
      severity_override_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(reportId, BUG_EVENT_TYPES.SEVERITY_OVERRIDDEN, callerAccount.tier, callerAccount.id, {
    previousSeverity,
    newSeverity,
    notes: reason,
  });

  return updated;
}

// ─── Assignment ─────────────────────────────────────────────────────

export async function assignBugReport(reportId, assigneeAccountId, callerAccount) {
  await getAndEnforceTier(reportId, callerAccount.tier);

  const { data: updated, error } = await supabase
    .from("bug_reports")
    .update({ assigned_to: assigneeAccountId, updated_at: new Date().toISOString() })
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(reportId, BUG_EVENT_TYPES.ASSIGNED, callerAccount.tier, callerAccount.id, {
    notes: `Assigned to account ${assigneeAccountId}`,
  });

  return updated;
}

// ─── Comment ────────────────────────────────────────────────────────

export async function addComment(reportId, body, callerAccount) {
  await getAndEnforceTier(reportId, callerAccount.tier);

  const { data: comment, error } = await supabase
    .from("bug_report_comments")
    .insert({
      bug_report_id: reportId,
      author_account_id: callerAccount.id,
      body,
    })
    .select()
    .single();

  if (error) throw error;

  await insertEvent(reportId, BUG_EVENT_TYPES.COMMENT_ADDED, callerAccount.tier, callerAccount.id, {});

  return comment;
}

// ─── Resolve ────────────────────────────────────────────────────────

export async function resolveBugReport(reportId, resolutionNotes, callerAccount) {
  const report = await getAndEnforceTier(reportId, callerAccount.tier);
  const previousStatus = report.status;

  const { data: updated, error } = await supabase
    .from("bug_reports")
    .update({
      status: BUG_STATUSES.RESOLVED,
      resolved_by: callerAccount.id,
      resolution_notes: resolutionNotes,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .select()
    .single();

  if (error) throw error;

  await insertEvent(reportId, BUG_EVENT_TYPES.RESOLVED, callerAccount.tier, callerAccount.id, {
    previousStatus,
    newStatus: BUG_STATUSES.RESOLVED,
    notes: resolutionNotes,
  });

  return updated;
}

// ─── Count (for stats) ─────────────────────────────────────────────

export async function countOpen() {
  const { count, error } = await supabase
    .from("bug_reports")
    .select("*", { count: "exact", head: true })
    .in("status", [BUG_STATUSES.OPEN, BUG_STATUSES.IN_PROGRESS, BUG_STATUSES.NEEDS_INFO, BUG_STATUSES.ESCALATED]);

  if (error) return 0;
  return count || 0;
}

// ─── Internal Helpers ───────────────────────────────────────────────

async function getReport(reportId) {
  const { data, error } = await supabase
    .from("bug_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getAndEnforceTier(reportId, callerTier) {
  const report = await getReport(reportId);
  if (!report) throw Object.assign(new Error("Bug report not found"), { status: 404 });

  if (callerTier === PRIVILEGE_TIERS.ADMIN && report.severity_level === BUG_SEVERITY_LEVELS.CRITICAL) {
    throw Object.assign(new Error("Level 1 bugs are Root-only"), { status: 403 });
  }

  return report;
}

async function insertEvent(bugReportId, eventType, actorType, actorId, { previousStatus, newStatus, previousSeverity, newSeverity, notes } = {}) {
  try {
    const { error } = await supabase
      .from("bug_report_events")
      .insert({
        bug_report_id: bugReportId,
        event_type: eventType,
        actor_type: actorType,
        actor_id: actorId,
        previous_status: previousStatus || null,
        new_status: newStatus || null,
        previous_severity: previousSeverity || null,
        new_severity: newSeverity || null,
        notes: notes || null,
      });
    if (error) {
      logger.error({ err: error, context: "bugReportService.insertEvent", bugReportId, eventType }, "Failed to insert bug report event");
    }
  } catch (err) {
    logger.error({ err, context: "bugReportService.insertEvent", bugReportId, eventType }, "Failed to insert bug report event");
  }
}
