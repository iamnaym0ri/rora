// HYBRID CLUB — Phase 5 Open Hours Cadence Controller (HTTP boundary)
// Owner: maps the Cadence service results to HTTP and exposes ONE combined
//   "Open Hours Today" read the frontend consumes. Every route is verse-scoped
//   by `:id` (the verseId) and authed; the service enforces the instance-native
//   permission matrix (owner/cohost manage cadence; member responds via the
//   Prompt Engine). There is NO ungated scheduler-tick HTTP endpoint — the
//   recurring runner is the callable script + the lazy heal inside the lounge
//   read; the owner's "start now" goes through force-open (owner-gated).

import { logger } from "../../shared/logger.js";
import * as service from "./cadenceService.js";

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
      logger.error({ err, context: `cadence.${label}`, verseId: vid }, `Open Hours Cadence ${label} failed`);
      return res.status(500).json({ error: "Open Hours Cadence request failed", code: "INTERNAL" });
    }
  };
}

// ─── Combined Open Hours Today read (live ritual + countdown + This Week) ─────
export const getToday = guard(async ({ res, vid, uid }) => {
  return send(res, await service.getOpenHoursTodayState({ verseId: vid, userId: uid }));
}, "getToday");

export const getThisWeek = guard(async ({ res, vid }) => {
  return send(res, await service.getThisWeekSchedule({ verseId: vid }));
}, "getThisWeek");

export const getLiveRitual = guard(async ({ res, vid }) => {
  return send(res, await service.getLiveRitualForVerse({ verseId: vid }));
}, "getLiveRitual");

export const listCadences = guard(async ({ res, vid }) => {
  return send(res, await service.getCadencesForVerse({ verseId: vid }));
}, "listCadences");

export const getActiveCadence = guard(async ({ res, vid }) => {
  return send(res, await service.getActiveCadenceForVerse({ verseId: vid }));
}, "getActiveCadence");

export const getAnalytics = guard(async ({ res, vid }) => {
  return send(res, await service.getCadenceAnalytics({ verseId: vid }));
}, "getAnalytics");

export const getSupportState = guard(async ({ res, vid }) => {
  return send(res, await service.getCadenceSupportState({ verseId: vid }));
}, "getSupportState");

// ─── Owner / cohost cadence lifecycle ────────────────────────────────────────
export const createCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.createCadence({ verseId: vid, userId: uid, config: req.body || {} }));
}, "createCadence");

export const updateCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.updateCadence({ verseId: vid, userId: uid, cadenceId: req.params.cadenceId, patch: req.body || {} }));
}, "updateCadence");

export const pauseCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.pauseCadence({ verseId: vid, userId: uid, cadenceId: req.params.cadenceId }));
}, "pauseCadence");

export const resumeCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.resumeCadence({ verseId: vid, userId: uid, cadenceId: req.params.cadenceId }));
}, "resumeCadence");

export const skipCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.skipNextCadence({ verseId: vid, userId: uid, cadenceId: req.params.cadenceId }));
}, "skipCadence");

export const forceOpenCadence = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.forceOpenCadence({ verseId: vid, userId: uid, cadenceId: req.params.cadenceId }));
}, "forceOpenCadence");

export const getCadenceModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await service.getCadenceModerationTarget({ verseId: vid, cadenceId: req.params.cadenceId }));
}, "getCadenceModerationTarget");
