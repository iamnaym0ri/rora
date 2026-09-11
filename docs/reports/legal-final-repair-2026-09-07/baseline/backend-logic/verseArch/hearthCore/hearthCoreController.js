// HYBRID CLUB — Phase 3 Hearth Core Controller (HTTP boundary)
// Owner: maps the Ambient-Room-State + Presence-Trace service results to HTTP
//   and exposes ONE combined lounge read the frontend consumes. Every route is
//   verse-scoped by `:id` (the verseId) and authed; the services enforce the
//   instance-native permission matrix (owner sets mood; member leaves trace).

import { logger } from "../../shared/logger.js";
import * as ambient from "../ambientRoomState/ambientRoomStateService.js";
import * as trace from "../presenceTrace/presenceTraceService.js";
import * as hearthGA from "../hearthGA/hearthGAService.js";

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
      logger.error({ err, context: `hearthCore.${label}`, verseId: vid }, `Hearth Core ${label} failed`);
      return res.status(500).json({ error: "Hearth Core request failed", code: "INTERNAL" });
    }
  };
}

// ─── Combined lounge read (ambient + presence/traces + analytics) ────────────
export const getHearthLounge = guard(async ({ res, vid, uid }) => {
  const [amb, summary, ambAnalytics, traceAnalytics, moodComplete, ga] = await Promise.all([
    ambient.getResolvedAmbient({ verseId: vid, kind: "mood" }),
    trace.getPresenceTraceSummary({ verseId: vid, userId: uid }),
    ambient.getAmbientAnalytics({ verseId: vid }),
    trace.getTraceAnalytics({ verseId: vid }),
    ambient.isMoodSetComplete({ verseId: vid }),
    hearthGA.getHearthGAState({ verseId: vid, userId: uid }),
  ]);
  // Viewer permissions are resolved by the trace summary's instance load; ask
  // ambient for the canManage flag via a cheap membership echo on the summary.
  return res.json({
    ok: true,
    ambient: amb.ok ? { state: amb.ambient, tokens: amb.tokens, baseAccent: amb.baseAccent, contrastGuarded: amb.contrastGuarded } : { state: null, tokens: {} },
    presence: summary.ok ? {
      recentTraces: summary.recentTraces,
      latestByMember: summary.latestByMember,
      traceMemberCount: summary.traceMemberCount,
      activeMemberCount: summary.activeMemberCount,
      supportState: summary.supportState,
    } : { recentTraces: [], latestByMember: [], traceMemberCount: 0, activeMemberCount: 0 },
    viewer: {
      ...(summary.ok ? summary.viewer : { isMember: false, canManage: false, canLeaveTrace: false, subaccountId: null }),
      ...(ga.ok ? {
        canManage: ga.viewer.canManage,
        canDrop: ga.viewer.canDrop,
        dropSubaccountId: ga.viewer.subaccountId,
      } : {}),
    },
    drops: ga.ok ? ga.drops : [],
    pinnedDrop: ga.ok ? ga.pinnedDrop : { pin: null, target: null, hiddenTarget: false },
    supportState: ga.ok ? ga.supportState : null,
    hostSteward: ga.ok ? ga.hostSteward : null,
    analytics: {
      ...(ambAnalytics.ok ? ambAnalytics.summary : {}),
      ...(traceAnalytics.ok ? traceAnalytics.summary : {}),
      ...(ga.ok ? ga.analytics : {}),
    },
    setup: {
      moodSetComplete: moodComplete.complete === true,
      ...(ga.ok ? ga.setup : {}),
    },
  });
}, "getHearthLounge");

// ─── Ambient ──────────────────────────────────────────────────────────────────
export const getAmbient = guard(async ({ res, vid }) => {
  return send(res, await ambient.getResolvedAmbient({ verseId: vid, kind: "mood" }));
}, "getAmbient");

export const setMood = guard(async ({ req, res, vid, uid }) => {
  const { label, warmth, accent, kind } = req.body || {};
  return send(res, await ambient.setAmbientState({ verseId: vid, userId: uid, kind: kind || "mood", label, warmth, accent }));
}, "setMood");

export const acceptSuggestedMood = guard(async ({ req, res, vid, uid }) => {
  const { label, warmth, accent } = req.body || {};
  return send(res, await ambient.acceptSuggestedMood({ verseId: vid, userId: uid, label, warmth, accent }));
}, "acceptSuggestedMood");

export const getAmbientModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await ambient.getAmbientModerationTarget({ verseId: vid, kind: req.query?.kind || "mood" }));
}, "getAmbientModerationTarget");

