/**
 * Moderation Controller — Public Endpoints
 *
 * Exposes report submission to regular authenticated users.
 * Mounted at /rora/main/moderation on the main Express app.
 */

import { Router } from "express";
import requireAuth from "../middlewares/requireAuth.js";
import * as reportingService from "./moderation/reportingService.js";

const router = Router();

/**
 * POST /rora/main/moderation/report
 * Submit a content report.
 *
 * Body: {
 *   subject_type, subject_id, origin_architecture,
 *   verse_type?, reason_code, details?
 * }
 */
router.post("/report", requireAuth, async (req, res) => {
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
    } = req.body;

    if (!subjectType || !subjectId || !originArchitecture || !reasonCode) {
      return res.status(400).json({ error: "Missing required fields: subject_type, subject_id, origin_architecture, reason_code" });
    }

    const { report, autoActioned } = await reportingService.submitReport({
      reporterUserId: userId,
      reporterSubaccountId: subaccountId || null,
      subjectType,
      subjectId: String(subjectId),
      originArchitecture,
      verseType: verseType || null,
      reasonCode,
      details: details || null,
    });

    return res.status(201).json({
      reportId: report.id,
      status: report.status,
      autoActioned,
    });
  } catch (err) {
    if (err.status === 400 || err.status === 409) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("[moderation] report error:", err.message);
    return res.status(500).json({ error: "Failed to submit report" });
  }
});

export default router;
