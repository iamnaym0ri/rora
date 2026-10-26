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
// CP05-RECOVERY-01 (before the :resourceId route): settle a lost create answer.
router.get("/:id/resources/operations/:operationId", requireAuth, ctrl.getResourceOperation);
router.get("/:id/resources/:resourceId", requireAuth, ctrl.getResource);
// R6 — permission-gated file access (public URL or short-lived signed URL).
router.get("/:id/resources/:resourceId/access", requireAuth, ctrl.getResourceAccess);
// MG — the byte route the access response now points at. Same authority, one
// segment further on; HEAD is registered explicitly so a metadata request does
// not pull a body across the private plane.
router.get("/:id/resources/:resourceId/content", requireAuth, ctrl.getResourceContent);
router.head("/:id/resources/:resourceId/content", requireAuth, ctrl.getResourceContent);
router.get("/:id/resources/:resourceId/renditions/:renditionKey", requireAuth, ctrl.getProfileImageRendition);
router.head("/:id/resources/:resourceId/renditions/:renditionKey", requireAuth, ctrl.getProfileImageRendition);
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

// HC-R2 — Open Hours + Hearth runtime adapters (same pattern as Channel Hub:
// thin scope reads over the Resource Core; attach/detach for the global scopes
// reuse the generic /resources/:resourceId/links endpoints above). The cadence
// attach route is the ONLY adapter write route — it validates cadence ownership
// before the Resource Core attach. These paths are distinct from the cadence /
// hearth sub-routers (they own /today, /cadences, /drops, /traces, … not the
// /resources tail), so mount order does not collide.
router.get("/:id/open-hours/resources", requireAuth, ctrl.listOpenHoursResources);
router.get("/:id/open-hours/cadences/:cadenceId/resources", requireAuth, ctrl.listOpenHoursCadenceResources);
router.post("/:id/open-hours/cadences/:cadenceId/resources/:resourceId/links", requireAuth, ctrl.attachOpenHoursCadenceResource);
router.get("/:id/hearth/resources", requireAuth, ctrl.listHearthResources);

export default router;
