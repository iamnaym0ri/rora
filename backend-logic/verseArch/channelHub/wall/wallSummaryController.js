import crypto from "node:crypto";
import { logger } from "../../../shared/logger.js";
import { getChannelHubWallSummary } from "./wallSummaryService.js";
import { CHANNEL_HUB_WALL_LIMITS } from "./wallSummaryLimits.js";
import { decodeChannelHubWallCursor } from "./wallSummaryCursor.js";
import {
  CHANNEL_HUB_WALL_ERROR_CODES,
  ChannelHubWallSummaryError,
  wallSummaryError,
} from "./wallSummaryErrors.js";

function positiveSafeInteger(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return null;
  const numeric = Number(value.trim());
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

function traceId(req, res) {
  const upstream = req.headers?.["x-request-id"];
  if (typeof upstream === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(upstream)) return upstream;
  if (res.locals?.traceId) return String(res.locals.traceId);
  const generated = `tr_${crypto.randomUUID()}`;
  if (res.locals) res.locals.traceId = generated;
  return generated;
}

function durationBucket(elapsedMs) {
  if (elapsedMs < 50) return "lt_50ms";
  if (elapsedMs < 200) return "50_199ms";
  if (elapsedMs < 1000) return "200_999ms";
  return "gte_1000ms";
}

export function parseChannelHubWallSummaryRequest(req) {
  const allowedQueryKeys = new Set(["cursor", "limit"]);
  if (Object.keys(req.query || {}).some((key) => !allowedQueryKeys.has(key))) {
    throw wallSummaryError(
      CHANNEL_HUB_WALL_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid wall summary request",
    );
  }
  const verseId = positiveSafeInteger(req.params?.id);
  const actorUserId = positiveSafeInteger(req.session?.user?.id ?? req.user?.id);
  if (verseId == null) {
    throw wallSummaryError(
      CHANNEL_HUB_WALL_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid wall summary request",
    );
  }
  if (actorUserId == null) {
    throw wallSummaryError("UNAUTHENTICATED", 401, "Authentication required");
  }

  let limit = CHANNEL_HUB_WALL_LIMITS.DEFAULT_PAGE_SIZE;
  if (req.query?.limit != null) {
    limit = positiveSafeInteger(req.query.limit);
    if (limit == null || limit > CHANNEL_HUB_WALL_LIMITS.MAX_PAGE_SIZE) {
      throw wallSummaryError(
        CHANNEL_HUB_WALL_ERROR_CODES.INVALID_REQUEST,
        400,
        "Invalid wall summary request",
      );
    }
  }
  if (Array.isArray(req.query?.cursor) || Array.isArray(req.query?.limit)) {
    throw wallSummaryError(
      CHANNEL_HUB_WALL_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid wall summary request",
    );
  }
  const cursor = decodeChannelHubWallCursor(req.query?.cursor, { verseId });
  return { verseId, actorUserId, cursor, limit };
}

export function makeChannelHubWallSummaryController({
  service = getChannelHubWallSummary,
  log = logger,
  clock = () => Date.now(),
} = {}) {
  return async function channelHubWallSummaryController(req, res) {
    const startedAt = clock();
    const requestTraceId = traceId(req, res);
    try {
      const input = parseChannelHubWallSummaryRequest(req);
      const result = await service(input);
      res.set("Cache-Control", "private, no-store");
      log.info({
        context: "channelHub.wallSummary",
        outcome: "success",
        pageSize: result.meta.pageSize,
        queryCount: result.meta.queryCount,
        omittedCount: result.meta.omittedCount,
        durationBucket: durationBucket(clock() - startedAt),
      }, "Channel Hub wall summary served");
      return res.json(result.summary);
    } catch (error) {
      const mapped = error instanceof ChannelHubWallSummaryError
        ? error
        : wallSummaryError(
            CHANNEL_HUB_WALL_ERROR_CODES.UNAVAILABLE,
            503,
            "Wall summary temporarily unavailable",
          );
      log.warn({
        context: "channelHub.wallSummary",
        outcome: "failure",
        code: mapped.code,
        httpStatus: mapped.httpStatus,
        durationBucket: durationBucket(clock() - startedAt),
      }, "Channel Hub wall summary failed");
      res.set("Cache-Control", "private, no-store");
      return res.status(mapped.httpStatus).json({
        error: mapped.message,
        code: mapped.code,
        traceId: requestTraceId,
      });
    }
  };
}

export const channelHubWallSummaryController = makeChannelHubWallSummaryController();

export const __test = Object.freeze({ durationBucket, positiveSafeInteger, traceId });
