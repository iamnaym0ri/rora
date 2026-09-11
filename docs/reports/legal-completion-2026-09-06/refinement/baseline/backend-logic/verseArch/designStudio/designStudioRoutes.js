import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import * as controller from "./designStudioController.js";

export const DESIGN_STUDIO_BOOTSTRAP_PATH = "/:id/design-studio/bootstrap";
export const DESIGN_STUDIO_TARGETS_PATH = "/:id/design-studio/targets";
export const DESIGN_STUDIO_DRY_RUN_PATH = "/:id/design-studio/dry-run";
export const DESIGN_STUDIO_APPLY_PATH = "/:id/design-studio/apply";

function limit(prefix, windowSec, count) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const result = await rateLimitKeyed({
      key: `${prefix}:${userId}:${req.params?.id || "none"}`,
      windowSec,
      limit: count,
    });
    if (!result.allowed) {
      return res.status(429).json({
        code: "rate_limited",
        message: "Too many Design Studio requests. Please slow down.",
      });
    }
    return next();
  };
}

const router = express.Router();
router.use("/:id/design-studio", (_req, res, next) => {
  res.set("Cache-Control", "no-store, private");
  res.set("Pragma", "no-cache");
  next();
});
router.get(
  DESIGN_STUDIO_BOOTSTRAP_PATH,
  requireAuth,
  limit("design-studio-bootstrap", 60, 60),
  controller.bootstrap,
);
router.get(
  DESIGN_STUDIO_TARGETS_PATH,
  requireAuth,
  limit("design-studio-targets", 60, 120),
  controller.targets,
);
router.post(
  DESIGN_STUDIO_DRY_RUN_PATH,
  requireAuth,
  limit("design-studio-dry-run", 60, 90),
  controller.dryRun,
);
router.post(
  DESIGN_STUDIO_APPLY_PATH,
  requireAuth,
  limit("design-studio-apply", 60, 40),
  controller.apply,
);

export default router;
