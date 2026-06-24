// CROSS-VERSE RESOURCE PACKS — XR-R1 Routes
//
// Mounted under /verses alongside the Resource Core sub-router. All endpoints
// are verse-scoped by :id and authenticated; the resource-pack service owns the
// manager-only permission gate (owner/cohost/mod/admin list/preview/import).
//
// These paths sit under /:id/resource-packs/* and /:id/resource-imports, which
// do NOT collide with the Resource Core /:id/resources/* router (distinct
// prefixes), so mount order alongside verseResourceRoutes is safe.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import * as ctrl from "./resourcePackController.js";

const router = express.Router();

router.get("/:id/resource-packs", requireAuth, ctrl.listResourcePacks);
router.get("/:id/resource-packs/:packSlug/preview", requireAuth, ctrl.previewResourcePack);
router.post("/:id/resource-packs/:packSlug/import", requireAuth, ctrl.importResourcePack);
router.get("/:id/resource-imports", requireAuth, ctrl.listResourceImports);

export default router;
