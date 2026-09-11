// HYBRID CLUB — Phase 5 Open Hours Cadence Routes (sub-router)
// Mounted by verseController.js under /verses (router.use("/", cadenceRoutes)),
// the same way promptEngineRoutes / hearthCoreRoutes / moderationRoutes are
// mounted. All routes are verse-scoped by `:id` (verseId) and authed; the
// service owns the permission matrix (owner/cohost manage cadence; member
// responds to the live ritual through the Prompt Engine, not here).

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import * as ctrl from "./cadenceController.js";

const router = express.Router();

// Combined Open Hours Today read (live ritual + countdown + This Week + cadence).
router.get("/:id/open-hours/today",       requireAuth, ctrl.getToday);
router.get("/:id/open-hours/this-week",   requireAuth, ctrl.getThisWeek);
router.get("/:id/open-hours/live",        requireAuth, ctrl.getLiveRitual);
router.get("/:id/open-hours/analytics",   requireAuth, ctrl.getAnalytics);
router.get("/:id/open-hours/support",     requireAuth, ctrl.getSupportState);

// Cadence reads
router.get("/:id/open-hours/cadences",    requireAuth, ctrl.listCadences);
router.get("/:id/open-hours/cadence",     requireAuth, ctrl.getActiveCadence);

// Owner / cohost cadence lifecycle
router.post("/:id/open-hours/cadences",                       requireAuth, ctrl.createCadence);
router.patch("/:id/open-hours/cadences/:cadenceId",           requireAuth, ctrl.updateCadence);
router.post("/:id/open-hours/cadences/:cadenceId/pause",      requireAuth, ctrl.pauseCadence);
router.post("/:id/open-hours/cadences/:cadenceId/resume",     requireAuth, ctrl.resumeCadence);
router.post("/:id/open-hours/cadences/:cadenceId/skip",       requireAuth, ctrl.skipCadence);
router.post("/:id/open-hours/cadences/:cadenceId/force-open", requireAuth, ctrl.forceOpenCadence);

// Moderation target resolution (used by the moderation surface)
router.get("/:id/open-hours/cadences/:cadenceId/moderation-target", requireAuth, ctrl.getCadenceModerationTarget);

export default router;
