// SELF-VERSE MEDIA FEATURES — Phase 4B Routes
//
// Mounted under /verses alongside the signal routes. DELIBERATELY minimal:
// two authenticated MANAGER-ONLY operational endpoints. No viewer-facing
// similarity/related/cluster read exists in Phase 4B — those stay
// backend-private service functions until Phase 5 designs their product
// surface with honest, transparent copy.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { validate } from "../../middlewares/validate.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import {
  selfVerseMediaFeatureProcessSchema,
  selfVerseMediaFeatureClusterSchema,
} from "../schemas/selfVerseMediaFeatureSchema.js";
import * as ctrl from "./selfVerseMediaFeatureController.js";

// Same per-user rate-limit helper shape as the signal routes.
function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const uid = req.session?.user?.id || req.user?.id;
    if (!uid) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${uid}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const router = express.Router();

// Process pending feature-extraction jobs for this verse (manager only).
router.post(
  "/:id/self-verse/media-features/process",
  requireAuth,
  rateLimit("svmfproc", 60, 12),
  validate(selfVerseMediaFeatureProcessSchema),
  ctrl.processFeatureJobs
);

// Recompute the verse/recipe-scoped media clusters (manager only).
router.post(
  "/:id/self-verse/media-features/clusters/recompute",
  requireAuth,
  rateLimit("svmfclus", 60, 6),
  validate(selfVerseMediaFeatureClusterSchema),
  ctrl.recomputeClusters
);

export default router;
