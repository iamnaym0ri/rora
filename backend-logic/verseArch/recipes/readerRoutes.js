import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import {
  ReaderRuntimeError,
  getReaderRuntimeProjection,
  getReaderWorkProjection,
  listReaderWorks,
  mutateReaderWork,
} from "./readerRuntimeService.js";

const router = express.Router();

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.user?.id ?? req.session?.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ ok: false, error: "Too many requests", code: "RATE_LIMITED" });
    return next();
  };
}

function sendFailure(res, err, context) {
  if (err instanceof ReaderRuntimeError) {
    return res.status(err.httpStatus).json({
      ok: false,
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  logger.error({ err, context }, "Reader runtime request failed");
  return res.status(500).json({ ok: false, error: "Reader request failed.", code: "READER_INTERNAL_ERROR" });
}

router.get("/:id/reader/runtime", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    const runtime = await getReaderRuntimeProjection({ verseId: req.params.id, userId: req.user?.id });
    return res.json({ ok: true, runtime });
  } catch (err) {
    return sendFailure(res, err, "reader.runtime");
  }
});

router.get("/:id/reader/works", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    const result = await listReaderWorks({
      verseId: req.params.id,
      userId: req.user?.id,
      lifecycle: req.query.lifecycle,
      limit: req.query.limit,
      cursor: req.query.cursor,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "reader.works.list");
  }
});

router.get("/:id/reader/works/:workId", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    const work = await getReaderWorkProjection({
      verseId: req.params.id,
      userId: req.user?.id,
      workId: req.params.workId,
    });
    return res.json({ ok: true, work });
  } catch (err) {
    return sendFailure(res, err, "reader.works.get");
  }
});

async function mutationHandler(req, res, operation) {
  try {
    const result = await mutateReaderWork({
      verseId: req.params.id,
      userId: req.user?.id,
      workId: req.params.workId,
      operation,
      body: req.body,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, `reader.works.${operation}`);
  }
}

router.patch("/:id/reader/works/:workId", requireAuth, rateLimit("reader-write", 60, 20), (req, res) =>
  mutationHandler(req, res, "edit"));
router.post("/:id/reader/works/:workId/feature", requireAuth, rateLimit("reader-write", 60, 30), (req, res) =>
  mutationHandler(req, res, "feature"));
router.post("/:id/reader/works/:workId/archive", requireAuth, rateLimit("reader-write", 60, 12), (req, res) =>
  mutationHandler(req, res, "archive"));
router.post("/:id/reader/works/:workId/restore", requireAuth, rateLimit("reader-write", 60, 12), (req, res) =>
  mutationHandler(req, res, "restore"));

export default router;
