import { sendRecipeCompatibilityFailure } from "../shared/recipeCompatibilityGate.js";
import { screenTextBeforeWrite, clientOperationReceipt } from "../../middlewares/textScreeningGate.js";
import { operationError } from "../../roraArch/reliability/operationIdentity.js";
import { DiscussionOperationError, nativeDiscussionOperation } from "./discussionOperation.js";
import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import optionalAuth from "../../middlewares/optionalAuth.js";
import { uploadResource } from "../../middlewares/multer.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { CACHE_POLICY, CORP, isWriteOnceObjectKey } from "../../mediaArch/mediaContract.js";
import { restrictionForObject } from "../../mediaArch/mediaRestrictions.js";
import { WORK_IMAGE_VERSION_PARAM, workImageVersion } from "./showcaseWorkImagePath.js";
import { sendMediaFailure, streamStorageObject } from "../../mediaArch/storageObjectStream.js";
import { applyContentAccess, guardSingleContent } from "../../roraArch/services/contentAccessService.js";
import { logger } from "../../shared/logger.js";
import {
  ShowcaseRuntimeError,
  createShowcaseDiscussionComment,
  createShowcaseWork,
  deleteShowcaseWork,
  discardShowcaseWorkImage,
  readShowcaseWorkImageUpload,
  getPublicShowcaseWall,
  getPublicShowcaseWork,
  getPublicShowcaseWorkImageTarget,
  getShowcaseRuntimeProjection,
  getShowcaseWork,
  getShowcaseWorkImageTarget,
  listShowcaseDiscussion,
  listShowcaseDiscussionReplies,
  mutateShowcaseDiscussionComment,
  listShowcaseWorks,
  recordShowcaseWorkView,
  mutateShowcaseWork,
  resolveShowcaseRuntimeAuthority,
  resolveShowcaseShare,
  uploadShowcaseWorkImage,
} from "./showcaseRuntimeService.js";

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

// Anonymous public reads are rate limited by client address rather than user id,
// since a public visitor has no account to key against.
function publicRateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const key = req.user?.id ? `u:${req.user.id}` : `a:${req.ip || "unknown"}`;
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${key}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ ok: false, error: "Too many requests", code: "RATE_LIMITED" });
    return next();
  };
}

