// =====================================================================
// Verse lifecycle routes (Translation Layer V2 — workstream A)
// =====================================================================
//
//   POST /verses/:id/archive     owner archives their own Verse
//   POST /verses/:id/restore     owner restores an archived Verse
//   GET  /verses/archived        the owner's restorable list
//
// There is deliberately no `DELETE` verb and no discard route. `DELETE` would
// promise a hard delete this system does not perform, and discard is a
// platform-internal outcome (a failed generation, a rerolled Verse) that the
// translation layer triggers server-side — it is never something a person asks
// for by name.
//
// Every handler is `requireAuth` + owner-gated inside the service. Failing
// closed is the service's job, not the route's: the route only translates a
// structured result into HTTP.

import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { declareRoute } from "../configCore/routeCapabilityRegistry.js";
import {
  archiveVerse,
  restoreVerse,
  listArchivedVerses,
} from "./verseLifecycleService.js";

export const VERSE_ARCHIVE_PATH  = "/:id/archive";
export const VERSE_RESTORE_PATH  = "/:id/restore";
export const VERSE_ARCHIVED_LIST_PATH = "/archived";

// Owner-only in effect, but declared `auth_only` for the same reason
// `/verses/generate` is: the registry's `ownerOnly` flag is a Config Core
// capability concept (D-014 resolves no delegated capabilities yet), and these
// routes enforce ownership in their own service against the loaded row rather
// than through a capability projection that does not exist.
declareRoute({ method: "POST", path: VERSE_ARCHIVE_PATH, classification: "auth_only" });
declareRoute({ method: "POST", path: VERSE_RESTORE_PATH, classification: "auth_only" });
declareRoute({ method: "GET",  path: VERSE_ARCHIVED_LIST_PATH, classification: "auth_only" });

const router = express.Router();

// A lifecycle flip is cheap, but it is also the kind of endpoint worth not
// leaving unbounded — an owner archiving 60 Verses a minute is not a real
// person.
const LIFECYCLE_WINDOW_SECONDS = 60;
const LIFECYCLE_LIMIT_PER_WINDOW = 30;

function rateLimit(prefix) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({
      key: `${prefix}:${userId}`,
      windowSec: LIFECYCLE_WINDOW_SECONDS,
      limit: LIFECYCLE_LIMIT_PER_WINDOW,
    });
    if (!allowed) {
      return res.status(429).json({ ok: false, code: "rate_limited", error: "Too many lifecycle changes. Try again shortly." });
    }
    return next();
  };
}

function sendResult(res, result) {
  if (result?.ok) {
    return res.json({
      ok: true,
      verseId: result.verseId,
      slug: result.slug,
      status: result.status,
      previousStatus: result.previousStatus,
      changed: result.changed === true,
    });
  }
  return res.status(result?.httpStatus || 500).json({
    ok: false,
    code: result?.code || "internal_error",
    error: result?.message || "Lifecycle change failed",
  });
}

// The archived list is mounted BEFORE the parameterised routes for clarity; the
// paths do not actually collide (`/archived` is a GET, the others are POSTs on
// `/:id/...`), but keeping the literal path first is the habit that prevents the
// collision the day someone adds `GET /:id`.
router.get(VERSE_ARCHIVED_LIST_PATH, requireAuth, async (req, res) => {
  try {
    const result = await listArchivedVerses({ actorUserId: req.user?.id });
    if (!result.ok) return sendResult(res, result);
    return res.json({ ok: true, verses: result.verses });
  } catch (err) {
    logger.error({ err, where: "verseLifecycleRoutes.archivedList" }, "Failed to list archived Verses");
    return res.status(500).json({ ok: false, code: "internal_error", error: "Could not load archived Verses" });
  }
});

router.post(VERSE_ARCHIVE_PATH, requireAuth, rateLimit("vlifec"), async (req, res) => {
  try {
    const result = await archiveVerse({
      verseId: req.params.id,
      actorUserId: req.user?.id,
      traceId: res.locals?.traceId || null,
      reason: typeof req.body?.reason === "string" ? req.body.reason : null,
    });
    return sendResult(res, result);
  } catch (err) {
    logger.error({ err, verseId: req.params?.id, where: "verseLifecycleRoutes.archive" }, "Archive failed");
    return res.status(500).json({ ok: false, code: "internal_error", error: "Could not archive this Verse" });
  }
});

router.post(VERSE_RESTORE_PATH, requireAuth, rateLimit("vlifec"), async (req, res) => {
  try {
    const result = await restoreVerse({
      verseId: req.params.id,
      actorUserId: req.user?.id,
      traceId: res.locals?.traceId || null,
    });
    return sendResult(res, result);
  } catch (err) {
    logger.error({ err, verseId: req.params?.id, where: "verseLifecycleRoutes.restore" }, "Restore failed");
    return res.status(500).json({ ok: false, code: "internal_error", error: "Could not restore this Verse" });
  }
});

export default router;
