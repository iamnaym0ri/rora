import { isReaderWork, LIKES_NOT_OFFERED } from "./postEngagement.js";
import { withPostMutationCounts } from "./postMutationCounts.js";
import { projectVerseComments } from './verseCommentProjection.js';
import { requestOperation, readOperationResult, operationError } from "../reliability/operationIdentity.js";
import { supabase } from "../../shared/db.js";
import { canReadMainPost, mainPostAudience, persistedMainVisibility } from "../contracts/mainPostAudience.js";
import { accessiblePostReference, versePostParticipation, verseMembershipRequired } from "./mainPostAccess.js";
import { dispatchMediaInvalidation } from '../../mediaArch/mediaInvalidation.js';
/**
 * Main Content Service
 *
 * V1 canonical endpoints for Main-native content (posts + tweets).
 * All responses conform to mainContentContract shapes.
 *
 * Endpoints:
 *   POST   /rora/main/content/create
 *   GET    /rora/main/content/list
 *   POST   /rora/main/content/delete-batch
 *   DELETE /rora/main/content/:postId
 *   GET    /rora/main/content/:postId
 *   POST   /rora/main/content/:postId/like
 *   GET    /rora/main/content/:postId/interactions
 *   POST   /rora/main/content/:postId/interaction
 *   GET    /rora/main/content/:postId/likes
 */

import * as model from "../models/mainContentModel.js";
import {
  toMainContentRow,
  toInteractionRow,
  buildCursor,
  MEDIA_POLICY,
  getAllowedMimes,
  CONTENT_POLICY_DEFAULTS,
  resolveContentPolicy,
  extractMentionUsernames,
  resolveVideoMeta,
} from "../contracts/mainContentContract.js";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { projectMediaUrl } from "../../mediaArch/mediaProjection.js";
import { emitPostLiked, emitPostUnliked, emitCommentCreated, emitMentionsFromText } from "./inboxService.js";
import { resolveUsernames } from "../models/identityModel.js";
import { emitPostedMainContent } from "./friendActivityService.js";
import {
  moderateMainPost,
  moderateComment,
  filterPosts,
  filterSinglePost,
  filterComments,
} from "../../moderationArch/moderationHooks.js";
import { applyContentAccess, guardSingleContent } from "./contentAccessService.js";
import { readContentWarning } from "../../verseArch/contracts/contentWarning.js";
import { recordPostMediaRestriction } from "../../mediaArch/mediaRestrictions.js";
import { classifyContent } from "../contracts/contentEligibility.js";
import { GATE_OUTCOMES, gateBlockFor, screenForPublication } from "../../moderationArch/moderation/publicationGate.js";
import { getPostPublicationReview } from "../../moderationArch/moderation/publicationReview.js";
import { logger } from "../../shared/logger.js";
import { mutateOwnedComment } from "../../shared/commentMutationModel.js";
import { deleteResourceObject } from "../../shared/resourceStorage.js";
import { verseCommentMute, verseCommentMutedBody } from "./verseCommentMute.js";
import { composerStageConsumedError, parseComposerStagedMedia, resolveComposerMedia } from "../../shared/composerStagedMedia.js";
import { sendMediaError, toTypedMediaError } from "../../shared/mediaErrors.js";

// ─── Helpers ────────────────────────────────────────────────────

async function toCreatedContentResponse(row, author) {
  const review = await getPostPublicationReview(row.id);
  return { ...toMainContentRow(row, author, false), ...(review ? { review } : {}) };
}

function buildAuthorInfo(userId, userMap, profileMap) {
  const u = userMap[userId];
  const p = profileMap[userId];
  return {
    userId,
    username: u?.username || "user",
    displayName: u?.name || u?.username || "user",
    // Projected: this is the same URL-only profile column, and it reaches the
    // browser on every post. `resolveProfilePicture` is not used here because
    // this contract returns "" for absent rather than the enforced default.
    pfp: projectMediaUrl(p?.profile_picture || ""),
    // OVERLAY-RESOLVED: `mainContentModel.resolveAuthors` runs every profile
    // row through `getEffectiveProfileVisibilityMany` before it reaches here,
    // so this key carries the resolved answer rather than the profile row's own
    // (which is a legacy fallback, absent on every live row). Reading it raw
    // from a profile that has NOT been through that overlay reports "public"
    // for a user who chose otherwise in Settings.
    profileVisibility: p?.privacy_settings?.profileVisibility || "public",
  };
}

