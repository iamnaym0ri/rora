/**
 * Moderation Controller — Public Endpoints
 *
 * Exposes report submission, bug reports, feedback, and appeals
 * to regular authenticated users.
 * Mounted at /rora/main/moderation on the main Express app.
 */

import { Router } from "express";
import { VERSE_CONTEXT_ERROR, resolveFeedbackVerseContext } from "./feedback/feedbackVerseContext.js";
import requireAuth from "../middlewares/requireAuth.js";
import * as reportingService from "./moderation/reportingService.js";
import * as bugReportService from "./bugReport/bugReportService.js";
import * as feedbackService from "./feedback/feedbackService.js";
import * as appealService from "./appeals/appealService.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import { reportSchema } from "../roraArch/schemas/reportSchema.js";
import { bugReportSchema } from "../roraArch/schemas/bugReportSchema.js";
import { composeFailureBugReport } from "../roraArch/contracts/deliveryFailureReport.js";
import { feedbackSchema } from "../roraArch/schemas/feedbackSchema.js";
import { appealSchema } from "../roraArch/schemas/appealSchema.js";
import { logger } from "../shared/logger.js";
import { MAIN_REPORT_REASONS, REPORT_DETAILS_MIN_FOR_OTHER } from "./shared/contracts.js";
import { attachReportCallContext } from "./moderation/reportCallContext.js";

// `code` is additive (MAIN-B5 C5-6.2 / C5-1.5): the body keeps `error`, and a
// client can tell "slow down" from a failure without reading prose.
function rateLimit(prefix, windowSec, limit, code = undefined) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) {
      res.set?.("Retry-After", String(windowSec));
      return res.status(429).json({ error: "Too many requests", ...(code ? { code } : {}) });
    }
    next();
  };
}

const router = Router();

/**
 * GET /rora/main/moderation/report-reasons  (MAIN-B5 C5-6.1)
 * The Report overlay's reasons, in order, with which one needs details. Static
 * vocabulary; the submit route remains the authority on what is accepted.
 */
router.get("/report-reasons", requireAuth, (_req, res) => {
  res.set?.("Cache-Control", "private, max-age=300");
  return res.json({ reasons: MAIN_REPORT_REASONS, detailsMinLength: REPORT_DETAILS_MIN_FOR_OTHER, detailsMaxLength: 2000 });
});

/**
 * POST /rora/main/moderation/report
 * Submit a content report.
 *
 * Body: {
 *   subject_type, subject_id, origin_architecture,
 *   verse_type?, reason_code, details?
 * }
 */
router.post("/report", requireAuth, rateLimit("report", 300, 10, "report_rate_limited"), validate(reportSchema), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const {
      subject_type: subjectType,
      subject_id: subjectId,
      origin_architecture: originArchitecture,
      verse_type: verseType,
      reason_code: reasonCode,
      details,
      subaccount_id: subaccountId,
      call_session_id: callSessionId,
    } = req.body;

    if (!subjectType || !subjectId || !originArchitecture || !reasonCode) {
      return res.status(400).json({ error: "Missing required fields: subject_type, subject_id, origin_architecture, reason_code" });
    }

    const { report, autoActioned, reviewAutomationPending } = await reportingService.submitReport({
      reporterUserId: userId,
      reporterSubaccountId: subaccountId || null,
      subjectType,
      subjectId: String(subjectId),
      originArchitecture,
      verseType: verseType || null,
      reasonCode,
      details: details || null,
    });

    // CS-2 / 16-6b: the call's details, after the report is filed (the report never depends on them).
    const callContext = callSessionId != null ? await attachReportCallContext({ reportId: report.id, callSessionId }) : null;

    return res.status(201).json({
      reportId: report.id,
      status: report.status,
      autoActioned,
      ...(reviewAutomationPending ? { reviewAutomationPending: true } : {}),
      ...(callContext ? { callContext } : {}),
    });
  } catch (err) {
    // 404 and 503 arrive from seed-asset target resolution: an id that does
    // not resolve, and a lookup that could not run. They are forwarded rather
    // than flattened into a 500, because "that content could not be found" and
    // "try again shortly" are different things to tell a reporter.
    if ([400, 404, 409, 503].includes(err.status)) {
      return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
    logger.error({ err, context: "moderationController.report" }, "Failed to submit report");
    return res.status(500).json({ error: "Failed to submit report", code: "report_failed" });
  }
});

// ─── Bug Report (public) ────────────────────────────────────────────

