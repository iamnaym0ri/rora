import { sendRecipeCompatibilityFailure } from "../shared/recipeCompatibilityGate.js";
import { screenTextBeforeWrite, clientOperationReceipt } from "../../middlewares/textScreeningGate.js";
import { operationError } from "../../roraArch/reliability/operationIdentity.js";
import { DiscussionOperationError, nativeDiscussionOperation } from "./discussionOperation.js";
import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import { uploadResource } from "../../middlewares/multer.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { applyContentAccess, guardSingleContent } from "../../roraArch/services/contentAccessService.js";
import { logger } from "../../shared/logger.js";
import {
  ReaderRuntimeError,
  getReaderRuntimeProjection,
  getReaderMemberProfile,
  getReaderWorkProjection,
  heartbeatReaderWorkPresence,
  listReaderDiscussion,
  listReaderDiscussionReplies,
  listReaderSavedWorks,
  listReaderWorks,
  createReaderDiscussionComment,
  mutateReaderDiscussionComment,
  discardReaderProfileMedia,
  deleteReaderWork,
  mutateReaderWork,
  setReaderWorkSaved,
  updateReaderCuratorProfile,
  updateReaderFavourites,
  updateReaderMemberProfile,
  updateReaderNotes,
  uploadReaderProfileMedia,
  authorizeReaderWorkFileStage,
  discardReaderWorkFileStageForOwner,
  readReaderWorkFileStageForOwner,
  stageReaderWorkFileForOwner,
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
  if (sendRecipeCompatibilityFailure(res, err)) return;
  const known = operationError(err);
  if (known) return res.status(known.status).json({ ok: false, ...known.body });
  if (err instanceof ReaderRuntimeError || err instanceof DiscussionOperationError) {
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
    // Reader Works are `rora_posts` rows, so they carry the same classification
    // every other surface is judged by. This route has its own query and never
    // went through the feed, which is why it needed its own call rather than
    // inheriting one.
    const { items: works } = await applyContentAccess(result.works || [], req);
    return res.json({ ok: true, ...result, works });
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
    const guarded = await guardSingleContent(work, req);
    if (!guarded.item) return res.status(404).json({ ok: false, error: "Work not found" });
    return res.json({ ok: true, work: guarded.item });
  } catch (err) {
    return sendFailure(res, err, "reader.works.get");
  }
});

router.get("/:id/reader/saved", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    const saved = await listReaderSavedWorks({ verseId: req.params.id, userId: req.user?.id, limit: req.query.limit });
    // Saved content is a read path. Saving a Work before a birthday correction
    // must not keep it readable after one.
    const { items: works } = await applyContentAccess(saved.works || [], req);
    return res.json({ ok: true, ...saved, works });
  } catch (err) { return sendFailure(res, err, "reader.saved.list"); }
});

