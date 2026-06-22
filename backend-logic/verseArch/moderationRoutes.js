// parking2 §6 — Channel Hub trust/ops routes.
//
// Mounted by verseController.js as a sub-router under /verses. Keeps
// these handlers out of the 14k-line verseService.js so the new
// moderation/audit/analytics surface stays readable.
//
// All routes require `requireAuth`. Per-route permission gating
// (owner / mod / member) is enforced after verse lookup.

import express from "express";
import requireAuth from "../middlewares/requireAuth.js";
import { validate } from "../middlewares/validate.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";

import * as verseModel from "./verseModel.js";
import * as moderationService from "./services/verseModerationService.js";
import * as auditService from "./services/auditService.js";
import * as analyticsService from "./services/verseAnalyticsService.js";
import { verseModerationReportCreateSchema } from "./schemas/verseModerationReportCreateSchema.js";
import { verseModerationReportPatchSchema } from "./schemas/verseModerationReportPatchSchema.js";

const router = express.Router();

// ─── Local helpers (mirror verseService.js shape) ───────────────────

function traceId(req, res) {
  const fromHeader =
    req.headers["x-request-id"] ||
    req.headers["x-correlation-id"];
  if (fromHeader) return String(fromHeader);
  if (res?.locals?.traceId) return res.locals.traceId;
  const gen = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  if (res?.locals) res.locals.traceId = gen;
  return gen;
}

function sendError(res, tid, status, message) {
  return res.status(status).json({ error: message, traceId: tid });
}

async function resolveAccess({ verseId, userId }) {
  if (!Number.isFinite(verseId)) return { ok: false, code: 400, error: "Invalid verse id" };
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  const isOwner = Number(verse.owner_user_id) === Number(userId);
  if (isOwner) return { ok: true, verse, isOwner: true, role: "owner" };
  const membership = await verseModel.fetchActiveMembership(verseId, userId);
  if (!membership) return { ok: false, code: 403, error: "Not a member of this verse" };
  const role = String(membership.role || "member").toLowerCase();
  return { ok: true, verse, isOwner: false, role };
}

function isOwnerOrMod(access) {
  return access.isOwner || access.role === "mod" || access.role === "moderator";
}

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({
      key: `${prefix}:${userId}:${req.params.id || "v"}`,
      windowSec,
      limit,
    });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

// ─── POST /verses/:id/moderation/reports ────────────────────────────
router.post(
  "/:id/moderation/reports",
  requireAuth,
  rateLimit("v_mod_report", 3600, 10),
  validate(verseModerationReportCreateSchema),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);

      const result = await moderationService.createReport({
        verseId,
        reporterUserId: userId,
        // R4 — reporter role gates resource viewability in the service resolver.
        reporterRole: access.role || (access.isOwner ? "owner" : "member"),
        body: req.body,
      });
      if (!result.ok) {
        return res.status(result.code || 500).json({
          error: result.error || "Failed to create report",
          available: result.available !== false,
          traceId: tid,
        });
      }
      return res.status(201).json({ report: result.report, available: true, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "createReport" }, "moderation create report failed");
      return sendError(res, tid, 500, "Failed to create report");
    }
  },
);

// ─── GET /verses/:id/moderation/reports ─────────────────────────────
router.get(
  "/:id/moderation/reports",
  requireAuth,
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!isOwnerOrMod(access)) {
        return sendError(res, tid, 403, "Only owner or mod can view the queue");
      }

      const result = await moderationService.listReports({
        verseId,
        status: req.query.status || null,
        targetType: req.query.target_type || null,
        channelId: req.query.channel_id || null,
        limit: req.query.limit || 50,
        beforeId: req.query.cursor || null,
      });
      return res.json({
        reports: result.reports,
        nextCursor: result.nextCursor,
        available: result.available,
        traceId: tid,
      });
    } catch (err) {
      logger.error({ err, where: "listReports" }, "moderation list reports failed");
      return sendError(res, tid, 500, "Failed to list reports");
    }
  },
);

// ─── PATCH /verses/:id/moderation/reports/:reportId ─────────────────
router.patch(
  "/:id/moderation/reports/:reportId",
  requireAuth,
  validate(verseModerationReportPatchSchema),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const reportId = Number(req.params.reportId);
      if (!Number.isFinite(reportId)) return sendError(res, tid, 400, "Invalid report id");
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!isOwnerOrMod(access)) {
        return sendError(res, tid, 403, "Only owner or mod can update reports");
      }

      const result = await moderationService.patchReport({
        verseId,
        reportId,
        actorUserId: userId,
        isOwner: access.isOwner,
        body: req.body,
      });
      if (!result.ok) {
        return res.status(result.code || 500).json({
          error: result.error || "Failed to update report",
          available: result.available !== false,
          traceId: tid,
        });
      }
      return res.json({ report: result.report, available: true, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "patchReport" }, "moderation patch report failed");
      return sendError(res, tid, 500, "Failed to update report");
    }
  },
);

// ─── GET /verses/:id/audit/events ──────────────────────────────────
router.get(
  "/:id/audit/events",
  requireAuth,
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      // Owner-only per parking2 §10. Mods can be granted later.
      if (!access.isOwner) return sendError(res, tid, 403, "Only owner can read audit history");

      const result = await auditService.listVerseAuditEvents({
        verseId,
        eventType: req.query.type || null,
        limit: req.query.limit || 50,
        beforeId: req.query.cursor || null,
      });
      return res.json({
        events: result.events,
        nextCursor: result.nextCursor,
        available: result.available,
        traceId: tid,
      });
    } catch (err) {
      logger.error({ err, where: "listAuditEvents" }, "audit list failed");
      return sendError(res, tid, 500, "Failed to list audit events");
    }
  },
);

// ─── GET /verses/:id/analytics/summary ─────────────────────────────
router.get(
  "/:id/analytics/summary",
  requireAuth,
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!isOwnerOrMod(access)) {
        return sendError(res, tid, 403, "Only owner or mod can read analytics");
      }
      const summary = await analyticsService.getVerseAnalyticsSummary({
        verseId,
        window: req.query.window || "7d",
      });
      return res.json({ summary, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "verseAnalyticsSummary" }, "analytics summary failed");
      return sendError(res, tid, 500, "Failed to read analytics");
    }
  },
);

// ─── GET /verses/:id/channels/:channelId/analytics ─────────────────
router.get(
  "/:id/channels/:channelId/analytics",
  requireAuth,
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const channelId = Number(req.params.channelId);
      if (!Number.isFinite(channelId)) return sendError(res, tid, 400, "Invalid channel id");
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!isOwnerOrMod(access)) {
        return sendError(res, tid, 403, "Only owner or mod can read analytics");
      }
      // Validate channel belongs to this verse.
      const { data: chan } = await supabase
        .from("verse_chat_channels")
        .select("id, verse_id")
        .eq("id", channelId)
        .maybeSingle();
      if (!chan || Number(chan.verse_id) !== Number(verseId)) {
        return sendError(res, tid, 404, "Channel not found in this verse");
      }
      const summary = await analyticsService.getChannelAnalyticsSummary({
        verseId,
        channelId,
        window: req.query.window || "7d",
      });
      return res.json({ summary, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "channelAnalyticsSummary" }, "channel analytics summary failed");
      return sendError(res, tid, 500, "Failed to read channel analytics");
    }
  },
);

export default router;
