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
import { VERSE_CAPABILITY, can, resolveVerseActor } from "./authority/verseAuthority.js";
// SHEET ELIMINATION — the restricted-channels read. The definition of
// "restricted" is derived from the live policy vocabulary rather than restated
// here, so there is one definition and it cannot drift from the CHECK.
import { VERSE_CHANNEL_POLICY_VALUES } from "./verseModel.js";
import { verseModerationReportCreateSchema } from "./schemas/verseModerationReportCreateSchema.js";
import { fileVerseChildSafetyReport, isChildSafetyVerseReason } from "./services/verseChildSafetyReport.js";
import { verseModerationReportPatchSchema } from "./schemas/verseModerationReportPatchSchema.js";
import { verseMemberNoteSchema } from "./schemas/verseMemberNoteSchema.js";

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
  if (isOwner) {
    return {
      ok: true, verse, isOwner: true, role: "owner",
      actor: resolveVerseActor({ viewerUserId: userId, ownerUserId: verse.owner_user_id, membership: null }),
    };
  }
  // VERSE-B6S2: with metadata, so a custom role (e.g. one granting
  // `verse.moderation.review`) resolves; the row is never serialized.
  const membership = await verseModel.fetchActiveMembership(verseId, userId, { includeMetadata: true });
  if (!membership) return { ok: false, code: 403, error: "Not a member of this verse" };
  const actor = resolveVerseActor({
    viewerUserId: userId,
    ownerUserId: verse.owner_user_id,
    membership,
    customRoles: verse.governance?.roles ?? null,
  });
  return { ok: true, verse, isOwner: false, role: actor.role, actor };
}

// COMMAND PANEL V2 — Phase 1. `access.isOwner` already comes from canonical
// `verses.owner_user_id`, so this route family has always honoured a drifted
// owner. What it did NOT share with the panel was the accepted NON-owner set:
// it took `mod | moderator` while the panel ranked five more spellings as
// moderator-equivalent and enabled rows here that answer 403. `resolveAccess`
// now carries the resolved actor and this gate is one shared lookup, so the
// moderation queue answers exactly what the panel showed. (The analytics
// summaries have their own gate since VERSE-B6S2: `canViewAnalytics` below.)
function isOwnerOrMod(access) {
  return can(access?.actor, VERSE_CAPABILITY.MODERATION_REVIEW);
}

// VERSE-B6S2 (android CP04-CONTRACT-01 R1; iMac SR-EE2-01): READING the
// queue is `verse.moderation.review`; DECIDING a report needs review AND
// `verse.moderation.resolve`. The PATCH used the review gate alone, so a
// review-only custom role could decide; S2-9 then checked resolve alone, so a
// resolve-only role could decide a report it can't read. Both now need both.
// The built-in moderator holds both, so nothing changes for it.
function decisionRefusal(access) {
  if (!can(access?.actor, VERSE_CAPABILITY.MODERATION_REVIEW)) return "MODERATION_REVIEW_REQUIRED";
  if (!can(access?.actor, VERSE_CAPABILITY.MODERATION_RESOLVE)) return "MODERATION_RESOLVE_REQUIRED";
  return null;
}

// VERSE-B6S2 (CP04-AUTH-ANALYTICS-01, coordinator under O15: each Insights part
// is gated by its own permission). The analytics summaries are
// `verse.analytics.view`, not the moderation review gate they used to share.
// Owner and mod hold both, member and guest neither, so no built-in role gains
// or loses anything; only custom roles now get what their switches say.
function canViewAnalytics(access) {
  return can(access?.actor, VERSE_CAPABILITY.ANALYTICS_VIEW);
}
const ANALYTICS_REFUSAL = Object.freeze({
  error: "You don't have permission to read this Verse's analytics",
  code: "ANALYTICS_VIEW_REQUIRED",
  reason: "not_authorized",
});

