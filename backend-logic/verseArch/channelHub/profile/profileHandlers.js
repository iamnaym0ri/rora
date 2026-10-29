import { assertPersistedRecipeCompatibility, sendRecipeCompatibilityFailure } from "../../shared/recipeCompatibilityGate.js";
// Channel Hub member profile — HTTP boundary.
//
// The handlers do three things and nothing else: derive the actor from the
// authenticated session, call the service, and return a public-safe body. No
// stack, no SQL, no policy body, no storage path, no moderation detail, and no
// other member's data ever reaches a response.

import { logger } from "../../../shared/logger.js";
import { resolveChannelHubRuntimeIdentity } from "../../verseService.js";
import { getChannelHubMemberProfile } from "./profileService.js";
import { resolveChannelHubProfileActor, saveChannelHubMemberProfile } from "./profileSaveService.js";
import { describeProfilePatchError, parseProfileSaveRequest } from "./profilePatchSchema.js";
import { profileResourceAuthority } from "./profileResourceAuthority.js";

// Mirrors verseService's private `getTraceId` contract (upstream header wins,
// otherwise one generated id memoized on res.locals for the request).
function traceOf(req, res) {
  const fromHeader = req?.headers?.["x-request-id"]
    || req?.headers?.["x-correlation-id"]
    || req?.headers?.["x-amzn-trace-id"];
  if (fromHeader) return String(fromHeader);
  if (res?.locals?.traceId) return res.locals.traceId;
  const generated = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  if (res?.locals) res.locals.traceId = generated;
  return generated;
}

function sendSafeError(res, traceId, code, error, errorCode = null) {
  return res.status(code).json({
    ok: false,
    error,
    ...(errorCode ? { code: errorCode } : {}),
    traceId,
  });
}

/** GET /verses/:verseId/profile/:subaccountId */
export async function getChannelHubProfileHandler(req, res) {
  const traceId = traceOf(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const viewerUserId = req.user?.id ?? req.verseCtx?.userId ?? null;
    if (!viewerUserId) return sendSafeError(res, traceId, 401, "Unauthorized");

    const result = await getChannelHubMemberProfile({
      verseId: req.params.verseId,
      subaccountId: req.params.subaccountId,
      viewerUserId,
    });
    if (!result.ok) {
      return sendSafeError(res, traceId, result.code || 500, result.error || "Failed to load profile", result.errorCode);
    }

    return res.json({ ok: true, profile: result.projection, traceId });
  } catch (err) {
    if (sendRecipeCompatibilityFailure(res, err)) return;
    logger.error({ err, where: "getChannelHubProfileHandler" }, "Channel Hub profile read failed");
    return sendSafeError(res, traceId, 500, "Failed to load profile");
  }
}

/**
 * PATCH /verses/:verseId/channel-hub/profile/me
 *
 * `me` is literal and load-bearing: the target is derived from the
 * authenticated actor's own membership, so there is no shape of request that
 * can address another member's profile. An owner or moderator calling this
 * edits themselves or nothing.
 */
export async function patchChannelHubProfileHandler(req, res) {
  const traceId = traceOf(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const actorUserId = req.user?.id ?? req.verseCtx?.userId ?? null;
    if (!actorUserId) return sendSafeError(res, traceId, 401, "Unauthorized");

    const envelope = parseProfileSaveRequest(req.body || {});
    if (!envelope.ok) {
      const described = describeProfilePatchError(envelope.error);
      return res.status(400).json({
        ok: false,
        error: described.message,
        validation: described,
        traceId,
      });
    }

    const result = await saveChannelHubMemberProfile({
      verseId: req.params.verseId,
      actorUserId,
      patch: envelope.value.patch,
      expectedRevision: envelope.value.expectedRevision,
      idempotencyKey: envelope.value.idempotencyKey,
      traceId,
    });

    if (!result.ok) {
      return res.status(result.code || 500).json({
        ok: false,
        error: result.error,
        ...(result.errorCode ? { code: result.errorCode } : {}),
        ...(result.validation ? { validation: result.validation } : {}),
        // PS-SAFE-API-011: the refusal contract's surface and guidelinesPath.
        ...(result.textScreening || {}),
        // A conflict tells the client which revision to reload to. It carries
        // no other member's data and no internal state.
        ...(Number.isSafeInteger(result.currentRevision) ? { currentRevision: result.currentRevision } : {}),
        traceId,
      });
    }

    return res.json({
      ok: true,
      replayed: result.replayed === true,
      revision: result.revision,
      changedFields: result.changedFields,
      profile: result.projection,
      traceId,
    });
  } catch (err) {
    if (sendRecipeCompatibilityFailure(res, err)) return;
    logger.error({ err, where: "patchChannelHubProfileHandler" }, "Channel Hub profile save failed");
    return sendSafeError(res, traceId, 500, "Couldn't save your profile.");
  }
}