// ─── Media Policy Validation ────────────────────────────────────

function validateMediaPolicy(files) {
  if (!files || files.length === 0) return null;

  if (files.length > MEDIA_POLICY.maxFiles) {
    return `Media policy: too many files (max ${MEDIA_POLICY.maxFiles})`;
  }

  const allowed = getAllowedMimes();
  let totalSize = 0;

  for (const file of files) {
    const mime = String(file.mimetype || "").toLowerCase();
    if (!allowed.has(mime)) {
      return `Media policy: unsupported file type "${mime}". Allowed: image/jpeg, image/png, image/webp, video/mp4, video/webm, video/quicktime`;
    }

    const isVideo = mime.startsWith("video/");
    const maxSize = isVideo ? MEDIA_POLICY.maxFileSizeVideo : MEDIA_POLICY.maxFileSizeImage;
    if (file.size > maxSize) {
      const limitMB = Math.round(maxSize / (1024 * 1024));
      return `Media policy: file "${file.originalname}" exceeds ${limitMB}MB limit`;
    }

    totalSize += file.size;
  }

  if (totalSize > MEDIA_POLICY.maxTotalSize) {
    const limitMB = Math.round(MEDIA_POLICY.maxTotalSize / (1024 * 1024));
    return `Media policy: total upload size exceeds ${limitMB}MB limit`;
  }

  return null;
}

// SQL captures old media references transactionally before post removal.
// Dispatch failure does not lose the durable cleanup task or restore the post.
async function cleanupOwnedMainContentMedia() {
  await dispatchMediaInvalidation();
}

// ─── Create ─────────────────────────────────────────────────────

/**
 * POST /rora/main/content/create
 * Accepts multipart form-data (media files) + JSON fields.
 */
