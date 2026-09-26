import { sendRecipeCompatibilityFailure } from "../shared/recipeCompatibilityGate.js";
import { logger } from "../../shared/logger.js";
import { broadcastVerseConfigInvalidation } from "../configCore/invalidationBroadcast.js";
import { getRolloutFlags } from "../configCore/rolloutFlags.js";
import { DesignStudioError } from "./designStudioErrors.js";
import { designStudioService as defaultService } from "./designStudioService.js";

let activeService = defaultService;
export function __setDesignStudioServiceForTests(service) {
  activeService = service || defaultService;
}

function noStore(res) {
  res.set("Cache-Control", "no-store, private");
  res.set("Pragma", "no-cache");
}

function verseId(req) {
  const value = Number(req.params?.id);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function actorUserId(req) {
  return req.session?.user?.id || req.user?.id || null;
}

function handleError(res, error, where, req) {
  if (sendRecipeCompatibilityFailure(res, error)) return;
  if (error instanceof DesignStudioError) {
    return res.status(error.httpStatus).json(error.toPublic());
  }
  logger.error(
    { err: error, where, verseId: req.params?.id },
    "Design Studio request failed",
  );
  return res.status(500).json({
    code: "internal_error",
    message: "Unexpected error.",
  });
}

function guard(handler, where) {
  return async (req, res) => {
    noStore(res);
    const vid = verseId(req);
    if (vid == null) {
      return res.status(400).json(new DesignStudioError("invalid_request").toPublic());
    }
    const uid = actorUserId(req);
    if (uid == null) {
      return res.status(401).json({ code: "unauthorized", message: "Authentication required." });
    }
    try {
      return await handler({ req, res, verseId: vid, actorUserId: uid });
    } catch (error) {
      return handleError(res, error, where, req);
    }
  };
}

export const bootstrap = guard(async ({ res, verseId: vid, actorUserId: uid }) =>
  res.json(await activeService.bootstrap({ verseId: vid, actorUserId: uid })),
"designStudio.bootstrap");

export const targets = guard(async ({ req, res, verseId: vid, actorUserId: uid }) =>
  res.json(await activeService.listTargets({
    verseId: vid,
    actorUserId: uid,
    surfaceKey: req.query?.surfaceKey,
    cursor: req.query?.cursor || null,
    limit: req.query?.limit == null ? undefined : Number(req.query.limit),
  })),
"designStudio.targets");

export const dryRun = guard(async ({ req, res, verseId: vid, actorUserId: uid }) =>
  res.json(await activeService.dryRun({
    verseId: vid,
    actorUserId: uid,
    binding: req.body?.binding,
    expectedRevision: Number(req.body?.expectedRevision),
    operations: req.body?.operations,
  })),
"designStudio.dryRun");

export const apply = guard(async ({ req, res, verseId: vid, actorUserId: uid }) => {
  const result = await activeService.apply({
    verseId: vid,
    actorUserId: uid,
    binding: req.body?.binding,
    expectedRevision: Number(req.body?.expectedRevision),
    operations: req.body?.operations,
    idempotencyKey: req.body?.idempotencyKey,
  });
  if (!result.replayed && getRolloutFlags().realtimeInvalidationEnabled) {
    broadcastVerseConfigInvalidation({
      verseId: vid,
      configRevision: result.configRevision,
      effectiveHash: result.effectiveHash,
      eventType: "config.applied",
      subjectType: "verse_presentation",
    }).catch(() => {});
  }
  return res.json(result);
}, "designStudio.apply");