// A stable `reason` for every refusal the report service returns, so a client
// words it without reading the English `error`. The service's strings are the
// server's own; this maps them once, here.
function reportRefusalReason(result) {
  if (result?.reason) return String(result.reason);
  const status = Number(result?.code) || 500;
  const text = String(result?.error || "").toLowerCase();
  if (status === 503) return "unavailable";
  if (status >= 500) return "lookup_failed";
  if (status === 409 && text.startsWith("cannot transition")) return "invalid_transition";
  if (status === 403 && text.includes("escalated")) return "owner_only";
  if (status === 404 && text.includes("report not found")) return "report_not_found";
  if (status === 403 && text.includes("report not in this verse")) return "report_not_found";
  if (status === 404 || (status === 403 && /not in (this verse|supplied)|binding unavailable/.test(text))) return "target_not_found";
  if (status === 403) return "not_authorized";
  if (status === 400) return "invalid_request";
  return "refused";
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

      // CS-3 follow-up (contract report-reasons-2026-10-31.2): a child-safety reason never becomes a Verse
      // moderation report; it is filed through the restricted global child-safety flow instead.
      if (isChildSafetyVerseReason(req.body.reason)) {
        const routed = await fileVerseChildSafetyReport({ verseId, reporterUserId: userId, body: req.body });
        if (!routed.ok) {
          return res.status(routed.code).json({ error: routed.error, code: routed.status, available: true, traceId: tid });
        }
        return res.status(201).json({ childSafety: true, reportId: routed.reportId, status: routed.reportStatus, available: true, traceId: tid });
      }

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
          reason: reportRefusalReason(result),
          available: result.available !== false,
          traceId: tid,
        });
      }
      // A duplicate is the member's own still-open report of the same target:
      // 200 with that report, never a second filing (VERSE-B6 1.23).
      return res.status(result.duplicate ? 200 : 201).json({
        report: moderationService.projectVerseReportForQueue(result.report, userId),
        ...(result.duplicate ? { duplicate: true } : {}),
        available: true,
        traceId: tid,
      });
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
        return res.status(403).json({ error: "Only owner or mod can view the queue", code: "MODERATION_REVIEW_REQUIRED", reason: "not_authorized", traceId: tid });
      }

      const result = await moderationService.listReports({
        verseId,
        status: req.query.status || null,
        targetType: req.query.target_type || null,
        channelId: req.query.channel_id || null,
        limit: req.query.limit || 50,
        beforeId: req.query.cursor || null,
      });
      // VERSE-B6 D-RECOVERY-01: a failed read is not an empty queue.
      if (result.error === "read_failed") {
        return res.status(503).json({ error: "Reports could not be read", code: "REPORTS_READ_FAILED", traceId: tid });
      }
      return res.json({
        reports: (result.reports || []).map((row) => moderationService.projectVerseReportForQueue(row, userId)).filter(Boolean),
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

// ─── GET /verses/:id/moderation/reports/:reportId ───────────────────
// VERSE-B6 D-RECOVERY-01: the current state of ONE report, for a client that
// must learn whether its decision committed (a lost PATCH answer). Same gate
// and projection as the queue; 404 when the id is not this Verse's report.
router.get(
  "/:id/moderation/reports/:reportId",
  requireAuth,
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const reportId = Number(req.params.reportId);
      if (!Number.isSafeInteger(reportId) || reportId <= 0) return sendError(res, tid, 400, "Invalid report id");
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!isOwnerOrMod(access)) {
        return res.status(403).json({ error: "Only owner or mod can view the queue", code: "MODERATION_REVIEW_REQUIRED", reason: "not_authorized", traceId: tid });
      }
      const result = await moderationService.getReport({ verseId, reportId });
      if (result.error === "read_failed") {
        return res.status(503).json({ error: "Report could not be read", code: "REPORT_READ_FAILED", traceId: tid });
      }
      if (!result.report) {
        return res.status(404).json({ error: "Report not found", code: "REPORT_NOT_FOUND", available: result.available !== false, traceId: tid });
      }
      return res.json({
        report: moderationService.projectVerseReportForQueue(result.report, userId),
        available: true,
        traceId: tid,
      });
    } catch (err) {
      logger.error({ err, where: "getReport" }, "moderation get report failed");
      return sendError(res, tid, 500, "Failed to read report");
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
      const refusedCode = decisionRefusal(access);
      if (refusedCode) {
        return res.status(403).json({ error: "Only owner or mod can update reports", code: refusedCode, reason: "not_authorized", traceId: tid });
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
          reason: reportRefusalReason(result),
          // VERSE-B6S2 (SR-S214-01): a typed refusal (nothing written) carries its code.
          ...(result.errorCode ? { code: result.errorCode } : {}),
          // VERSE-B6S2 (iMac SR-EE2-02): someone else's committed decision, read
          // fresh. Nothing was written; the client shows this report.
          ...(result.conflictCode ? { code: result.conflictCode, report: moderationService.projectVerseReportForQueue(result.report, userId) } : {}),
          available: result.available !== false,
          traceId: tid,
        });
      }
      // H13 REPAIR — the route used to drop `result.resourceModeration`.
      //
      // `patchReport` applies the resource removal fail-soft (the report
      // transition is primary) and RETURNS what happened. This response omitted
      // it, so a removal that failed left the service with the truth, the route
      // discarding it, and the sheet reloading a report marked "resolved" while
      // the reported content stayed live. The operator believed harmful content
      // was gone. That is the difference between `completed` and
      // `partially_applied`, and the boundary is where it was being erased.
      return res.json({
        report: moderationService.projectVerseReportForQueue(result.report, userId),
        resourceModeration: result.resourceModeration ?? null,
        // VERSE-B6S2: the same decision sent again (a lost answer) changes nothing.
        ...(result.replayed ? { replayed: true } : {}),
        available: true,
        traceId: tid,
      });
    } catch (err) {
      logger.error({ err, where: "patchReport" }, "moderation patch report failed");
      return sendError(res, tid, 500, "Failed to update report");
    }
  },
);