export async function createContent(req, res) {
  try {
    const userId = req.session.user.id;
    const {
      postType, textContent, caption, hashtags, visibility, blocks,
      allowLikes, allowComments, replyPermission, contentWarning,
    } = req.body;

    if (!postType || (postType !== "post" && postType !== "tweet")) {
      return res.status(400).json({ error: "postType must be 'post' or 'tweet'" });
    }

    if (postType === "tweet" && (!textContent || !String(textContent).trim())) {
      return res.status(400).json({ error: "Tweet requires textContent" });
    }

    // Media policy enforcement
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    // PS-FUNC-API-066 (composer-stage-2026-11-01.1): media staged on attach are consumed by reference below, after
    // the operation receipt check. The same media policy applies to their declared sources. Never both in one create.
    let stagedMedia = null;
    try { stagedMedia = parseComposerStagedMedia('main_post', req.body.stagedMedia); }
    catch (stageErr) { return res.status(stageErr.status || 400).json({ error: 'Invalid staged media', code: stageErr.code || 'invalid_attachment_source' }); }
    if (stagedMedia && uploadedFiles.length) {
      return res.status(400).json({ error: 'Send each picked file either staged or uploaded, not both.', code: 'staged_media_mixed' });
    }
    const mediaPolicyError = validateMediaPolicy(stagedMedia
      ? stagedMedia.items.map((item) => ({ mimetype: item.source.type, size: item.source.size, originalname: item.source.name }))
      : uploadedFiles);
    if (mediaPolicyError) {
      return res.status(400).json({ error: mediaPolicyError });
    }

    const operation = await requestOperation(req, userId, 'main_post');
    // PS-FUNC-API-728: the catch below reads this operation's receipt if the insert refuses a consumed stage.
    req.__mainPostOperation = operation;
    const previous = await readOperationResult(operation);
    if (previous) return res.status(201).json(await toCreatedContentResponse(previous, { userId, username: req.session.user.username, displayName: req.session.user.name, pfp: req.session.user.pfp }));

    // Upload media files
    const urls = [];
    const storageObjects = [];
    if (stagedMedia) {
      let resolvedStages;
      try { resolvedStages = await resolveComposerMedia({ kind: 'main_post', userId, scope: {}, stagedMedia }); }
      catch (stageErr) {
        if (stageErr?.attachmentBoundary) return res.status(stageErr.status).json({ error: 'Staged media unavailable', code: stageErr.code });
        if (sendMediaError(res, toTypedMediaError(stageErr))) return;
        throw stageErr;
      }
      for (const staged of resolvedStages) {
        urls.push(staged.publicUrl);
        storageObjects.push({ bucket: staged.bucket, objectKey: staged.objectKey, type: staged.mime });
      }
    }
    for (const [fileIndex, file] of uploadedFiles.entries()) {
      const up = await uploadToBucket({ file, folder: `shell/posts/${userId}`, requestKey: operation ? `${operation.id}:${fileIndex}` : undefined });
      urls.push(up.publicUrl);
      if (up.objectKey) {
        storageObjects.push({
          bucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
          objectKey: up.objectKey,
          type: file.mimetype,
        });
      }
    }

    const mediaPayload = urls.length > 0 ? { visualMedia: urls, caption: caption || null } : null;

    const hashtagArray =
      typeof hashtags === "string" && hashtags.trim().length > 0
        ? hashtags.split(/\s+/).filter((t) => t.startsWith("#")).map((t) => t.toLowerCase())
        : Array.isArray(hashtags) ? hashtags : null;

    // Parse blocks (edit metadata)
    let parsedBlocks = null;
    if (blocks) {
      try { parsedBlocks = typeof blocks === "string" ? JSON.parse(blocks) : blocks; } catch { parsedBlocks = null; }
    }

    // Build content policy
    const contentPolicy = {
      allowLikes: parseBool(allowLikes, CONTENT_POLICY_DEFAULTS.allowLikes),
      allowComments: parseBool(allowComments, CONTENT_POLICY_DEFAULTS.allowComments),
      replyPermission: ["everyone", "friends", "mentioned_only", "nobody"].includes(replyPermission)
        ? replyPermission
        : CONTENT_POLICY_DEFAULTS.replyPermission,
    };

    // ── The publication gate ──
    // Before the insert, not after it. Every other moderation hook in this
    // codebase runs once the row is committed, and a post with no moderation
    // state reads as visible — so "screened" has always meant "published, then
    // maybe taken down". Refused content is never written at all; held content
    // is written with a gate block the database trigger turns into
    // soft_hidden + pending_review in the same transaction as the insert.
    //
    // Uploads have already happened by this point, so a refusal leaves objects
    // behind. That is deliberate: screening the text before the upload and the
    // media after would mean two gates with two verdicts to reconcile. The
    // existing staged-media cleanup owns the orphans.
    const gate = await screenForPublication({
      text: [textContent, caption].filter(Boolean).join("\n"),
      mediaUrls: urls,
      surface: "main_post",
    });
    if (gate.outcome === GATE_OUTCOMES.REJECTED) {
      logger.warn({ context: "mainContent.createContent", userId, reasonCodes: gate.reasonCodes },
        "Publication refused by the gate");
      return res.status(422).json({ error: gate.safeReason, code: "content_refused" });
    }

    // Build metadata
    const metadata = {};
    if (parsedBlocks) metadata.blocks = parsedBlocks;
    metadata.contentPolicy = contentPolicy;
    // The same normaliser the Verse composers' marks go through, so "true" from
    // a multipart form and a real boolean mean the same thing on both surfaces.
    // Only written when set, so a post made without the control carries no key
    // and classifies exactly as every post before it did.
    if (readContentWarning(contentWarning)) metadata.contentWarning = true;
    if (storageObjects.length) metadata.storageObjects = storageObjects;
    // Read by `rora_post_publication_hold_v1` on insert. Absent when the gate
    // approved, so an approved post is byte-for-byte what it was before.
    const gateBlock = gateBlockFor(gate);
    if (gateBlock) metadata.moderationGate = gateBlock;

    // Parse and resolve mentions
    const mentionSource = postType === "tweet" ? textContent : caption;
    const mentionUsernames = extractMentionUsernames(mentionSource);
    let resolvedMentions = [];
    if (mentionUsernames.length > 0) {
      try {
        // identityModel's resolver is case-insensitive; the mainContentModel
        // one it replaces matched exact lowercase and so never resolved the
        // 11-of-40 accounts with a mixed-case username.
        resolvedMentions = await resolveUsernames(mentionUsernames);
      } catch {
        // Non-critical: store empty if resolution fails
      }
    }

    const row = await model.createContent({
      userId,
      postType,
      textContent: textContent || null,
      caption: caption || null,
      media: mediaPayload,
      hashtags: hashtagArray,
      visibility: persistedMainVisibility(visibility),
      metadata,
      mentions: resolvedMentions,
      operation,
    });

    // Fence the bytes too. Keeping a marked post out of a feed does nothing to
    // its media URL, which resolves without a session and is publicly
    // cacheable — see mediaRestrictions.js. Awaited, because publishing the
    // post before its media is fenced is the window this is meant to close.
    await recordPostMediaRestriction(row.id, classifyContent(metadata).effective, { metadata, media: mediaPayload });

    const user = req.session.user;
    const author = {
      userId,
      username: user.username,
      displayName: user.name || user.username,
      pfp: user.pfp || "",
      profileVisibility: "public",
    };

    if (row.operationReplayed) return res.status(201).json(await toCreatedContentResponse(row, author));

    // ── Write-time moderation ──
    const modResult = await moderateMainPost(row);
    if (modResult.blocked) {
      // Content was auto-removed or quarantined — still return 201
      // but the read filter will hide it from other users
      logger.warn(
        { context: "mainContent.createContent", postId: row.id, visibility: modResult.decision?.visibility || null },
        "Created content was blocked by moderation"
      );
    }

    const contentRow = await toCreatedContentResponse(row, author);

    // Emit mention inbox events (fire-and-forget)
    emitMentionsFromText({
      text: String(mentionSource || ""),
      mentionerId: userId,
      mentionerUsername: user.username,
      mentionerPfp: user.pfp,
      postId: row.id,
      postType: row.post_type,
    }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Post mention fan-out failed'));

    // Fire-and-forget: fan-out to friends
    emitPostedMainContent(userId, row.id, postType);

    return res.status(201).json(contentRow);
  } catch (err) {
    // PS-FUNC-API-728: the insert refused a staged file another post already consumed; nothing was written.
    // If this keyed create's receipt exists, the holder is this same create (a lost-response retry raced its
    // original): answer its committed result. Otherwise the refusal is definite.
    const consumedStage = composerStageConsumedError(err);
    if (consumedStage) {
      const keyed = req.__mainPostOperation;
      if (keyed) {
        try {
          const committed = await readOperationResult(keyed);
          if (committed) return res.status(201).json(await toCreatedContentResponse(committed, { userId: req.session.user.id, username: req.session.user.username, displayName: req.session.user.name, pfp: req.session.user.pfp }));
        } catch {
          return res.status(503).json({ code: 'operation_status_unavailable' });
        }
      }
      if (sendMediaError(res, consumedStage)) return;
    }
    const failure = operationError(err);
    if (failure) return res.status(failure.status).json(failure.body);
    logger.error({ err, context: "mainContent.createContent" }, "Failed to create content");
    return res.status(500).json({ error: "Failed to create content" });
  }
}

// ─── List ───────────────────────────────────────────────────────

/**
 * GET /rora/main/content/list?limit=&before=&since=&authorUserId=&type=
 * Returns { items: MainContentRow[], hasMore, nextCursor }
 */
export async function listContent(req, res) {
  try {
    const userId = req.session.user.id;
    const limit = Math.max(1, Math.min(parseInt(req.query.limit) || 20, 80));
    const before = req.query.before || null;
    const since = req.query.since || null;
    const authorUserId = req.query.authorUserId ? parseInt(req.query.authorUserId) : null;
    const type = req.query.type || null;

    const { rows, hasMore } = await model.listContent({ limit, before, since, authorUserId, type, viewerUserId: userId });

    if (rows.length === 0) {
      return res.json({ items: [], hasMore: false, nextCursor: null });
    }

    // Batch resolve authors
    const authorIds = [...new Set(rows.map((r) => r.user_id))];
    const { userMap, profileMap } = await model.resolveAuthors(authorIds);

    // Batch check liked-by-me
    const postIds = rows.map((r) => r.id);
    const likedSet = await model.checkLikedBatch(postIds, userId);

    const rawItems = rows.map((row) => {
      const author = buildAuthorInfo(row.user_id, userMap, profileMap);
      return toMainContentRow(row, author, likedSet.has(row.id));
    });

    // ── Read-time moderation filter ──
    const items = await filterPosts(rawItems, userId);

    // ── Read-time age and classification filter ──
    // `toMainContentRow` does not project `metadata`, so the classification is
    // carried across from the rows it was built from rather than re-queried.
    const metadataById = new Map(rows.map((row) => [String(row.id), row.metadata ?? null]));
    const { items: permitted } = await applyContentAccess(items, req, {
      metadataOf: (item) => metadataById.get(String(item?.id)),
    });

    // The cursor comes from the last row the viewer actually received. A
    // placeholder keeps its cursor for exactly this reason: paging past a
    // restricted post must not skip the page that follows it.
    const nextCursor = hasMore ? permitted[permitted.length - 1]?.cursor || null : null;

    return res.json({ items: permitted, hasMore, nextCursor });
  } catch (err) {
    logger.error({ err, context: "mainContent.listContent" }, "Failed to list content");
    return res.status(500).json({ error: "Failed to list content" });
  }
}

// ─── Single ─────────────────────────────────────────────────────

/**
 * GET /rora/main/content/:postId
 * Returns a single MainContentRow.
 */
export async function getContent(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const row = await model.getContentById(postId);
    if (!canReadMainPost(row, await mainPostAudience(userId))) return res.status(404).json({ error: "Content not found" });

    const { userMap, profileMap } = await model.resolveAuthors([row.user_id]);
    const author = buildAuthorInfo(row.user_id, userMap, profileMap);
    const likedSet = await model.checkLikedBatch([postId], userId);

    const contentRow = toMainContentRow(row, author, likedSet.has(postId));

    // ── Read-time moderation filter ──
    const filtered = await filterSinglePost(contentRow, userId);
    if (!filtered) return res.status(404).json({ error: "Content not found" });

    // ── Read-time age and classification filter ──
    // The same 404 the audience check above returns, for the same reason: a
    // different status would tell someone refused the post that it exists.
    const guarded = await guardSingleContent(filtered, req, { metadataOf: () => row?.metadata ?? null });
    if (!guarded.item) return res.status(404).json({ error: "Content not found" });

    return res.json(guarded.item);
  } catch (err) {
    logger.error({ err, context: "mainContent.getContent" }, "Failed to get content");
    return res.status(500).json({ error: "Failed to get content" });
  }
}

