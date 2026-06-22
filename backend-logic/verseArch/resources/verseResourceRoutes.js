// VERSE RESOURCES — R1 Routes
//
// Mounted under /verses alongside the recipe sub-routers. All endpoints are
// verse-scoped by :id and authenticated; the service owns the permission
// matrix (owner/cohost/mod manage; members view permitted; visitors view
// public permitted). Create accepts JSON (link/text) or multipart (file/
// image/pdf via the dedicated `uploadResource` config) on the same endpoint.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { uploadResource } from "../../middlewares/multer.js";
import * as ctrl from "./verseResourceController.js";

const router = express.Router();

router.get("/:id/resources", requireAuth, ctrl.listResources);
router.post("/:id/resources", requireAuth, uploadResource.single("file"), ctrl.createResource);
router.get("/:id/resources/:resourceId", requireAuth, ctrl.getResource);
// R6 — permission-gated file access (public URL or short-lived signed URL).
router.get("/:id/resources/:resourceId/access", requireAuth, ctrl.getResourceAccess);
router.patch("/:id/resources/:resourceId", requireAuth, ctrl.updateResource);
router.post("/:id/resources/:resourceId/archive", requireAuth, ctrl.archiveResource);
router.delete("/:id/resources/:resourceId", requireAuth, ctrl.deleteResource);

router.get("/:id/resources/:resourceId/links", requireAuth, ctrl.listLinks);
router.post("/:id/resources/:resourceId/links", requireAuth, ctrl.attachResource);
router.delete("/:id/resources/:resourceId/links/:linkId", requireAuth, ctrl.detachResource);

// R3 — Channel Hub runtime adapter: read the resources placed in a channel
// scope. Distinct from the verseController channel routes (/read, /pins); this
// router is mounted before them and only owns the /resources tail. Returns
// { link, resource } pairs filtered through the R1 permission evaluator.
router.get("/:id/channels/:channelId/resources", requireAuth, ctrl.listChannelResources);

export default router;
