// HYBRID CLUB — Phase 3 Hearth Core Routes (sub-router)
// Mounted by verseController.js under /verses (router.use("/", hearthCoreRoutes)),
// the same way promptEngineRoutes / moderationRoutes are mounted. All routes are
// verse-scoped by `:id` (verseId) and authed; the services own the permission
// matrix (owner sets mood; member leaves trace).

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import * as ctrl from "./hearthCoreController.js";

const router = express.Router();

// Combined lounge read (ambient tokens + presence/traces + analytics).
router.get("/:id/hearth/lounge", requireAuth, ctrl.getHearthLounge);

// Ambient Room State (Mood).
router.get("/:id/hearth/ambient",            requireAuth, ctrl.getAmbient);
router.post("/:id/hearth/mood",              requireAuth, ctrl.setMood);
router.post("/:id/hearth/mood/accept-suggested", requireAuth, ctrl.acceptSuggestedMood);
router.get("/:id/hearth/ambient/moderation-target", requireAuth, ctrl.getAmbientModerationTarget);

// Presence Trace.
router.get("/:id/hearth/traces",                 requireAuth, ctrl.listTraces);
router.post("/:id/hearth/traces",                requireAuth, ctrl.leaveTrace);
router.patch("/:id/hearth/traces/:traceId",      requireAuth, ctrl.editTrace);
router.delete("/:id/hearth/traces/:traceId",     requireAuth, ctrl.deleteTrace);
router.post("/:id/hearth/traces/prune",          requireAuth, ctrl.pruneTraces);
router.post("/:id/hearth/traces/:traceId/feature", requireAuth, ctrl.featureTrace);
router.post("/:id/hearth/traces/:traceId/hide",    requireAuth, ctrl.hideTrace);
router.get("/:id/hearth/traces/:traceId/moderation-target", requireAuth, ctrl.getTraceModerationTarget);

// Hearth GA (Phase 4): Soft Composer drops, Pinned Drop, Host Steward.
router.get("/:id/hearth/drops", requireAuth, ctrl.listDrops);
router.post("/:id/hearth/drops", requireAuth, ctrl.createDrop);
router.patch("/:id/hearth/drops/:dropId", requireAuth, ctrl.editDrop);
router.delete("/:id/hearth/drops/:dropId", requireAuth, ctrl.deleteDrop);
router.post("/:id/hearth/drops/accept-suggested", requireAuth, ctrl.acceptSuggestedDrop);
router.post("/:id/hearth/drops/:dropId/hide", requireAuth, ctrl.hideDrop);
router.get("/:id/hearth/drops/:dropId/moderation-target", requireAuth, ctrl.getDropModerationTarget);
router.get("/:id/hearth/pin", requireAuth, ctrl.getPinnedDrop);
router.post("/:id/hearth/pin", requireAuth, ctrl.pinTarget);
router.delete("/:id/hearth/pin/:pinId", requireAuth, ctrl.unpin);
router.delete("/:id/hearth/pin", requireAuth, ctrl.unpin);
router.get("/:id/hearth/host-steward", requireAuth, ctrl.getHostSteward);

export default router;
