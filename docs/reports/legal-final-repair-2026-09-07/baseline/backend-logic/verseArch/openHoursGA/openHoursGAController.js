// HYBRID CLUB — Phase 6 Open Hours GA Controller (HTTP boundary)

import { logger } from "../../shared/logger.js";
import * as service from "./openHoursGAService.js";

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
      logger.error({ err, context: `openHoursGA.${label}`, verseId: vid }, `Open Hours GA ${label} failed`);
      return res.status(500).json({ error: "Open Hours GA request failed", code: "INTERNAL" });
    }
  };
}

export const getArchive = guard(async ({ res, vid, uid }) => {
  return send(res, await service.getOpenHoursArchive({ verseId: vid, userId: uid }));
}, "getArchive");

export const getStreak = guard(async ({ res, vid, uid }) => {
  return send(res, await service.getOpenHoursStreak({ verseId: vid, userId: uid }));
}, "getStreak");

export const featureResponse = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.featureResponse({
    verseId: vid,
    userId: uid,
    responseId: req.params.responseId,
    note: req.body?.note || null,
  }));
}, "featureResponse");

export const clearFeaturedResponse = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.clearFeaturedResponse({
    verseId: vid,
    userId: uid,
    featureId: req.params.featureId,
  }));
}, "clearFeaturedResponse");

export const getFeaturedResponseModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await service.getFeaturedResponseModerationTarget({ verseId: vid, featureId: req.params.featureId }));
}, "getFeaturedResponseModerationTarget");
