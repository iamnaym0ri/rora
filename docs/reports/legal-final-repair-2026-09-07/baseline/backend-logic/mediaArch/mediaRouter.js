import { authorizeOwnedMedia } from "./ownedMedia.js";
// RORA MEDIA GATEWAY — PUBLIC OBJECT ROUTE
// ============================================================================
//     GET  /media/v1/o/<reference>[?v=<version>][&dl=1]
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
// The route is deliberately anonymous. The bytes behind it are already
// world-readable on the Storage origin today, so requiring a session would add
// no confidentiality while forcing a session-store round trip per image. It is
// mounted before the cookie/session/CSRF stack for exactly that reason.

import express from "express";

import { logger } from "../shared/logger.js";
import {
  CORP,
  MEDIA_ERROR,
} from "./mediaContract.js";
import { logMediaGatewayConfiguration, parseObjectReference } from "./mediaReference.js";
import { StorageStreamError, sendMediaFailure, streamStorageObject } from "./storageObjectStream.js";

const router = express.Router();

function wantsAttachment(req) {
  const value = String(req.query?.dl ?? "").trim().toLowerCase();
  return value === "1" || value === "true";
}

async function serveObject(req, res) {
  const parsed = parseObjectReference(req.params.reference);
  if (!parsed) {
    // Malformed, unsigned, tampered, wrong version, unknown alias and
    // private-bucket-through-the-public-route all land here and all answer the
    // same way. A caller cannot learn which of those it was.
    return sendMediaFailure(res, new StorageStreamError(MEDIA_ERROR.NOT_FOUND));
  }

  const disposition = wantsAttachment(req)
    // The filename comes from the signed key, never from the query string, so
    // there is no caller-controlled text anywhere near a response header.
    ? { type: "attachment", filename: parsed.objectKey.split("/").pop() }
    : null;

  try {
    const authorized = await authorizeOwnedMedia({ bucket: parsed.bucket, objectKey: parsed.objectKey });
    if (!authorized) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    await streamStorageObject({
      req,
      res,
      bucket: parsed.bucket,
      objectKey: parsed.objectKey,
      cacheControl: "private, no-store",
      corp: CORP.PUBLIC,
      disposition,
    });
  } catch (error) {
    if (!(error instanceof StorageStreamError)) {
      logger.warn({ err: error }, "[media] unexpected public object failure");
    }
    sendMediaFailure(res, error);
  }
}

// HEAD is registered explicitly. Express would otherwise route it to the GET
// handler and discard the body, which would mean pulling a whole object across
// the private plane to answer a metadata question.
router.head("/v1/o/:reference", serveObject);
router.get("/v1/o/:reference", serveObject);

export function mountMediaGateway(app, mountPath = "/media") {
  logMediaGatewayConfiguration();
  app.use(mountPath, router);
  return app;
}

export default router;