/** POST /verses/:verseId/channel-hub/profile/media */
export async function uploadChannelHubProfileMediaHandler(req, res) {
  const traceId = traceOf(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const actorUserId = req.user?.id ?? req.verseCtx?.userId ?? null;
    if (!actorUserId) return sendSafeError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.verseId);
    if (!Number.isSafeInteger(verseId) || verseId <= 0) {
      return sendSafeError(res, traceId, 400, "Invalid verse id");
    }
    const actor = await resolveChannelHubProfileActor({ verseId, actorUserId });
    if (!actor.ok) return sendSafeError(res, traceId, actor.code, actor.error, actor.errorCode);
    const identity = await resolveChannelHubRuntimeIdentity(verseId);
    if (!identity.known) return sendSafeError(res, traceId, 503, "Profile policy unavailable");
    if (!identity.isChannelHub) {
      return sendSafeError(res, traceId, 409, "Channel Hub recipe identity unavailable", "CHANNEL_HUB_RECIPE_REQUIRED");
    }
    await assertPersistedRecipeCompatibility(verseId);
    const slot = String(req.body?.slot || "").trim().toLowerCase();
    const idempotencyKey = String(req.body?.idempotencyKey || "").trim();
    const result = await profileResourceAuthority.upload({
      verseId,
      actorUserId,
      slot,
      file: req.file || null,
      idempotencyKey,
    });
    if (!result.ok) {
      return sendSafeError(res, traceId, result.httpStatus || 400, result.error || "Couldn't upload that picture.", result.code);
    }
    return res.json({ ok: true, replayed: result.replayed === true, descriptor: result.descriptor, traceId });
  } catch (err) {
    if (sendRecipeCompatibilityFailure(res, err)) return;
    logger.error({ err, where: "uploadChannelHubProfileMediaHandler" }, "Channel Hub profile media upload failed");
    return sendSafeError(res, traceId, 500, "Couldn't upload that picture.");
  }
}

/** DELETE /verses/:verseId/channel-hub/profile/media/:resourceId */
export async function discardChannelHubProfileMediaHandler(req, res) {
  const traceId = traceOf(req, res);
  res.setHeader("Cache-Control", "no-store");
  try {
    const actorUserId = req.user?.id ?? req.verseCtx?.userId ?? null;
    if (!actorUserId) return sendSafeError(res, traceId, 401, "Unauthorized");
    const verseId = Number(req.params.verseId);
    if (!Number.isSafeInteger(verseId) || verseId <= 0) {
      return sendSafeError(res, traceId, 400, "Invalid verse id");
    }
    const actor = await resolveChannelHubProfileActor({ verseId, actorUserId });
    if (!actor.ok) return sendSafeError(res, traceId, actor.code, actor.error, actor.errorCode);
    const identity = await resolveChannelHubRuntimeIdentity(verseId);
    if (!identity.known) return sendSafeError(res, traceId, 503, "Profile policy unavailable");
    if (!identity.isChannelHub) {
      return sendSafeError(res, traceId, 409, "Channel Hub recipe identity unavailable", "CHANNEL_HUB_RECIPE_REQUIRED");
    }
    await assertPersistedRecipeCompatibility(verseId);
    const result = await profileResourceAuthority.discard({
      verseId,
      actorUserId,
      resourceId: req.params.resourceId,
    });
    if (!result.ok) {
      return sendSafeError(res, traceId, result.httpStatus || 400, result.error || "Couldn't discard that picture.", result.code);
    }
    return res.json({ ok: true, discarded: true, cleanupStatus: result.cleanupStatus, traceId });
  } catch (err) {
    if (sendRecipeCompatibilityFailure(res, err)) return;
    logger.error({ err, where: "discardChannelHubProfileMediaHandler" }, "Channel Hub profile media discard failed");
    return sendSafeError(res, traceId, 500, "Couldn't discard that picture.");
  }
}