// ─── Delete ─────────────────────────────────────────────────────

/**
 * DELETE /rora/main/content/:postId
 * Returns { deleted, postId }
 */
export async function deleteContent(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      return res.status(400).json({ error: "Missing postId" });
    }

    const deletedRows = await model.deleteOwnedMainContent([postId], userId);
    if (!deletedRows || deletedRows.length !== 1) {
      return res.status(404).json({ error: "Content not found" });
    }

    await cleanupOwnedMainContentMedia(deletedRows, userId);

    return res.json({ deleted: true, postId });
  } catch (err) {
    logger.error({ err, context: "mainContent.deleteContent" }, "Failed to delete content");
    return res.status(500).json({ error: "Failed to delete content" });
  }
}

/**
 * POST /rora/main/content/delete-batch
 * Body: { postIds: number[] }
 * Returns { deleted, postIds, count }
 */
export async function deleteContentBatch(req, res) {
  try {
    const userId = req.session.user.id;
    const postIds = Array.isArray(req.body?.postIds)
      ? req.body.postIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
      : [];

    if (!postIds.length) {
      return res.status(400).json({ error: "postIds required" });
    }

    const deletedRows = await model.deleteOwnedMainContent(postIds, userId);
    if (!deletedRows || deletedRows.length !== postIds.length) {
      return res.status(404).json({ error: "Content not found" });
    }

    await cleanupOwnedMainContentMedia(deletedRows, userId);

    return res.json({
      deleted: true,
      postIds,
      count: postIds.length,
    });
  } catch (err) {
    logger.error({ err, context: "mainContent.deleteContentBatch" }, "Failed to batch delete content");
    return res.status(500).json({ error: "Failed to delete content" });
  }
}

