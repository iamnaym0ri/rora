// HYBRID CLUB — Phase 6 Open Hours GA Routes
//
// Mounted under /verses, alongside the Phase 5 cadence routes. All endpoints
// are verse-scoped by :id and authenticated.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import * as ctrl from "./openHoursGAController.js";

const router = express.Router();

router.get("/:id/open-hours/archive", requireAuth, ctrl.getArchive);
router.get("/:id/open-hours/streak", requireAuth, ctrl.getStreak);
router.post("/:id/open-hours/responses/:responseId/feature", requireAuth, ctrl.featureResponse);
router.delete("/:id/open-hours/featured/:featureId", requireAuth, ctrl.clearFeaturedResponse);
router.get("/:id/open-hours/featured/:featureId/moderation-target", requireAuth, ctrl.getFeaturedResponseModerationTarget);

export default router;
