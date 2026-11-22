import { authorizeOwnedMedia, resolveMediaDelivery, deliveryCacheControl, mediaVersionFor, viewerMayHaveRestrictedMedia } from "./ownedMedia.js";
import { restrictionForObject } from "./mediaRestrictions.js";
// RORA MEDIA GATEWAY — PUBLIC OBJECT ROUTE
// ============================================================================
//     GET  /media/v1/o/<reference>[?v=<version>&vs=<signature>][&dl=1]
//     HEAD /media/v1/o/<reference>
//
// This is the browser's entire vocabulary for Rora-owned public media. It takes
// a reference and nothing else: there is no bucket parameter, no key parameter,
// no host parameter and no URL parameter, so there is no input that could ask
// this route to fetch something Rora did not itself mint. That is the property
// that keeps it from being an open proxy, and it is structural rather than
// validated — the object key never travels through URL path parsing at all, it
// arrives inside a signed payload.
//
// Origin fills check anonymous authority before viewer-specific fallback.
// Warm shared hits do not run this code; durable invalidation revokes them.

import express from "express";

import { logger } from "../shared/logger.js";
import {
  CORP,
  privateCorpPolicy,
  MEDIA_ERROR,
  SHARED_MEDIA_STREAM_LIMIT_MS,
} from "./mediaContract.js";
import { logMediaGatewayConfiguration, parseObjectReference } from "./mediaReference.js";
import { StorageStreamError, sendMediaFailure, streamStorageObject } from "./storageObjectStream.js";

const router = express.Router();

function wantsAttachment(req) {
  const value = String(req.query?.dl ?? "").trim().toLowerCase();
  return value === "1" || value === "true";
}

async function streamDelivery(req, res, parsed, delivery) {
  const disposition = wantsAttachment(req)
    // The filename comes from the signed key, never from the query string, so
    // there is no caller-controlled text anywhere near a response header.
    ? { type: "attachment", filename: parsed.objectKey.split("/").pop() }
    : null;
  const { viewerId } = delivery;
  // REFINEMENT List 02 S2: write-once objects and server-signed versions may be kept by the device.
  const { versioned, immutable } = mediaVersionFor({ bucket: parsed.bucket, objectKey: parsed.objectKey, query: req.query });
  const cacheControl = () => deliveryCacheControl(delivery, versioned, { immutable });
  await streamStorageObject({
    req,
    res,
    bucket: parsed.bucket,
    objectKey: parsed.objectKey,
    cacheControl,
    // Recheck after upstream headers and before any 200/206/304. Bound shared
    // streams so the durable second purge can drain an in-flight cache fill.
    beforeResponse: async () => {
      delivery.object = await authorizeOwnedMedia({ bucket: parsed.bucket, objectKey: parsed.objectKey, viewerId });
      if (!delivery.object) return false;
      // The same in-flight recheck the owned-media route makes: a
      // classification applied mid-stream stops the bytes.
      const restriction = await restrictionForObject({ bucket: parsed.bucket, objectKey: parsed.objectKey });
      delivery.restricted = Boolean(restriction);
      if (!restriction) return true;
      return viewerId != null && await viewerMayHaveRestrictedMedia(viewerId, restriction);
    },
    maxDurationMs: delivery.publicDelivery ? SHARED_MEDIA_STREAM_LIMIT_MS : null,
    corp: delivery.publicDelivery ? CORP.PUBLIC : privateCorpPolicy(),
    disposition,
  });
}

async function serveObject(req, res) {
  const parsed = parseObjectReference(req.params.reference);
  if (!parsed) {
    // Malformed, unsigned, tampered, wrong version, unknown alias and
    // private-bucket-through-the-public-route all land here and all answer the
    // same way. A caller cannot learn which of those it was.
    return sendMediaFailure(res, new StorageStreamError(MEDIA_ERROR.NOT_FOUND));
  }

  try {
    const delivery = await resolveMediaDelivery(req, res, { bucket: parsed.bucket, objectKey: parsed.objectKey });
    if (!delivery) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    await streamDelivery(req, res, parsed, delivery);
  } catch (error) {
    if (!(error instanceof StorageStreamError)) {
      logger.warn({ code: "media_authority_failed" }, "[media] unexpected public object failure");
    }
    sendMediaFailure(res, error);
  }
}

// ─── Public objects, answered before the session ────────────────────────────
// An object anyone may read is served here, ahead of express-session, so the
// response carries no rolling Set-Cookie and the edge can cache it -- the
// shape infra/cloudflare/README.md describes. Mounted after the session (for
// private audiences), every logged-in request got a Set-Cookie, Cloudflare
// answered BYPASS, and app avatars paid the full origin path (~1.3 s) on every
// view. Everything else -- a private audience, a restriction, a malformed
// reference, a failed lookup -- falls through untouched to the session-aware
// route below, which decides exactly as before.
const NO_SESSION = Object.freeze({});

async function servePublicObjectFirst(req, res, next) {
  const parsed = parseObjectReference(req.params.reference);
  if (!parsed) return next();
  let delivery;
  try {
    // Without a session this is anonymous authority alone: a public,
    // unrestricted object, or null.
    delivery = await resolveMediaDelivery(NO_SESSION, res, { bucket: parsed.bucket, objectKey: parsed.objectKey });
  } catch {
    return next();
  }
  if (!delivery?.publicDelivery) return next();
  try {
    await streamDelivery(req, res, parsed, delivery);
  } catch (error) {
    // Before any byte or header, let the session-aware route answer (a viewer
    // may still be entitled); after, the stream is already committed.
    if (!res.headersSent) return next();
    if (!(error instanceof StorageStreamError)) {
      logger.warn({ code: "media_authority_failed" }, "[media] unexpected public object failure");
    }
    sendMediaFailure(res, error);
  }
}

const publicRouter = express.Router();

// HEAD is registered explicitly. Express would otherwise route it to the GET
// handler and discard the body, which would mean pulling a whole object across
// the private plane to answer a metadata question.
router.head("/v1/o/:reference", serveObject);
router.get("/v1/o/:reference", serveObject);
publicRouter.head("/v1/o/:reference", servePublicObjectFirst);
publicRouter.get("/v1/o/:reference", servePublicObjectFirst);

/** The public half, mounted BEFORE the session stack (server.js). */
export function mountPublicMediaGateway(app, mountPath = "/media") {
  app.use(mountPath, publicRouter);
  return app;
}

export function mountMediaGateway(app, mountPath = "/media") {
  logMediaGatewayConfiguration();
  app.use(mountPath, router);
  return app;
}

export default router;