function sendFailure(res, err, context) {
  if (sendRecipeCompatibilityFailure(res, err)) return;
  const known = operationError(err);
  if (known) return res.status(known.status).json({ ok: false, ...known.body });
  if (err instanceof ShowcaseRuntimeError || err instanceof DiscussionOperationError) {
    return res.status(err.httpStatus).json({
      ok: false,
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  logger.error({ err, context }, "Showcase runtime request failed");
  return res.status(500).json({ ok: false, error: "Showcase request failed.", code: "SHOWCASE_INTERNAL_ERROR" });
}

// A resolved image is redirected to, never proxied and never cached by a shared
// cache: the URL behind the gate is short-lived and viewer-scoped.
/**
 * Serve the bytes of a Work image the gate has just authorised.
 *
 * This used to be a 302 to the Storage URL, which meant the browser learned the
 * private Storage host and — for a private object — received a signed URL: a
 * bearer credential that outlived the visibility check that produced it, worked
 * from anywhere, and kept working for its whole TTL after the Work was hidden.
 * The bytes are now streamed through Rora instead, so the visibility decision
 * and the byte delivery are the same request.
 *
 * The two headers below are preserved exactly as they were, and for the same
 * reasons. Helmet's global `same-origin` CORP would block an <img> on the app
 * origin from using this response at all — the app and API are sibling origins
 * in production — and the gate has already re-proved the Work's visibility, so
 * the authorised response is explicitly embeddable.
 */
// Media safety (M04.7): a public Work image used `private, max-age=60`, so a
// browser could keep showing it for up to a minute after the Work (or its
// image) was held or removed. `no-cache` keeps the cheap conditional request
// (the streamer answers 304 from the ETag) while every reuse re-runs the gate.
const PUBLIC_WORK_IMAGE_CACHE = "private, no-cache";

// REFINEMENT List 03 part 2 (owner's call, option B): a member Work image whose URL names its current cover
// (`?v=<coverResourceId>`, showcaseWorkImagePath.js) is kept on the device for a day, like DM media: the cover
// Resource's object is written once and never replaced, so the URL always means the same bytes, and a new cover is a
// new URL. Only when `v` is the current cover, the object's name is write-once and no restriction is recorded for it;
// anything else, or a restriction read that fails, stays `private, no-store`. Never a shared cache.
const MEMBER_WORK_IMAGE_CACHE = "private, no-store";
async function memberWorkImageCache(req, result, deps = {}) {
  const asked = String(req?.query?.[WORK_IMAGE_VERSION_PARAM] ?? "").trim().toLowerCase();
  const current = workImageVersion(result?.resourceId);
  if (!asked || !current || asked !== current || !isWriteOnceObjectKey(result?.target?.objectKey)) return MEMBER_WORK_IMAGE_CACHE;
  try {
    const restricted = await (deps.restrictionForObject || restrictionForObject)({ bucket: result.target.bucket, objectKey: result.target.objectKey });
    return restricted ? MEMBER_WORK_IMAGE_CACHE : CACHE_POLICY.PRIVATE_IMMUTABLE;
  } catch {
    return MEMBER_WORK_IMAGE_CACHE;
  }
}

async function streamImageAccess(req, res, result, { publicScope }, deps = {}) {
  const stream = deps.streamStorageObject || streamStorageObject;
  const cacheControl = publicScope ? PUBLIC_WORK_IMAGE_CACHE : await memberWorkImageCache(req, result, deps);
  res.set("Cache-Control", cacheControl);
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  try {
    await stream({
      req,
      res,
      bucket: result.target.bucket,
      objectKey: result.target.objectKey,
      // The gate's own policy wins; the streamer must not substitute a public
      // media policy for a Work whose visibility is the authority.
      cacheControl,
      corp: CORP.PUBLIC,
      contentType: result.target.mimeType || undefined,
      // Work images render inline on a wall. No disposition, exactly as before.
      disposition: null,
    });
  } catch (error) {
    sendMediaFailure(res, error);
  }
}

// ── Public boundary ──────────────────────────────────────────────────────────
//
// Declared FIRST and under a literal `/showcase/public` prefix so it can never
// be shadowed by, or shadow, the `/:id/showcase/*` authenticated routes below.
// `optionalAuth` means a signed-in visitor is recognised but nothing requires a
// session, a membership or a Verse subaccount to read public work.

router.get("/showcase/public/:slug/wall", optionalAuth, publicRateLimit("showcase-public", 60, 60), async (req, res) => {
  try {
    const wall = await getPublicShowcaseWall({
      slug: req.params.slug,
      limit: req.query.limit,
      cursor: req.query.cursor,
      series: req.query.series,
    });
    // THE PUBLIC WALL IS SHARED-CACHEABLE, so it must not vary by viewer.
    // `optionalAuth` never attaches eligibility, so `applyContentAccess` treats
    // every caller here as anonymous and adult-only Works are withheld from all
    // of them — signed in or not. That keeps one answer per URL, which is what
    // `max-age=30` on a public cache requires, and it is the right answer
    // anyway: an unknown age is not adulthood, and a public page has no age.
    // An adult who wants this Work reads it through the member route below.
    const { items: works } = await applyContentAccess(wall.works || [], req);
    res.set("Cache-Control", "public, max-age=30");
    return res.json({ ok: true, ...wall, works });
  } catch (err) {
    return sendFailure(res, err, "showcase.public.wall");
  }
});

router.get("/showcase/public/:slug/works/:workId", optionalAuth, publicRateLimit("showcase-public", 60, 60), async (req, res) => {
  try {
    const result = await getPublicShowcaseWork({ slug: req.params.slug, workId: req.params.workId });
    // Same uniform public answer as the wall, for the same caching reason.
    const guarded = await guardSingleContent(result.work, req);
    if (!guarded.item) return res.status(404).json({ ok: false, error: "Work not found" });
    res.set("Cache-Control", "public, max-age=30");
    return res.json({ ok: true, ...result, work: guarded.item });
  } catch (err) {
    return sendFailure(res, err, "showcase.public.work");
  }
});

const publicWorkImage = [
  optionalAuth,
  publicRateLimit("showcase-public-media", 60, 240),
  async (req, res) => {
    try {
      const result = await getPublicShowcaseWorkImageTarget({ slug: req.params.slug, workId: req.params.workId });
      return await streamImageAccess(req, res, result, { publicScope: true });
    } catch (err) {
      return sendFailure(res, err, "showcase.public.work.image");
    }
  },
];
router.get("/showcase/public/:slug/works/:workId/image", ...publicWorkImage);
// HEAD is registered explicitly so a metadata request is not answered by
// pulling the whole object across the private plane.
router.head("/showcase/public/:slug/works/:workId/image", ...publicWorkImage);

// ── Authenticated boundary ───────────────────────────────────────────────────

router.get("/:id/showcase/runtime", requireAuth, rateLimit("showcase-read", 60, 120), async (req, res) => {
  try {
    const runtime = await getShowcaseRuntimeProjection({ verseId: req.params.id, userId: req.user?.id });
    res.set("Cache-Control", "private, no-store");
    return res.json({ ok: true, runtime });
  } catch (err) {
    return sendFailure(res, err, "showcase.runtime");
  }
});

router.get("/:id/showcase/works", requireAuth, rateLimit("showcase-read", 60, 120), async (req, res) => {
  try {
    const context = await resolveShowcaseRuntimeAuthority({ verseId: req.params.id, userId: req.user?.id });
    const result = await listShowcaseWorks(context, {
      series: req.query.series,
      limit: req.query.limit,
      cursor: req.query.cursor,
    });
    // `private, no-store`, so unlike the public wall this one may — and does —
    // vary by viewer: an adult member sees adult-marked Works here.
    const { items: works } = await applyContentAccess(result.works || [], req);
    res.set("Cache-Control", "private, no-store");
    return res.json({ ok: true, ...result, works });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.list");
  }
});

router.get("/:id/showcase/works/:workId", requireAuth, rateLimit("showcase-read", 60, 120), async (req, res) => {
  try {
    const context = await resolveShowcaseRuntimeAuthority({ verseId: req.params.id, userId: req.user?.id });
    const work = await getShowcaseWork(context, req.params.workId);
    const guarded = await guardSingleContent(work, req);
    if (!guarded.item) return res.status(404).json({ ok: false, error: "Work not found" });
    res.set("Cache-Control", "private, no-store");
    return res.json({ ok: true, work: guarded.item });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.get");
  }
});

const memberWorkImage = [
  requireAuth,
  rateLimit("showcase-media", 60, 240),
  async (req, res) => {
    try {
      const context = await resolveShowcaseRuntimeAuthority({ verseId: req.params.id, userId: req.user?.id });
      const result = await getShowcaseWorkImageTarget(context, req.params.workId);
      return await streamImageAccess(req, res, result, { publicScope: false });
    } catch (err) {
      return sendFailure(res, err, "showcase.works.image");
    }
  },
];
router.get("/:id/showcase/works/:workId/image", ...memberWorkImage);
router.head("/:id/showcase/works/:workId/image", ...memberWorkImage);

router.post("/:id/showcase/works", requireAuth, rateLimit("showcase-write", 60, 20), async (req, res) => {
  try {
    const result = await createShowcaseWork({ verseId: req.params.id, userId: req.user?.id, body: req.body });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.create");
  }
});

router.patch("/:id/showcase/works/:workId", requireAuth, rateLimit("showcase-write", 60, 20), async (req, res) => {
  try {
    const result = await mutateShowcaseWork({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      operation: "edit", body: req.body,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.edit");
  }
});

router.delete("/:id/showcase/works/:workId", requireAuth, rateLimit("showcase-write", 60, 12), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.length !== 1 || keys[0] !== "expectedUpdatedAt") {
      throw new ShowcaseRuntimeError("SHOWCASE_MUTATION_INVALID", "Invalid delete request.", 400);
    }
    const result = await deleteShowcaseWork({
      verseId: req.params.id,
      userId: req.user?.id,
      workId: req.params.workId,
      expectedUpdatedAt: req.body.expectedUpdatedAt,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.delete");
  }
});

router.post("/:id/showcase/works/:workId/feature", requireAuth, rateLimit("showcase-write", 60, 30), async (req, res) => {
  try {
    const result = await mutateShowcaseWork({
      verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
      operation: "feature", body: req.body,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.works.feature");
  }
});

// Main Work media intake. `uploadResource` already bounds this to ONE file, a
// 12MB ceiling and Resource Core's image MIME allowlist, which is what closes
// the old "ten files, video types accepted" gap on the generic post route.
router.post(
  "/:id/showcase/media",
  requireAuth,
  rateLimit("showcase-media-write", 60, 30),
  uploadResource.single("file"),
  async (req, res) => {
    try {
      const result = await uploadShowcaseWorkImage({
        verseId: req.params.id,
        userId: req.user?.id,
        file: req.file || null,
        idempotencyKey: req.body?.idempotencyKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.media.upload");
    }
  },
);

// PS-FUNC-IOS-717: status-first recovery for an ambiguous upload. Read-only:
// absent | in_flight | staged | bound | discarded (upload-status-contract.json).
router.get("/:id/showcase/media/uploads/:uploadId", requireAuth, rateLimit("showcase-read", 60, 120), async (req, res) => {
  try {
    const result = await readShowcaseWorkImageUpload({ verseId: req.params.id, userId: req.user?.id, uploadId: req.params.uploadId });
    return res.set("Cache-Control", "no-store").json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.media.uploadStatus");
  }
});

router.delete("/:id/showcase/media/:resourceId", requireAuth, rateLimit("showcase-media-write", 60, 30), async (req, res) => {
  try {
    const result = await discardShowcaseWorkImage({
      verseId: req.params.id, userId: req.user?.id, resourceId: req.params.resourceId,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.media.discard");
  }
});

// Share is a server action, not an acknowledgement: it returns the canonical
// link AND states whether that link is genuinely publicly readable. The setup
// task is persisted here, as the outcome of producing a real link.
router.post("/:id/showcase/share", requireAuth, rateLimit("showcase-write", 60, 30), async (req, res) => {
  try {
    const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
    if (keys.some((key) => !new Set(["target", "workId"]).has(key))) {
      throw new ShowcaseRuntimeError("SHOWCASE_SHARE_INVALID", "Invalid share request.", 400);
    }
    const result = await resolveShowcaseShare({
      verseId: req.params.id,
      userId: req.user?.id,
      target: req.body?.target || "wall",
      workId: req.body?.workId ?? null,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return sendFailure(res, err, "showcase.share");
  }
});

// A view is an explicit, rate-limited write. It is deliberately NOT folded into
// the read routes: opening a list must never move a counter.
router.post(
  "/:id/showcase/works/:workId/view",
  requireAuth,
  rateLimit("showcase-view", 60, 120),
  async (req, res) => {
    try {
      const result = await recordShowcaseWorkView({
        verseId: req.params.id,
        userId: req.user?.id,
        workId: req.params.workId,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.work.view");
    }
  },
);

// ── Work discussion ──────────────────────────────────────────────────────────
//
// Both routes are `requireAuth`: the shared discussion authority has no
// anonymous read primitive, so a public wall exposes no thread rather than a
// guessed one. The Work id is a PATH parameter, so a request can only ever
// address a discussion inside the Verse it named, and the service re-proves the
// viewer may read that Work before either call touches a comment row.
router.get(
  "/:id/showcase/works/:workId/discussion",
  requireAuth,
  rateLimit("showcase-read", 60, 120),
  async (req, res) => {
    try {
      const result = await listShowcaseDiscussion({
        verseId: req.params.id,
        userId: req.user?.id,
        workId: req.params.workId,
        limit: req.query?.limit,
        cursor: req.query?.cursor,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.discussion.list");
    }
  },
);

router.get(
  "/:id/showcase/works/:workId/discussion/:commentId/replies",
  requireAuth,
  rateLimit("showcase-read", 60, 120),
  async (req, res) => {
    try {
      return res.json({ ok: true, ...(await listShowcaseDiscussionReplies({
        verseId: req.params.id, userId: req.user?.id, workId: req.params.workId, parentId: req.params.commentId,
        limit: req.query.limit, cursor: req.query.cursor,
      })) });
    } catch (err) { return sendFailure(res, err, "showcase.discussion.replies"); }
  },
);

router.post(
  "/:id/showcase/works/:workId/discussion",
  requireAuth,
  rateLimit("showcase-comment", 60, 20),
  screenTextBeforeWrite("showcase_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }),
  async (req, res) => {
    try {
      const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
      if (keys.some((key) => !new Set(["text", "parentId", "operationId"]).has(key))) {
        throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_INVALID", "Invalid comment request.", 400);
      }
      const result = await createShowcaseDiscussionComment({
        verseId: req.params.id,
        userId: req.user?.id,
        workId: req.params.workId,
        text: req.body?.text,
        parentId: req.body?.parentId ?? null,
        operation: await nativeDiscussionOperation(req, "showcase_wall"),
      });
      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.discussion.create");
    }
  },
);

router.patch(
  "/:id/showcase/works/:workId/discussion/:commentId",
  requireAuth,
  rateLimit("showcase-comment-mutate", 60, 30),
  screenTextBeforeWrite("showcase_comment", ["text"]),
  async (req, res) => {
    try {
      const keys = req.body && typeof req.body === "object" ? Object.keys(req.body) : [];
      if (keys.length !== 1 || keys[0] !== "text") {
        throw new ShowcaseRuntimeError("SHOWCASE_COMMENT_INVALID", "Invalid comment request.", 400);
      }
      const result = await mutateShowcaseDiscussionComment({
        verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
        commentId: req.params.commentId, operation: "edit", text: req.body?.text,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.discussion.edit");
    }
  },
);

router.delete(
  "/:id/showcase/works/:workId/discussion/:commentId",
  requireAuth,
  rateLimit("showcase-comment-mutate", 60, 30),
  async (req, res) => {
    try {
      const result = await mutateShowcaseDiscussionComment({
        verseId: req.params.id, userId: req.user?.id, workId: req.params.workId,
        commentId: req.params.commentId, operation: "delete",
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return sendFailure(res, err, "showcase.discussion.delete");
    }
  },
);

export default router;
export const __test = Object.freeze({ streamImageAccess, memberWorkImageCache });