// ─── Like Toggle ────────────────────────────────────────────────

/**
 * POST /rora/main/content/:postId/like
 * Returns { liked, likeCount }
 */
export async function toggleLike(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    // Enforcement: check allowLikes
    const postData = await accessiblePostReference(postId, userId);
    if (!postData) return res.status(404).json({ error: "Content not found" });
    // 2.2.19k S1.2: a Reader work takes no like.
    if (isReaderWork(postData)) return res.status(409).json(LIKES_NOT_OFFERED);
    // A like on a Verse post takes a seat in its Verse, not only the right to read it.
    if (!(await versePostParticipation(postData, userId)).participant) {
      return res.status(403).json(verseMembershipRequired(postData));
    }

    const policy = resolveContentPolicy(postData.metadata);
    if (!policy.allowLikes) {
      return res.status(403).json({ error: "Likes disabled" });
    }

    const result = await model.toggleLike({ postId, userId });

    // Inbox event (fire-and-forget)
    try {
      if (postData.user_id !== userId) {
        const user = req.session.user;
        if (result.liked) {
          emitPostLiked({
            likerId: userId,
            likerUsername: user.username,
            likerPfp: user.pfp,
            postId,
            postType: postData.post_type,
            postAuthorId: postData.user_id,
          }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
        } else {
          emitPostUnliked({ likerId: userId, postId }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
        }
      }
    } catch {
      // Non-critical
    }

    return res.json(await withPostMutationCounts({ liked: result.liked, likeCount: result.like_count }, postId, userId, req.viewerEligibility));
  } catch (err) {
    logger.error({ err, context: "mainContent.toggleLike" }, "Failed to toggle like");
    return res.status(500).json({ error: "Failed to toggle like" });
  }
}

// ─── Get Interactions ───────────────────────────────────────────

/**
 * GET /rora/main/content/:postId/interactions
 * Returns { interactions: InteractionRow[] }
 */
export async function getInteractions(req, res) {
  try {
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });
    const parent = await accessiblePostReference(postId, req.session.user.id);
    if (!parent) return res.status(404).json({ error: "Content not found" });

    const rows = await model.getInteractions(postId);
    if (rows.length === 0) return res.json({ interactions: [] });

    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const { userMap, profileMap } = await model.resolveAuthors(userIds);

    const rawInteractions = rows.map((row) => {
      const info = buildAuthorInfo(row.user_id, userMap, profileMap);
      return toInteractionRow(row, info);
    });

    // ── Read-time moderation filter ──
    const interactions = await filterComments(rawInteractions, req.session.user.id);

    return res.json({ interactions });
  } catch (err) {
    logger.error({ err, context: "mainContent.getInteractions" }, "Failed to fetch interactions");
    return res.status(500).json({ error: "Failed to fetch interactions" });
  }
}