// ─── Traces ─────────────────────────────────────────────────────────────────
export const listTraces = guard(async ({ res, vid, uid }) => {
  return send(res, await trace.listRecentTraces({ verseId: vid, userId: uid }));
}, "listTraces");

export const leaveTrace = guard(async ({ req, res, vid, uid }) => {
  const { kind, note, surfaceRef, surface_ref } = req.body || {};
  return send(res, await trace.leaveTrace({ verseId: vid, userId: uid, kind, note, surfaceRef: surfaceRef || surface_ref || null }));
}, "leaveTrace");

export const editTrace = guard(async ({ req, res, vid, uid }) => {
  return send(res, await trace.editOwnTrace({ verseId: vid, userId: uid, traceId: req.params.traceId, note: req.body?.note }));
}, "editTrace");

export const deleteTrace = guard(async ({ req, res, vid, uid }) => {
  return send(res, await trace.deleteOwnTrace({ verseId: vid, userId: uid, traceId: req.params.traceId }));
}, "deleteTrace");

export const featureTrace = guard(async ({ req, res, vid, uid }) => {
  return send(res, await trace.featureTrace({ verseId: vid, userId: uid, traceId: req.params.traceId }));
}, "featureTrace");

export const hideTrace = guard(async ({ req, res, vid, uid }) => {
  return send(res, await trace.hideTrace({ verseId: vid, userId: uid, traceId: req.params.traceId }));
}, "hideTrace");

export const pruneTraces = guard(async ({ res, vid, uid }) => {
  return send(res, await trace.pruneExpiredTraces({ verseId: vid, userId: uid }));
}, "pruneTraces");

export const getTraceModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await trace.getTraceModerationTarget({ verseId: vid, traceId: req.params.traceId }));
}, "getTraceModerationTarget");

// ─── Phase 4 Hearth GA: Soft Drops + Pinned Drop + Host Steward ─────────────
export const listDrops = guard(async ({ req, res, vid, uid }) => {
  const limit = req.query?.limit ? Number(req.query.limit) : undefined;
  return send(res, await hearthGA.listDrops({ verseId: vid, userId: uid, limit }));
}, "listDrops");

export const createDrop = guard(async ({ req, res, vid, uid }) => {
  const { kind, body, url } = req.body || {};
  return send(res, await hearthGA.createDrop({ verseId: vid, userId: uid, kind, body, url }));
}, "createDrop");

export const editDrop = guard(async ({ req, res, vid, uid }) => {
  const { kind, body, url } = req.body || {};
  return send(res, await hearthGA.editOwnDrop({ verseId: vid, userId: uid, dropId: req.params.dropId, kind, body, url }));
}, "editDrop");

export const deleteDrop = guard(async ({ req, res, vid, uid }) => {
  return send(res, await hearthGA.deleteOwnDrop({ verseId: vid, userId: uid, dropId: req.params.dropId }));
}, "deleteDrop");

export const acceptSuggestedDrop = guard(async ({ req, res, vid, uid }) => {
  const { kind, body, url } = req.body || {};
  return send(res, await hearthGA.acceptSuggestedDrop({ verseId: vid, userId: uid, kind, body, url }));
}, "acceptSuggestedDrop");

export const hideDrop = guard(async ({ req, res, vid, uid }) => {
  return send(res, await hearthGA.hideDrop({ verseId: vid, userId: uid, dropId: req.params.dropId }));
}, "hideDrop");

export const getDropModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await hearthGA.getDropModerationTarget({ verseId: vid, dropId: req.params.dropId }));
}, "getDropModerationTarget");

export const getPinnedDrop = guard(async ({ res, vid, uid }) => {
  return send(res, await hearthGA.getPinnedDrop({ verseId: vid, userId: uid }));
}, "getPinnedDrop");

export const pinTarget = guard(async ({ req, res, vid, uid }) => {
  const { targetType, target_type, targetId, target_id, label } = req.body || {};
  return send(res, await hearthGA.pinTarget({
    verseId: vid,
    userId: uid,
    targetType: targetType || target_type,
    targetId: targetId || target_id,
    label,
  }));
}, "pinTarget");

export const unpin = guard(async ({ req, res, vid, uid }) => {
  return send(res, await hearthGA.unpin({ verseId: vid, userId: uid, pinId: req.params.pinId || null }));
}, "unpin");

export const getHostSteward = guard(async ({ res, vid, uid }) => {
  return send(res, await hearthGA.getHostSteward({ verseId: vid, userId: uid }));
}, "getHostSteward");
