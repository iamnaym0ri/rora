import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { validate } from "../../middlewares/validate.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import * as verseModel from "../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { VERSE_CAPABILITY, can, resolveVerseActor } from "../authority/verseAuthority.js";
import { operationalCommandResultSchema } from "../schemas/operationalCommandResultSchema.js";
import { operationalTelemetryService } from "./operationalTelemetryService.js";
import {
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
} from "./operationalTelemetryVocabulary.js";

const router = express.Router();

function traceId(req, res) {
  const existing = req.headers["x-request-id"] || req.headers["x-correlation-id"] || res.locals?.traceId;
  if (existing) return String(existing);
  const generated = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  res.locals.traceId = generated;
  return generated;
}

function sendError(res, tid, status, message) {
  return res.status(status).json({ error: message, traceId: tid });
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
    return next();
  };
}

async function resolveAccess({ verseId, userId }) {
  if (!Number.isFinite(verseId) || verseId <= 0) return { ok: false, code: 400, error: "Invalid verse id" };
  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, code: 404, error: "Verse not found" };
  const isOwner = Number(verse.owner_user_id) === Number(userId);
  // VERSE-B6S2: with metadata, so a custom role granting analytics resolves.
  const membership = isOwner ? null : await verseModel.fetchActiveMembership(verseId, userId, { includeMetadata: true });
  if (!isOwner && !membership) return { ok: false, code: 403, error: "Not a member of this verse" };
  const actor = resolveVerseActor({
    viewerUserId: userId,
    ownerUserId: verse.owner_user_id,
    membership,
    customRoles: verse.governance?.roles ?? null,
  });
  return { ok: true, verse, membership, actor };
}

async function resolveScope(verseId) {
  const instance = await getActiveRecipeInstanceForVerse(verseId);
  if (!instance?.id || !instance?.recipe_key) return null;
  return {
    verseId,
    recipeKey: instance.recipe_key,
    recipeInstanceId: instance.id,
  };
}

// The Phase 0 result is client-observed evidence. Always answer 202 after the
// request is authorized/validated; persistence status stays in operator logs
// and never becomes a second user-visible command failure.
router.post(
  "/:id/operational-telemetry/command-results",
  requireAuth,
  rateLimit("v_op_command", 60, 120),
  validate(operationalCommandResultSchema),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = Number(req.user?.id || req.session?.user?.id);
      if (!Number.isFinite(userId)) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      const scope = await resolveScope(verseId);
      if (!scope) {
        logger.warn({ verseId, where: "operationalCommandResult" }, "Command result omitted: active recipe instance unavailable");
        return res.status(202).json({ accepted: true, traceId: tid });
      }
      await operationalTelemetryService.emit({
        ...scope,
        eventName: OPERATIONAL_EVENT_NAME.COMMAND_RESULT,
        targetType: OPERATIONAL_TARGET_TYPE.COMMAND,
        targetKey: req.body.commandId,
        outcome: req.body.state,
        actorUserId: userId,
        actorSubaccountId: access.membership?.subaccount_id || null,
        correlationId: req.body.correlationId,
        durationMs: req.body.durationMs,
        metadata: { reason: req.body.reason || null },
      });
      return res.status(202).json({ accepted: true, traceId: tid });
    } catch (error) {
      logger.error({ err: error, verseId: req.params.id, where: "operationalCommandResult" },
        "Command result telemetry route failed safely");
      return res.status(202).json({ accepted: true, traceId: tid });
    }
  },
);

router.get(
  "/:id/operational-telemetry",
  requireAuth,
  rateLimit("v_op_read", 60, 60),
  async (req, res) => {
    const tid = traceId(req, res);
    try {
      const userId = Number(req.user?.id || req.session?.user?.id);
      if (!Number.isFinite(userId)) return sendError(res, tid, 401, "Unauthorized");
      const verseId = Number(req.params.id);
      const access = await resolveAccess({ verseId, userId });
      if (!access.ok) return sendError(res, tid, access.code, access.error);
      const readScope = req.query.scope === "diagnostics" ? "diagnostics" : "analytics";
      const capability = readScope === "diagnostics"
        ? VERSE_CAPABILITY.DIAGNOSTICS_VIEW
        : VERSE_CAPABILITY.ANALYTICS_VIEW;
      if (!can(access.actor, capability)) return sendError(res, tid, 403, "This actor cannot read these metrics");
      const scope = await resolveScope(verseId);
      if (!scope) return sendError(res, tid, 409, "No active recipe instance");
      const output = await operationalTelemetryService.read({
        ...scope,
        scope: readScope,
        window: ["24h", "7d", "30d", "all"].includes(String(req.query.window))
          ? String(req.query.window)
          : "7d",
      });
      return res.json({ telemetry: output, traceId: tid });
    } catch (error) {
      logger.error({ err: error, verseId: req.params.id, where: "operationalTelemetryRead" },
        "Operational telemetry read route failed");
      return sendError(res, tid, 500, "Failed to read operational telemetry");
    }
  },
);

export default router;

