// CROSS-VERSE RESOURCE PACKS — XR-R1 Controller (HTTP boundary)
// Mirrors the Resource Core controller guard pattern: resolve verseId + userId,
// translate the service `{ ok, httpStatus, code, error }` envelope into JSON,
// and convert thrown errors into a single 500. All routes are verse-scoped by
// :id, authenticated, and manager-gated by the service.

import { logger } from "../../shared/logger.js";
import * as service from "./resourcePackService.js";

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
  return res.status(status).json({ error: result?.error || "request failed", code: result?.code || "ERROR" });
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
      logger.error({ err, context: `resourcePacks.${label}`, verseId: vid }, `Resource packs ${label} failed`);
      return res.status(500).json({ error: "Resource packs request failed", code: "INTERNAL" });
    }
  };
}

export const listResourcePacks = guard(async ({ res, vid, uid }) => {
  return send(res, await service.listResourcePacks({ verseId: vid, userId: uid }));
}, "listResourcePacks");

export const previewResourcePack = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.previewResourcePack({ verseId: vid, userId: uid }, String(req.params.packSlug), req.query || {}));
}, "previewResourcePack");

export const importResourcePack = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.importResourcePack({ verseId: vid, userId: uid }, String(req.params.packSlug), req.body || {}));
}, "importResourcePack");

export const listResourceImports = guard(async ({ res, vid, uid }) => {
  return send(res, await service.listResourceImports({ verseId: vid, userId: uid }));
}, "listResourceImports");