// ─── Create Interaction ─────────────────────────────────────────

/**
 * POST /rora/main/content/:postId/interaction
 * Body: { text, parent_comment_id? }
 * Returns { interaction: InteractionRow }
 */
export async function createInteraction(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    const { text, parent_comment_id: parentCommentId = null } = req.body;

    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Comment text required" });
    }

    // Enforcement: check allowComments + replyPermission
    const postData = await accessiblePostReference(postId, userId);
    if (!postData) return res.status(404).json({ error: "Content not found" });
    // So does a comment: reading a public Verse post is not a seat in its Verse.
    if (!(await versePostParticipation(postData, userId)).participant) {
      return res.status(403).json(verseMembershipRequired(postData));
    }

    const policy = resolveContentPolicy(postData.metadata);

    if (!policy.allowComments) {
      return res.status(403).json({ error: "Comments disabled" });
    }

    // Reply permission enforcement for tweets
    if (postData.post_type === "tweet" && postData.user_id !== userId) {
      const perm = policy.replyPermission;

      if (perm === "nobody") {
        return res.status(403).json({ error: "Replies disabled for this tweet" });
      }

      if (perm === "friends") {
        const isFriend = await model.areFriends(postData.user_id, userId);
        if (!isFriend) {
          return res.status(403).json({ error: "Only friends can reply to this tweet" });
        }
      }

      if (perm === "mentioned_only") {
        const mentions = Array.isArray(postData.mentions) ? postData.mentions : [];
        const isMentioned = mentions.some((m) => m.userId === userId);
        if (!isMentioned) {
          return res.status(403).json({ error: "Only mentioned users can reply to this tweet" });
        }
      }
    }

    if (parentCommentId) {
      const { data: parent, error } = await supabase
        .from('rora_comments').select('id').eq('id', parentCommentId).eq('post_id', postId).maybeSingle();
      if (error) throw error;
      if (!parent) return res.status(404).json({ error: 'Comment not found' });
    }

    const operation = await requestOperation(req, userId, 'main_comment');
    const previous = await readOperationResult(operation);
    if (previous) return res.status(201).json(await withPostMutationCounts({ interaction: toInteractionRow(previous, { userId, username: req.session.user.username, displayName: req.session.user.name, pfp: req.session.user.pfp }) }, postId, userId, req.viewerEligibility));
    const comment = await model.createInteraction({
      postId,
      userId,
      text,
      parentCommentId,
      operation,
    });

    if (comment.operationReplayed) return res.status(201).json(await withPostMutationCounts({ interaction: toInteractionRow(comment, { userId, username: req.session.user.username, displayName: req.session.user.name, pfp: req.session.user.pfp }) }, postId, userId, req.viewerEligibility));

    // ── Write-time moderation for comment ──
    moderateComment({ ...comment, user_id: userId, post_id: postId }, "main").catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    const user = req.session.user;
    const userInfo = {
      userId,
      username: user.username,
      displayName: user.name || user.username,
      pfp: user.pfp || "",
      profileVisibility: "public",
    };

    // Inbox event (fire-and-forget)
    try {
      if (postData.user_id !== userId) {
        emitCommentCreated({
          commenterId: userId,
          commenterUsername: user.username,
          commenterPfp: user.pfp,
          postId,
          postType: postData.post_type,
          postAuthorId: postData.user_id,
          commentId: comment.id,
          commentPreview: String(text).trim(),
          parentCommentId: parentCommentId || null,
        }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
      }
    } catch {
      // Non-critical
    }

    // Mention fan-out (fire-and-forget). The post author is skipped: they
    // already received the comment event above, so "@author nice post" is one
    // card, not two. The shared helper also resolves handles case-insensitively.
    emitMentionsFromText({
      text: String(text).trim(),
      mentionerId: userId,
      mentionerUsername: user.username,
      mentionerPfp: user.pfp,
      skipUserIds: [postData.user_id],
      postId,
      postType: postData.post_type,
      commentId: comment.id,
      parentCommentId: parentCommentId || null,
    }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Comment mention fan-out failed'));

    return res.status(201).json(await withPostMutationCounts({ interaction: toInteractionRow(comment, userInfo) }, postId, userId, req.viewerEligibility));
  } catch (err) {
    const failure = operationError(err);
    if (failure) return res.status(failure.status).json(failure.body);
    logger.error({ err, context: "mainContent.createInteraction" }, "Failed to create comment");
    return res.status(500).json({ error: "Failed to create comment" });
  }
}

