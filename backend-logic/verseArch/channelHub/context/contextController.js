import crypto from "node:crypto";
import { logger } from "../../../shared/logger.js";
import { CHANNEL_HUB_CONTEXT_LIMITS } from "./contextLimits.js";
import {
  CHANNEL_HUB_CONTEXT_ERROR_CODES,
  ChannelHubContextError,
  contextError,
} from "./contextErrors.js";
import { decodeChannelHubContextCursor } from "./contextCursor.js";
import { channelHubContextService } from "./contextService.js";

function positiveSafeInteger(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return null;
  const numeric = Number(value.trim());
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

function requestTraceId(req, res) {
  const upstream = req.headers?.["x-request-id"];
  if (typeof upstream === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(upstream)) return upstream;
  if (res.locals?.traceId) return String(res.locals.traceId);
  const generated = `tr_${crypto.randomUUID()}`;
  if (res.locals) res.locals.traceId = generated;
  return generated;
}

function parseLimit(value) {
  if (value == null) return CHANNEL_HUB_CONTEXT_LIMITS.DEFAULT_PAGE_SIZE;
  const limit = positiveSafeInteger(value);
  if (limit == null || limit > CHANNEL_HUB_CONTEXT_LIMITS.MAX_PAGE_SIZE) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid context request",
    );
  }
  return limit;
}

function assertQuery(req, allowed) {
  if (
    Object.keys(req.query || {}).some((key) => !allowed.has(key))
    || Object.values(req.query || {}).some(Array.isArray)
  ) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid context request",
    );
  }
}

export function parseChannelHubContextRequest(req, kind) {
  const allowed = kind === "people"
    ? new Set(["cursor", "limit"])
    : new Set(["cursor", "limit", "roomId", "channelId"]);
  assertQuery(req, allowed);
  const verseId = positiveSafeInteger(req.params?.id);
  const actorUserId = positiveSafeInteger(req.session?.user?.id ?? req.user?.id);
  if (verseId == null) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid context request",
    );
  }
  if (actorUserId == null) {
    throw contextError("UNAUTHENTICATED", 401, "Authentication required");
  }
  const limit = parseLimit(req.query?.limit);
  if (kind === "people") {
    return {
      verseId,
      actorUserId,
      limit,
      cursor: decodeChannelHubContextCursor(
        req.query?.cursor,
        { kind, verseId, scope: "verse" },
      ),
    };
  }
  const roomId = positiveSafeInteger(req.query?.roomId);
  const channelId = positiveSafeInteger(req.query?.channelId);
  if (roomId == null || channelId == null) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid context request",
    );
  }
  return {
    verseId,
    actorUserId,
    roomId,
    channelId,
    limit,
    cursor: decodeChannelHubContextCursor(
      req.query?.cursor,
      { kind, verseId, scope: `${roomId}:${channelId}` },
    ),
  };
}

export function makeChannelHubContextController({
  service = channelHubContextService,
  log = logger,
} = {}) {
  const run = (kind, method) => async (req, res) => {
    const traceId = requestTraceId(req, res);
    res.set("Cache-Control", "private, no-store");
    try {
      const input = parseChannelHubContextRequest(req, kind);
      const output = await service[method](input);
      log.info({
        context: `channelHub.context.${kind}`,
        outcome: "success",
        pageSize:
          kind === "people"
            ? output.members.length
            : kind === "material"
              ? output.resources.length
              : output.references.length,
        hasNextPage: output.nextCursor != null,
      }, "Channel Hub context served");
      return res.json(output);
    } catch (error) {
      const mapped = error instanceof ChannelHubContextError
        ? error
        : contextError(
            CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
            503,
            "Context is temporarily unavailable",
          );
      log.warn({
        context: `channelHub.context.${kind}`,
        outcome: "failure",
        code: mapped.code,
        httpStatus: mapped.httpStatus,
      }, "Channel Hub context failed");
      return res.status(mapped.httpStatus).json({
        error: mapped.message,
        code: mapped.code,
        traceId,
      });
    }
  };

  return Object.freeze({
    people: run("people", "getPeople"),
    material: run("material", "getMaterial"),
    references: run("references", "getReferences"),
  });
}

export const channelHubContextController = makeChannelHubContextController();

export const __test = Object.freeze({ positiveSafeInteger });
