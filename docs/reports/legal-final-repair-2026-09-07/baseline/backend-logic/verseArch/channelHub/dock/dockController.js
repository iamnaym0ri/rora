import crypto from "node:crypto";
import { logger } from "../../../shared/logger.js";
import {
  CHANNEL_HUB_DOCK_ERROR_CODES,
  ChannelHubDockError,
  dockError,
} from "./dockErrors.js";
import { getChannelHubDock } from "./dockService.js";

function positiveSafeInteger(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return null;
  const number = Number(value.trim());
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function traceId(req, res) {
  const upstream = req.headers?.["x-request-id"];
  if (typeof upstream === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(upstream)) return upstream;
  if (res.locals?.traceId) return String(res.locals.traceId);
  const generated = `tr_${crypto.randomUUID()}`;
  if (res.locals) res.locals.traceId = generated;
  return generated;
}

export function parseChannelHubDockRequest(req) {
  if (
    Object.keys(req.query || {}).some((key) => !new Set(["roomId", "channelId"]).has(key))
    || Object.values(req.query || {}).some(Array.isArray)
  ) {
    throw dockError(
      CHANNEL_HUB_DOCK_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid live dock request",
    );
  }
  const verseId = positiveSafeInteger(req.params?.id);
  const actorUserId = positiveSafeInteger(req.session?.user?.id ?? req.user?.id);
  const roomId = positiveSafeInteger(req.query?.roomId);
  const channelId = positiveSafeInteger(req.query?.channelId);
  if (actorUserId == null) throw dockError("UNAUTHENTICATED", 401, "Authentication required");
  if (verseId == null || roomId == null || channelId == null) {
    throw dockError(
      CHANNEL_HUB_DOCK_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid live dock request",
    );
  }
  return { verseId, actorUserId, roomId, channelId };
}

export function makeChannelHubDockController({
  service = getChannelHubDock,
  log = logger,
} = {}) {
  return async function channelHubDockController(req, res) {
    const requestTraceId = traceId(req, res);
    res.set("Cache-Control", "private, no-store");
    try {
      const input = parseChannelHubDockRequest(req);
      const output = await service(input);
      log.info({
        context: "channelHub.dock",
        outcome: "success",
        activityCount: output.projection.activity.length,
        queryCount: output.meta.queryCount,
      }, "Channel Hub live dock served");
      return res.json(output.projection);
    } catch (error) {
      const mapped = error instanceof ChannelHubDockError
        ? error
        : dockError(
            CHANNEL_HUB_DOCK_ERROR_CODES.UNAVAILABLE,
            503,
            "Live dock temporarily unavailable",
          );
      log.warn({
        context: "channelHub.dock",
        outcome: "failure",
        code: mapped.code,
        httpStatus: mapped.httpStatus,
      }, "Channel Hub live dock failed");
      return res.status(mapped.httpStatus).json({
        error: mapped.message,
        code: mapped.code,
        traceId: requestTraceId,
      });
    }
  };
}

export const channelHubDockController = makeChannelHubDockController();
export const __test = Object.freeze({ positiveSafeInteger });
