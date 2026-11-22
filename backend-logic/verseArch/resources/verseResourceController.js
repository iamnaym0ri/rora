// VERSE RESOURCES — R1 Controller (HTTP boundary)
// Mirrors the Open Hours GA controller guard pattern: resolve verseId + userId,
// translate the service `{ ok, httpStatus, code, error }` envelope into JSON,
// and convert thrown errors into a single 500. All routes are verse-scoped by
// :id and authenticated.

import { logger } from "../../shared/logger.js";
import { CACHE_POLICY, CORP, isWriteOnceObjectKey, privateCorpPolicy } from "../../mediaArch/mediaContract.js";
import { restrictionForObject } from "../../mediaArch/mediaRestrictions.js";
import { sendMediaFailure, streamStorageObject } from "../../mediaArch/storageObjectStream.js";
import * as service from "./verseResourceService.js";

function verseId(req) {
  const n = Number(req.params.id);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function userId(req) {
  return req.session?.user?.id || req.user?.id || null;
}

function send(res, result) {
  if (result && result.ok) return res.json(result);
  const status = result?.httpStatus || 400;
  // `details` is additive (VERSE-B6S2 CP-03): the typed refusals carry what the
  // client needs to say why, e.g. `managedBy` or the visibility pair.
  return res.status(status).json({
    error: result?.error || "request failed",
    code: result?.code || "ERROR",
    ...(result?.details ? { details: result.details } : {}),
  });
}

function guard(handler, label) {
  return async (req, res) => {
    const vid = verseId(req);
    if (vid == null) return res.status(400).json({ error: "valid verse id required", code: "BAD_VERSE_ID" });
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized", code: "UNAUTHENTICATED" });
    try {
      return await handler({ req, res, vid, uid });
    } catch (err) {
      logger.error({ err, context: `verseResources.${label}`, verseId: vid }, `Verse resources ${label} failed`);
      return res.status(500).json({ error: "Verse resources request failed", code: "INTERNAL" });
    }
  };
}

export const listResources = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.listResources({ verseId: vid, userId: uid }, req.query || {}));
}, "listResources");

// R3 — Channel Hub runtime adapter read. Returns the resources placed in a
// channel scope as { link, resource } pairs so the runtime shelf gets the
// link id it needs to detach. Permission/visibility/narrow-only access is
// enforced by the service (listScopeResources → canViewResource), so this is
// not a privileged shortcut around the R1 evaluator.
export const listChannelResources = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.listScopeResources({ verseId: vid, userId: uid }, "channel", String(req.params.channelId)));
}, "listChannelResources");

// HC-R2 — Open Hours runtime adapter reads. The recipe-wide materials live in
// the `open_hours/main` scope; cadence-tied materials live in
// `open_hours_cadence/<cadenceId>` and the service validates the cadence belongs
// to this verse (fail closed) before reading. Permission/visibility filtering is
// Resource Core's, exactly like listChannelResources.
export const listOpenHoursResources = guard(async ({ res, vid, uid }) => {
  return send(res, await service.listOpenHoursResources({ verseId: vid, userId: uid }));
}, "listOpenHoursResources");

export const listOpenHoursCadenceResources = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.listOpenHoursCadenceResources({ verseId: vid, userId: uid }, String(req.params.cadenceId)));
}, "listOpenHoursCadenceResources");

// Thin cadence attach adapter — validates cadence ownership before the Resource
// Core attach so a foreign/nonexistent cadence can never get a dangling link.
export const attachOpenHoursCadenceResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.attachOpenHoursCadenceResource(
    { verseId: vid, userId: uid },
    req.params.resourceId,
    String(req.params.cadenceId),
    req.body || {},
  ));
}, "attachOpenHoursCadenceResource");

// HC-R2 — Hearth runtime adapter read. Recipe-wide host-curated room materials
// live in the `hearth/main` scope. No room id route in this phase.
export const listHearthResources = guard(async ({ res, vid, uid }) => {
  return send(res, await service.listHearthResources({ verseId: vid, userId: uid }));
}, "listHearthResources");

export const createResource = guard(async ({ req, res, vid, uid }) => {
  const file = req.file || null;
  // CP-03: a request can't create a row that poses as a managed image or carries
  // an admission marker. Server-side callers (the creation visuals) call the
  // service directly and keep setting their own authority.
  const reservedKey = service.findReservedResourceMetadataKey(req.body?.metadata);
  if (reservedKey) {
    return send(res, {
      ok: false, httpStatus: 422, code: "RESERVED_RESOURCE_METADATA",
      error: `metadata.${reservedKey} is set by Rora and can't be supplied`, details: { key: reservedKey },
    });
  }
  // CP05-RECOVERY-01: an optional Idempotency-Key makes a lost answer settleable.
  const op = await service.resourceOperationFrom(req.get?.("Idempotency-Key"), { verseId: vid, userId: uid, payload: req.body || {}, file });
  if (!op.ok) return send(res, op);
  return send(res, await service.createResource({ verseId: vid, userId: uid }, req.body || {}, file, undefined, { operation: op.operation }));
}, "createResource");