// ─── GET /verses/:id/channels/restricted ────────────────────────────
//
// SHEET ELIMINATION. The one surface the declaration vocabulary could not
// express: a flat-map over rooms with a disjunctive predicate. Rather than give
// the renderer a predicate language for a single row in a single recipe, the
// predicate moves to the server, where the policy vocabulary already lives.
//
// AND THE OLD PREDICATE WAS WRONG. `RestrictedChannelsSheet` asked for channels
// whose read or write policy is not `'public'`, defaulting an absent value to
// `'public'`. There is no `'public'`: the live CHECK on both columns is
// `members | mod | owner`, and it was measured on 2026-08-21 as exactly that.
// So every channel satisfied "not public" and the sheet listed ALL 125 live
// channels under the heading "Channels with non-public read or write policies".
//
// The honest definition, taken from the vocabulary rather than invented beside
// it: `members` is the widest value either column can hold, so a channel is
// restricted when either column is narrower than that. On the same data that
// is 49 of 125.
//
// Authorization is unchanged from the sheet: owner only. `resolveAccess` is the
// same helper every route in this file uses, so a drifted owner is honoured and
// a non-member gets the same 403 they always did.
const CHANNEL_POLICY_BASELINE = "members";

router.get(
  "/:id/channels/restricted",
  requireAuth,
  rateLimit("v_restricted_channels", 60, 60),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!access.isOwner) {
        return sendError(res, tid, 403, "Only the verse owner can review restricted channels");
      }

      // Fail closed if the baseline ever stops being a legal value: a typo here
      // would otherwise mark every channel restricted, which is the exact defect
      // this route replaces.
      const legal = VERSE_CHANNEL_POLICY_VALUES.read_policy;
      if (!legal.includes(CHANNEL_POLICY_BASELINE)
        || !VERSE_CHANNEL_POLICY_VALUES.write_policy.includes(CHANNEL_POLICY_BASELINE)) {
        logger.error({ where: "listRestrictedChannels" }, "policy baseline is not a legal value");
        return res.json({ channels: [], available: false, reason: "Channel policy vocabulary is unreadable.", traceId: tid });
      }

      const rows = await verseModel.listVerseChannelsForVerse({ verseId });
      const channels = rows
        .filter((row) => {
          const read = String(row?.read_policy || CHANNEL_POLICY_BASELINE);
          const write = String(row?.write_policy || CHANNEL_POLICY_BASELINE);
          return read !== CHANNEL_POLICY_BASELINE || write !== CHANNEL_POLICY_BASELINE;
        })
        .map((row) => ({
          id: row.id,
          label: `#${row.name || row.slug || row.id}`,
          room_id: row.room_id,
          read_policy: row.read_policy || CHANNEL_POLICY_BASELINE,
          write_policy: row.write_policy || CHANNEL_POLICY_BASELINE,
          summary: `read ${row.read_policy || CHANNEL_POLICY_BASELINE} · write ${row.write_policy || CHANNEL_POLICY_BASELINE}`,
        }));

      return res.json({ channels, baseline: CHANNEL_POLICY_BASELINE, available: true, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "listRestrictedChannels" }, "restricted channels read failed");
      return sendError(res, tid, 500, "Failed to list restricted channels");
    }
  },
);