router.post("/bug-report", requireAuth, rateLimit("bugrpt", 3600, 5, "bug_report_rate_limited"), validate(bugReportSchema, { fieldMessages: true }), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const {
      steps_to_reproduce: stepsToReproduce,
      verse_type: verseType,
      origin_architecture: originArchitecture,
      impact,
      frequency,
      client_context: clientContext,
      failure,
    } = req.body;
    // MAIN-B5 C5-1.5: a delivery failure composes its own title, description,
    // category and area; whatever the member typed (if anything) still wins.
    const composed = failure ? composeFailureBugReport(failure) : null;
    const title = req.body.title || composed?.title;
    const description = req.body.description || composed?.description;
    const category = req.body.category || composed?.category;
    const affectedArea = req.body.affected_area || composed?.affectedArea;

    if (!title || !description || !category) {
      return res.status(400).json({ error: "Missing required fields: title, description, category" });
    }

    // One report per account per failed operation: a second tap on "Report
    // bug" for the same failure answers with the first report.
    if (failure) {
      const existing = await bugReportService.findFailureReport(userId, failure.operationId);
      if (existing) {
        return res.status(200).json({ reportId: existing.id, duplicate: true,
          message: "Bug report received. Thank you for helping improve Rora." });
      }
    }

    // The insert itself is the atomic claim (bug_reports_failure_operation_uidx):
    // a concurrent copy of the same failure loses with 23505 before writing any
    // event, and is answered with the report that won (review finding R1).
    const submitted = await bugReportService.submitBugReport({
      reporterUserId: userId,
      title,
      description,
      category,
      stepsToReproduce,
      affectedArea,
      verseType,
      originArchitecture,
      // Structured triage context, stored beside the report rather than left
      // only in the prose. `attachments` already existed on the table and was
      // never populated; this is what it is for.
      attachments: (impact || frequency || clientContext || failure)
        ? {
          impact: impact || null,
          frequency: frequency || null,
          client: clientContext || null,
          ...(failure ? { failure } : {}),
        }
        : null,
    }).catch(async (submitError) => {
      if (failure && submitError?.code === "23505") {
        const winner = await bugReportService.findFailureReport(userId, failure.operationId);
        if (winner) return { duplicateOf: winner };
      }
      throw submitError;
    });
    if (submitted.duplicateOf) {
      return res.status(200).json({ reportId: submitted.duplicateOf.id, duplicate: true,
        message: "Bug report received. Thank you for helping improve Rora." });
    }
    const { report } = submitted;

    // Generic response — don't reveal severity classification to user
    return res.status(201).json({
      reportId: report.id,
      message: "Bug report received. Thank you for helping improve Rora.",
    });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message, code: "invalid_bug_report" });
    logger.error({ err, context: "moderationController.bugReport" }, "Failed to submit bug report");
    return res.status(500).json({ error: "Failed to submit bug report", code: "bug_report_failed" });
  }
});

// ─── Feedback (public) ──────────────────────────────────────────────

router.post("/feedback", requireAuth, rateLimit("feedback", 3600, 10), validate(feedbackSchema, { fieldMessages: true }), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const {
      category,
      subject,
      body,
      verse_type: verseType,
      origin_architecture: originArchitecture,
      verse_id: verseIdInput,
    } = req.body;

    if (!category || !subject || !body) {
      return res.status(400).json({ error: "Missing required fields: category, subject, body" });
    }

    // Track A / A2c — a Verse is attached only after the server proves this
    // person can reach it. A client-supplied id is never trusted, and the
    // recipe snapshot is read from the database, never from the request.
    let verseContext = null;
    if (verseIdInput !== undefined && verseIdInput !== null && verseIdInput !== "") {
      const resolved = await resolveFeedbackVerseContext({ verseId: verseIdInput, userId });
      if (!resolved.ok) {
        return res.status(resolved.code === VERSE_CONTEXT_ERROR.INVALID ? 400 : 403).json({
          error: resolved.code === VERSE_CONTEXT_ERROR.INVALID
            ? "That is not a Verse id."
            : "You cannot send feedback about a Verse you are not in.",
          code: resolved.code,
        });
      }
      verseContext = resolved.context;
    }

    const feedback = await feedbackService.submitFeedback({
      reporterUserId: userId,
      category,
      subject,
      body,
      verseType,
      originArchitecture,
      verseId: verseContext?.verseId ?? null,
      recipeKey: verseContext?.recipeKey ?? null,
      recipeInstanceId: verseContext?.recipeInstanceId ?? null,
    });

    return res.status(201).json({ feedbackId: feedback.id });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    logger.error({ err, context: "moderationController.feedback" }, "Failed to submit feedback");
    return res.status(500).json({ error: "Failed to submit feedback" });
  }
});

// ─── Appeal (public) ────────────────────────────────────────────────

router.post("/appeal", requireAuth, rateLimit("appeal", 3600, 3), validate(appealSchema), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const {
      subject_type: subjectType,
      subject_id: subjectId,
      appellant_statement: appellantStatement,
      subaccount_id: subaccountId,
    } = req.body;

    if (!subjectType || !subjectId || !appellantStatement) {
      return res.status(400).json({ error: "Missing required fields: subject_type, subject_id, appellant_statement" });
    }

    const appeal = await appealService.submitAppeal({
      appellantUserId: userId,
      appellantSubaccountId: subaccountId || null,
      subjectType,
      subjectId: String(subjectId),
      appellantStatement,
    });

    return res.status(201).json({ appealId: appeal.id });
  } catch (err) {
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    logger.error({ err, context: "moderationController.appeal" }, "Failed to submit appeal");
    return res.status(500).json({ error: "Failed to submit appeal" });
  }
});

export default router;