router.put("/:id/reader/works/:workId/save", requireAuth, rateLimit("reader-write", 60, 60), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.length !== 1 || keys[0] !== "saved") throw new ReaderRuntimeError("READER_SAVE_INVALID", "Invalid save request.", 400);
    return res.json({ ok: true, ...(await setReaderWorkSaved({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId, saved: req.body.saved,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.saved.set"); }
});

router.post("/:id/reader/works/:workId/presence", requireAuth, rateLimit("reader-presence", 60, 6), async (req, res) => {
  try {
    if (req.body && Object.keys(req.body).length) throw new ReaderRuntimeError("READER_PRESENCE_INVALID", "Invalid presence request.", 400);
    return res.json({ ok: true, ...(await heartbeatReaderWorkPresence({ verseId: req.params.id, userId: req.user?.id, workId: req.params.workId })) });
  } catch (err) { return sendFailure(res, err, "reader.presence"); }
});

router.get("/:id/reader/works/:workId/discussion", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    return res.json({ ok: true, ...(await listReaderDiscussion({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      limit: req.query.limit, cursor: req.query.cursor,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.discussion.list"); }
});

router.get("/:id/reader/works/:workId/discussion/:commentId/replies", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    return res.json({ ok: true, ...(await listReaderDiscussionReplies({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId, parentId: req.params.commentId,
      limit: req.query.limit, cursor: req.query.cursor,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.discussion.replies"); }
});

router.post("/:id/reader/works/:workId/discussion", requireAuth, rateLimit("reader-comment", 60, 20), screenTextBeforeWrite("reader_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.some((key) => !new Set(["text", "parentId", "operationId"]).has(key))) {
      throw new ReaderRuntimeError("READER_COMMENT_INVALID", "Invalid comment request.", 400);
    }
    return res.json({ ok: true, ...(await createReaderDiscussionComment({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      text: req.body?.text, parentId: req.body?.parentId,
      operation: await nativeDiscussionOperation(req, "reader"),
    })) });
  } catch (err) { return sendFailure(res, err, "reader.discussion.create"); }
});

router.patch("/:id/reader/works/:workId/discussion/:commentId", requireAuth, rateLimit("reader-comment-mutate", 60, 30), screenTextBeforeWrite("reader_comment", ["text"]), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.length !== 1 || keys[0] !== "text") {
      throw new ReaderRuntimeError("READER_COMMENT_INVALID", "Invalid comment request.", 400);
    }
    return res.json({ ok: true, ...(await mutateReaderDiscussionComment({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      commentId: req.params.commentId, operation: "edit", text: req.body?.text,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.discussion.edit"); }
});

router.delete("/:id/reader/works/:workId/discussion/:commentId", requireAuth, rateLimit("reader-comment-mutate", 60, 30), async (req, res) => {
  try {
    return res.json({ ok: true, ...(await mutateReaderDiscussionComment({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      commentId: req.params.commentId, operation: "delete",
    })) });
  } catch (err) { return sendFailure(res, err, "reader.discussion.delete"); }
});

router.get("/:id/reader/profiles/:subaccountId", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  try {
    return res.json({ ok: true, ...(await getReaderMemberProfile({
      verseId: req.params.id, userId: req.user?.id, subaccountId: req.params.subaccountId,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.profile.get"); }
});

router.patch("/:id/reader/profiles/me", requireAuth, rateLimit("reader-write", 60, 10), screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"]), async (req, res) => {
  try {
    return res.json({ ok: true, ...(await updateReaderMemberProfile({ verseId: req.params.id, userId: req.user?.id, patch: req.body })) });
  } catch (err) { return sendFailure(res, err, "reader.profile.update"); }
});

router.post(
  "/:id/reader/profile/media",
  requireAuth,
  rateLimit("reader-profile-media", 60, 10),
  uploadResource.single("file"),
  async (req, res) => {
    try {
      return res.json({ ok: true, ...(await uploadReaderProfileMedia({
        verseId: req.params.id,
        userId: req.user?.id,
        file: req.file || null,
        idempotencyKey: req.body?.idempotencyKey,
      })) });
    } catch (err) { return sendFailure(res, err, "reader.profile.media.upload"); }
  },
);

router.delete(
  "/:id/reader/profile/media/:resourceId",
  requireAuth,
  rateLimit("reader-profile-media", 60, 10),
  async (req, res) => {
    try {
      return res.json({ ok: true, ...(await discardReaderProfileMedia({
        verseId: req.params.id,
        userId: req.user?.id,
        resourceId: req.params.resourceId,
      })) });
    } catch (err) { return sendFailure(res, err, "reader.profile.media.discard"); }
  },
);

// R222-READER-RESOURCE-STAGE (reader-work-file-stage-2026-11-01.1): the Reader owner stages a work file the
// moment it is picked, reads its status, and removes a stage the draft no longer uses. Private until a work
// consumes it at Publish. The owner authority runs BEFORE multer buffers any bytes (and again in the service).
async function readerWorkFileAuthority(req, res, next) {
  try {
    await authorizeReaderWorkFileStage({ verseId: req.params.id, userId: req.user?.id });
    return next();
  } catch (err) { return sendFailure(res, err, "reader.workFile.authority"); }
}

router.post(
  "/:id/reader/work-files/:operationId",
  requireAuth,
  rateLimit("reader-work-file", 60, 30),
  readerWorkFileAuthority,
  uploadResource.single("file"),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const result = await stageReaderWorkFileForOwner({
        verseId: req.params.id,
        userId: req.user?.id,
        operationId: req.params.operationId,
        file: req.file || null,
        title: req.body?.title,
      });
      return res.status(result.replayed ? 200 : 201).json({ ok: true, ...result });
    } catch (err) { return sendFailure(res, err, "reader.workFile.stage"); }
  },
);

router.get("/:id/reader/work-files/:operationId", requireAuth, rateLimit("reader-read", 60, 120), async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    return res.json({ ok: true, ...(await readReaderWorkFileStageForOwner({
      verseId: req.params.id, userId: req.user?.id, operationId: req.params.operationId,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.workFile.status"); }
});

router.delete("/:id/reader/work-files/:operationId", requireAuth, rateLimit("reader-work-file", 60, 30), async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    return res.json({ ok: true, ...(await discardReaderWorkFileStageForOwner({
      verseId: req.params.id, userId: req.user?.id, operationId: req.params.operationId,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.workFile.discard"); }
});

router.put("/:id/reader/notes", requireAuth, rateLimit("reader-write", 60, 10), async (req, res) => {
  try {
    if (!req.body || Object.keys(req.body).length !== 1 || !Object.prototype.hasOwnProperty.call(req.body, "notes")) {
      throw new ReaderRuntimeError("READER_NOTES_INVALID", "Invalid notes request.", 400);
    }
    return res.json({ ok: true, ...(await updateReaderNotes({ verseId: req.params.id, userId: req.user?.id, notes: req.body.notes })) });
  } catch (err) { return sendFailure(res, err, "reader.notes.update"); }
});

router.put("/:id/reader/curator/favourites", requireAuth, rateLimit("reader-write", 60, 10), async (req, res) => {
  try {
    if (!req.body || Object.keys(req.body).length !== 1 || !Object.prototype.hasOwnProperty.call(req.body, "workIds")) {
      throw new ReaderRuntimeError("READER_FAVOURITES_INVALID", "Invalid favourites request.", 400);
    }
    return res.json({ ok: true, ...(await updateReaderFavourites({ verseId: req.params.id, userId: req.user?.id, workIds: req.body.workIds })) });
  } catch (err) { return sendFailure(res, err, "reader.favourites.update"); }
});

// Curator profile content (display name, picture, bio + links). `me` is literal and the save target is
// always the authenticated actor's own subaccount, derived server-side from the
// Verse owner — the path cannot express another member, and the service refuses
// any actor who is not the exact Verse owner. This authority is deliberately
// separate from "Edit archive identity": archive display identity and curator
// profile content have different durable owners.
// PS-SAFE-API-011 (android #1326): the curator's name, bio and each link's label
// and URL are screened BEFORE the write (fail closed on an outage). A refuse-only
// surface: hold-tier text is refused, never held (heldTextService HELD_ROUTES).
router.patch("/:id/reader/curator/me", requireAuth, rateLimit("reader-write", 60, 10), screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"]), async (req, res) => {
  try {
    const result = await updateReaderCuratorProfile({
      verseId: req.params.id,
      userId: req.user?.id,
      patch: req.body,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "reader.curator.update");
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
router.delete("/:id/reader/works/:workId", requireAuth, rateLimit("reader-write", 60, 12), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.length !== 1 || keys[0] !== "expectedUpdatedAt") {
      throw new ReaderRuntimeError("READER_MUTATION_INVALID", "Invalid delete request.", 400);
    }
    return res.json({ ok: true, ...(await deleteReaderWork({
      verseId: req.params.id,
      userId: req.user?.id,
      workId: req.params.workId,
      expectedUpdatedAt: req.body.expectedUpdatedAt,
    })) });
  } catch (err) { return sendFailure(res, err, "reader.works.delete"); }
});
router.post("/:id/reader/works/:workId/feature", requireAuth, rateLimit("reader-write", 60, 30), (req, res) =>
  mutationHandler(req, res, "feature"));
router.post("/:id/reader/works/:workId/archive", requireAuth, rateLimit("reader-write", 60, 12), (req, res) =>
  mutationHandler(req, res, "archive"));
router.post("/:id/reader/works/:workId/restore", requireAuth, rateLimit("reader-write", 60, 12), (req, res) =>
  mutationHandler(req, res, "restore"));

export default router;