async function mutateInteraction(req, res, operation) {
  const userId = Number(req.session?.user?.id || req.user?.id);
  const postId = Number(req.params.postId);
  const commentId = Number(req.params.commentId);
  if (!Number.isSafeInteger(postId) || postId <= 0 || !Number.isSafeInteger(commentId) || commentId <= 0) {
    return res.status(400).json({ error: "Invalid comment target" });
  }

  // MAIN-B5 C5-1.4: an edit sent with an Idempotency-Key is a receipted
  // operation. Its receipt is read FIRST: a retry of an edit that already
  // committed answers with the committed comment and changes nothing, even if
  // the comment was edited again since. Without a key, nothing here changes.
  let receipt = null;
  let replayed = null;
  try {
    if (operation === "edit") {
      receipt = await requestOperation(req, userId, "main_comment_edit");
      replayed = receipt ? await readOperationResult(receipt) : null;
    }
  } catch (err) {
    const known = operationError(err);
    if (known) return res.status(known.status).json(known.body);
    logger.warn({ code: err?.code, context: "mainContent.editInteraction.receipt" }, "Edit receipt unavailable");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "operation_status_unavailable" });
  }

  try {
    const post = await accessiblePostReference(postId, userId);
    if (!post) {
      return replayed ? res.status(410).json({ code: "operation_committed_unavailable", committed: true })
        : res.status(404).json({ error: "Comment not found" });
    }
    if (replayed && (Number(replayed.id) !== commentId || Number(replayed.post_id) !== postId)) {
      return res.status(409).json({ code: "idempotency_conflict",
        message: "This retry differs from the original submission. Recover the original before sending again." });
    }

    if (post.verse_type != null) {
      // Reading a public work after leaving its Verse is not permission to
      // mutate its discussion. Match generic creation's current seat gate.
      const seat = await versePostParticipation(post, userId);
      if (!seat.participant) {
        return replayed ? res.status(410).json({ code: "operation_committed_unavailable", committed: true })
          : res.status(403).json(verseMembershipRequired(post));
      }
      let metadata = post.metadata;
      if (typeof metadata === "string") {
        try { metadata = JSON.parse(metadata); } catch { metadata = null; }
      }
      if (metadata?.reader?.kind === "work" || metadata?.showcase?.kind === "work") {
        // Native routes re-prove recipe activation, archive state and the
        // caller's exact native identity. Do not bypass them through aliases.
        return res.status(409).json({ error: "Use this work's native discussion endpoint.", code: "native_discussion_required" });
      }
      // VERSE-B6 owner Q5: a muted member can't edit here either (as in native
      // discussions); a delete stays allowed, and a committed edit replays.
      if (operation === "edit" && !replayed) {
        const mute = await verseCommentMute(post, userId);
        if (mute.muted) return res.status(403).json(verseCommentMutedBody(mute.until));
      }
    }

    let mutation = replayed ? { outcome: "replayed", result: replayed } : await mutateOwnedComment({
      commentId,
      postId,
      userId,
      operation,
      text: operation === "edit" ? req.body.text : null,
      receipt,
    });
    if (mutation.outcome === "receipt_exists") {
      // Another submission of this operation committed first. Answer from its
      // receipt, which also verifies this request's fingerprint.
      const committed = await readOperationResult(receipt);
      if (!committed) throw Object.assign(new Error("operation_status_unavailable"), { code: "operation_status_unavailable" });
      mutation = { outcome: "replayed", result: committed };
    }
    if (mutation.outcome === "not_found") {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (mutation.outcome === "invalid_text") {
      return res.status(400).json({ error: "Comment text required" });
    }

    if (operation === "delete") {
      return res.json(await withPostMutationCounts({ deleted: true, commentId }, postId, userId, req.viewerEligibility));
    }

    const replay = mutation.outcome === "replayed";
    const receiptFields = receipt ? { committed: true, operationId: receipt.id, ...(replay ? { replayed: true } : {}) } : {};
    if (!replay) {
      moderateComment(mutation.result, post.verse_type ? "verse" : "main").catch((error) => logger.error(
        { err: error, context: "mainContent.editInteraction.moderation", commentId },
        "Moderation hook failed after comment edit"
      ));
    }
    if (post.verse_type != null) {
      const [projected] = await projectVerseComments({ post, rows: [mutation.result], viewerId: userId });
      return res.json(await withPostMutationCounts({ interaction: { ...toInteractionRow(mutation.result, {
        userId, username: projected.username, displayName: projected.author?.displayName || projected.username,
        pfp: projected.pfp, profileVisibility: 'verse',
      }), ...projected }, ...receiptFields }, postId, userId, req.viewerEligibility));
    }
    const user = req.session.user;
    return res.json(await withPostMutationCounts({
      interaction: toInteractionRow(mutation.result, {
        userId,
        username: user.username,
        displayName: user.name || user.username,
        pfp: user.pfp || "",
        profileVisibility: "public",
      }),
      ...receiptFields,
    }, postId, userId, req.viewerEligibility));
  } catch (err) {
    const known = operationError(err);
    if (known) return res.status(known.status).json(known.body);
    if (receipt && err?.code === "operation_status_unavailable") {
      res.set?.("Retry-After", "3");
      return res.status(503).json({ code: "operation_status_unavailable" });
    }
    logger.error(
      { err, context: `mainContent.${operation}Interaction`, postId, commentId },
      `Failed to ${operation} comment`
    );
    return res.status(500).json({ error: `Failed to ${operation} comment` });
  }
}