// CP05-RECOVERY-01: the settlement read for a create whose answer was lost.
// Only the caller's own operation is read; nothing about anyone else's leaks.
export const getResourceOperation = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.readResourceOperation({ verseId: vid, userId: uid }, req.params.operationId));
}, "getResourceOperation");

export const getResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.getResource({ verseId: vid, userId: uid }, req.params.resourceId));
}, "getResource");

// R6 — permission-gated file access. Returns a public URL (public/legacy files)
// or a short-lived signed URL (private files) ONLY after the service has run
// canViewResource. No signed URL is ever produced for a viewer who cannot see
// the resource, and the URL is never persisted.
export const getResourceAccess = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.getResourceAccess({ verseId: vid, userId: uid }, req.params.resourceId));
}, "getResourceAccess");

// REFINEMENT List 02 S2 / follow-up 4: may the viewer just authorised keep these
// bytes on their device for a day? Only when they can never change (a resource's
// object is set once at creation and never replaced, and its name is write-once)
// and the object carries no restriction; never a shared cache. A Verse's listing
// pictures (hero, background, banner) are served by `/content`, so this applies
// there exactly as on the rendition gate.
async function deviceCachePolicy(target) {
  const keep = isWriteOnceObjectKey(target.objectKey)
    && !(await restrictionForObject({ bucket: target.bucket, objectKey: target.objectKey }));
  return keep ? CACHE_POLICY.PRIVATE_IMMUTABLE : CACHE_POLICY.PRIVATE;
}

// R6+MG — the byte route for a file resource.
//
// It answers with the bytes rather than with a URL, so a private resource is
// read over a session that is checked on every request instead of over a signed
// Storage URL that is checked once and then travels on its own. The Storage
// hostname, the private bucket and the object key never reach the browser at
// all — the caller names a Verse and a resource, which are facts it already
// knows, and Resource Core decides the rest.
export const getResourceContent = guard(async ({ req, res, vid, uid }) => {
  const result = await service.getResourceContentTarget({ verseId: vid, userId: uid }, req.params.resourceId);
  if (!result?.ok) return send(res, result);

  const { target } = result;
  const isPrivate = target.accessMode === "private";
  try {
    await streamStorageObject({
      req,
      res,
      bucket: target.bucket,
      objectKey: target.objectKey,
      // Scoped to the viewer who was just authorised: never a shared cache. Bytes
      // that can never change may stay on that viewer's device for a day.
      cacheControl: await deviceCachePolicy(target),
      corp: isPrivate ? privateCorpPolicy() : CORP.PUBLIC,
      contentType: target.mimeType || undefined,
      // Resource Core files are documents as often as they are images, and the
      // product opens them in a tab. Inline stays the default so a PDF or a
      // Markdown note still renders; ?dl=1 is the explicit save.
      disposition: String(req.query?.dl || "") === "1"
        ? { type: "attachment", filename: target.originalFilename || target.objectKey }
        : null,
    });
  } catch (error) {
    sendMediaFailure(res, error);
  }
  return undefined;
}, "getResourceContent");

// The managed-image rendition gate.
//
// It used to answer 302 with the access URL. Streaming instead removes the
// redirect hop entirely and, more importantly, makes the byte delivery and the
// authority the same request — the gate re-proves Resource Core visibility and
// then serves, rather than handing out a URL that is checked once.
export const getProfileImageRendition = guard(async ({ req, res, vid, uid }) => {
  const result = await service.getProfileImageRenditionTarget(
    { verseId: vid, userId: uid },
    req.params.resourceId,
    req.params.renditionKey,
  );
  if (!result?.ok) return send(res, result);

  const { target } = result;
  // REFINEMENT List 02 S2: a managed image is a write-once object (a new picture is a new resource, so a new URL),
  // so the viewer just authorised may keep it on their device for a day; never a shared cache, never a restricted one.
  const cacheControl = await deviceCachePolicy(target);
  res.setHeader("Cache-Control", cacheControl);
  // Sibling origins in production: without this, helmet's global `same-origin`
  // CORP blocks the <img> that is the only consumer of this route.
  res.setHeader("Cross-Origin-Resource-Policy", CORP.PUBLIC);
  try {
    await streamStorageObject({
      req,
      res,
      bucket: target.bucket,
      objectKey: target.objectKey,
      cacheControl,
      corp: CORP.PUBLIC,
      contentType: target.mimeType || undefined,
      disposition: null,
    });
  } catch (error) {
    sendMediaFailure(res, error);
  }
  return undefined;
}, "getProfileImageRendition");

export const updateResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.updateResource({ verseId: vid, userId: uid }, req.params.resourceId, req.body || {}));
}, "updateResource");

export const archiveResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.archiveResource({ verseId: vid, userId: uid }, req.params.resourceId));
}, "archiveResource");

export const deleteResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.deleteResource({ verseId: vid, userId: uid }, req.params.resourceId));
}, "deleteResource");

export const listLinks = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.listLinks({ verseId: vid, userId: uid }, req.params.resourceId));
}, "listLinks");

export const attachResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.attachResource({ verseId: vid, userId: uid }, req.params.resourceId, req.body || {}));
}, "attachResource");

export const detachResource = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.detachResource({ verseId: vid, userId: uid }, req.params.resourceId, req.params.linkId));
}, "detachResource");