// ─── GET /verses/:id/audit/events ──────────────────────────────────
router.get(
  "/:id/audit/events",
  requireAuth,
  rateLimit("v_audit_read", 60, 60),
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

      // VERSE-B6S2 (R3): one member's history (notes and moderation of them),
      // paged to the end with `cursor`, instead of filtering the latest 100.
      const rawSub = req.query.subaccount_id;
      const subaccountId = rawSub != null && rawSub !== "" ? Number(rawSub) : null;
      if (subaccountId != null && (!Number.isSafeInteger(subaccountId) || subaccountId <= 0)) {
        return res.status(400).json({ error: "Invalid subaccount id", code: "INVALID_REQUEST", reason: "invalid_request", traceId: tid });
      }
      const result = await auditService.listVerseAuditEvents({
        verseId,
        eventType: req.query.type || null,
        targetSubaccountId: subaccountId,
        limit: req.query.limit || 50,
        beforeId: req.query.cursor || null,
      });
      // A failed read is not an empty history.
      if (result.error === "read_failed") {
        return res.status(503).json({ error: "Audit history could not be read", code: "AUDIT_READ_FAILED", reason: "unavailable", traceId: tid });
      }
      return res.json({
        events: result.events,
        nextCursor: result.nextCursor,
        // `complete`: no older event matches this filter (the window reached the start).
        complete: result.available !== false && result.nextCursor == null,
        filter: { type: req.query.type || null, subaccountId },
        available: result.available,
        error: result.error || null,
        traceId: tid,
      });
    } catch (err) {
      logger.error({ err, where: "listAuditEvents" }, "audit list failed");
      return sendError(res, tid, 500, "Failed to list audit events");
    }
  },
);

// Command Panel V2, Phase 4 — owner notes reuse the durable audit stream;
// there is deliberately no new column/table. Target membership is resolved
// server-side (including a historical kicked/banned row), and failed audit
// persistence is reported as failure rather than a false saved state.
router.post(
  "/:id/members/:subaccountId/notes",
  requireAuth,
  rateLimit("v_member_note", 3600, 30),
  validate(verseMemberNoteSchema),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = req.user?.id;
      if (!userId) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const subaccountId = Number(req.params.subaccountId);
      if (!Number.isFinite(subaccountId)) return sendError(res, tid, 400, "Invalid subaccount id");
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      if (!access.isOwner) return sendError(res, tid, 403, "Only the verse owner can add member notes");

      const membership = (await verseModel.fetchActiveMembershipBySubAccId({ verseId, subAccId: subaccountId }))
        || (typeof verseModel.fetchMembershipBySubAccId === "function"
          ? await verseModel.fetchMembershipBySubAccId({ verseId, subAccId: subaccountId })
          : null);
      if (!membership) return sendError(res, tid, 404, "Target membership not found");

      const recorded = await auditService.recordVerseAuditEvent({
        verseId,
        actorUserId: userId,
        eventType: "member.note",
        entityType: "verse_membership",
        entityId: String(membership.id),
        summary: "Owner added a member note",
        metadata: {
          action: "note",
          target_subaccount_id: membership.subaccount_id,
          target_user_id: membership.user_id,
          note: req.body.note,
        },
      });
      if (!recorded.recorded) {
        return sendError(
          res,
          tid,
          recorded.available === false ? 503 : 500,
          "Member note could not be saved",
        );
      }
      return res.status(201).json({ ok: true, auditEventId: recorded.id, traceId: tid });
    } catch (err) {
      logger.error({ err, where: "createMemberNote" }, "member note write failed");
      return sendError(res, tid, 500, "Member note could not be saved");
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
      if (!canViewAnalytics(access)) {
        return res.status(403).json({ ...ANALYTICS_REFUSAL, traceId: tid });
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
      if (!canViewAnalytics(access)) {
        return res.status(403).json({ ...ANALYTICS_REFUSAL, traceId: tid });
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
