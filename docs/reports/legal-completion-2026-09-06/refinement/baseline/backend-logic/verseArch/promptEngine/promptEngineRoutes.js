// HYBRID CLUB — Phase 2 Prompt Engine Routes (sub-router)
// Mounted by verseController.js under /verses (router.use("/", promptEngineRoutes)),
// the same way moderationRoutes is mounted. All routes are verse-scoped by
// `:id` (verseId) and authed; the service owns the permission matrix.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import * as ctrl from "./promptEngineController.js";

const router = express.Router();

// Reads (members / viewers)
router.get("/:id/prompts/lounge",                      requireAuth, ctrl.getLoungeState);
router.get("/:id/prompts/live",                        requireAuth, ctrl.getLivePrompt);
router.get("/:id/prompts/analytics",                   requireAuth, ctrl.getAnalytics);
router.get("/:id/prompts",                             requireAuth, ctrl.listPrompts);

// Owner / cohost prompt lifecycle
router.post("/:id/prompts",                            requireAuth, ctrl.createPrompt);
router.post("/:id/prompts/accept-suggested",           requireAuth, ctrl.acceptSuggestedPrompt);
router.patch("/:id/prompts/:promptId",                 requireAuth, ctrl.updatePrompt);
router.post("/:id/prompts/:promptId/close",            requireAuth, ctrl.closePrompt);
router.post("/:id/prompts/:promptId/archive",          requireAuth, ctrl.archivePrompt);

// Responses (members)
router.get("/:id/prompts/:promptId/responses",         requireAuth, ctrl.getResponses);
router.post("/:id/prompts/:promptId/responses",        requireAuth, ctrl.respond);
router.delete("/:id/prompt-responses/:responseId",     requireAuth, ctrl.deleteResponse);
router.post("/:id/prompt-responses/:responseId/react", requireAuth, ctrl.react);

// Moderation target resolution (used by the moderation surface)
router.get("/:id/prompt-responses/:responseId/moderation-target", requireAuth, ctrl.getResponseModerationTarget);

export default router;