export function editInteraction(req, res) {
  return mutateInteraction(req, res, "edit");
}

export function deleteInteraction(req, res) {
  return mutateInteraction(req, res, "delete");
}

// ─── Get Like Actors ────────────────────────────────────────────

/**
 * GET /rora/main/content/:postId/likes
 * Returns { likes: LikeActorRow[] }
 */
export async function getLikeActors(req, res) {
  try {
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });
    const parent = await accessiblePostReference(postId, req.session.user.id);
    if (!parent) return res.status(404).json({ error: "Content not found" });

    const likeRows = await model.getLikeActors(postId);
    if (likeRows.length === 0) return res.json({ likes: [] });

    const userIds = [...new Set(likeRows.map((r) => Number(r.user_id)).filter((id) => Number.isFinite(id)))];
    const { userMap, profileMap } = await model.resolveAuthors(userIds);

    const likes = likeRows
      .map((row) => {
        const uid = Number(row.user_id);
        const u = userMap[uid];
        if (!u) return null;
        const p = profileMap[uid] || {};
        return {
          userId: uid,
          username: u.username || "user",
          displayName: u.name || u.username || "user",
          profilePicture: p.profile_picture || "",
          profileVisibility: "public",
          likedAt: row.created_at || null,
        };
      })
      .filter(Boolean);

    return res.json({ likes });
  } catch (err) {
    logger.error({ err, context: "mainContent.getLikeActors" }, "Failed to fetch likes");
    return res.status(500).json({ error: "Failed to fetch likes" });
  }
}

// ─── Internal ───────────────────────────────────────────────────

function parseBool(value, defaultValue) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return defaultValue;
}
