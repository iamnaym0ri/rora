import * as feedModel from "../models/feedModel.js";
import * as socialModel from "../models/socialModel.js";
import * as settingsModel from "../models/settingsModel.js";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { emitPostLiked, emitPostUnliked, emitCommentCreated } from "./inboxService.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { filterPosts, moderateMainPost } from "../../moderationArch/moderationHooks.js";
import { visiblePostReferences } from "./mainPostAccess.js";
import { GATE_OUTCOMES, gateBlockFor, screenForPublication } from "../../moderationArch/moderation/publicationGate.js";

function resolveAuthorId(post) {
  const candidates = [
    post?.user_id,
    post?.user?.id,
    post?.user?.user_id,
    post?.author_id,
  ];

  for (const value of candidates) {
    const id = Number(value);
    if (Number.isFinite(id)) return id;
  }
  return null;
}

function sortByRecencyDesc(items = []) {
  return [...items].sort((a, b) => {
    const at = String(a?.created_at || a?.createdAt || "");
    const bt = String(b?.created_at || b?.createdAt || "");
    if (at < bt) return 1;
    if (at > bt) return -1;
    return String(b?.id || "").localeCompare(String(a?.id || ""));
  });
}

function prioritizeFriendsFirst(posts = [], friendIds = new Set()) {
  const friendPosts = [];
  const otherPosts = [];

  for (const post of posts || []) {
    const authorId = resolveAuthorId(post);
    if (authorId != null && friendIds.has(authorId)) {
      friendPosts.push(post);
    } else {
      otherPosts.push(post);
    }
  }

  return [...sortByRecencyDesc(friendPosts), ...sortByRecencyDesc(otherPosts)];
}

function countFriendPosts(posts = [], friendIds = new Set()) {
  return (posts || []).reduce((acc, post) => {
    const authorId = resolveAuthorId(post);
    if (authorId != null && friendIds.has(authorId)) return acc + 1;
    return acc;
  }, 0);
}

export async function post(req, res) {
  try {
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const urls = [];

    const { caption, hashtags, tweet, type } = req.body;
    const parsedUser = req.user;

    const hashtagArray =
      typeof hashtags === "string" && hashtags.trim().length > 0
        ? hashtags
            .split(/\s+/)
            .filter((tag) => tag.startsWith("#"))
            .map((tag) => tag.toLowerCase())
        : [];

    for (const file of uploadedFiles) {
      try {
        const up = await uploadToBucket({ file, folder: `shell/posts/${parsedUser.id}` });
        urls.push(up.publicUrl);
      } catch (e) {
        logger.error({ err: e, fileName: file.originalname, mime: file.mimetype, size: file.size, context: 'post' }, 'uploadToBucket failed');
        throw e;
      }
    }

    const mediaPayload = { visualMedia: urls, caption };

    // ── The publication gate ──
    // This deprecated route writes a Main post as surely as /content/create
    // does, so it is screened the same way before the insert: refused content
    // is never written, held content carries the block the insert trigger
    // turns into soft_hidden + pending_review. Only what the row stores is
    // screened — a "post" keeps the caption and pictures, anything else is
    // stored as a text-only tweet.
    const storesMedia = type === "post";
    const gate = await screenForPublication({
      text: storesMedia ? caption || "" : tweet || "",
      mediaUrls: storesMedia ? urls : [],
      surface: "main_post_legacy",
    });
    if (gate.outcome === GATE_OUTCOMES.REJECTED) {
      logger.warn({ context: "feedService.post", userId: parsedUser.id, reasonCodes: gate.reasonCodes },
        "Publication refused by the gate");
      return res.status(422).json({ error: gate.safeReason, code: "content_refused" });
    }
    const gateBlock = gateBlockFor(gate);

    const result = await feedModel.upload(
      mediaPayload,
      hashtagArray,
      tweet,
      type,
      parsedUser.id,
      gateBlock ? { moderationGate: gateBlock } : {}
    );

    if (result) {
      const modResult = await moderateMainPost(result);
      if (modResult.blocked) {
        logger.warn(
          { context: "feedService.post", postId: result.id, visibility: modResult.decision?.visibility || null },
          "Legacy feed upload was blocked by moderation"
        );
      }
      return res
        .status(200)
        .json({ message: "Post has been saved to the database", post: result });
    }

    return res.status(500).json({ message: "feedModel did not save post to database" });
  } catch (err) {
    logger.error({ err, context: 'post' }, 'Upload failed');
    return res.status(500).json({
      message: "Something went wrong while Uploading posts",
      error: "Something went wrong. Please try again.",
    });
  }
}

// Paginated feed — replaced the old unbounded allPostsWithUsersAndLikes call.
// Accepts optional query params: cursor (format "created_at|id") and limit (1-50, default 20).
export async function fetchPosts(req, res) {
  try {
    const userId = req.user.id;
    const cursor = req.query.cursor || null;
    const limit = req.query.limit ? Number(req.query.limit) : 20;

    const [{ posts, nextCursor }, friendRows, settingsRow] = await Promise.all([
      feedModel.allPostsWithUsersAndLikesPaginated(userId, { cursor, limit }),
      socialModel.myFriends(userId).catch(() => []),
      settingsModel.getSettingsRow(userId).catch(() => null),
    ]);

    const friendIds = new Set(
      (friendRows || [])
        .map((row) => Number(row.friend_id))
        .filter((id) => Number.isFinite(id))
    );

    // PS-SEC-API-737 audit (071 class): this legacy feed's query includes EVERY Verse post (restrictMainPostQuery
    // includeVerse: only Main posts get the audience predicate), and the moderation filter alone let any signed-in
    // account read Verse posts of Verses it doesn't belong to, including Only-me ones. Verse rows now pass the
    // central Main-side Verse authority (visiblePostReferences: Verse seat and visibility, lifecycle, blocks,
    // moderation, age) first; Main rows keep their audience predicate. Fails closed (an error answers 500).
    const versePostIds = (posts || []).filter((post) => post?.verse_type != null).map((post) => post.id);
    const readableVerse = versePostIds.length ? await visiblePostReferences(versePostIds, userId) : new Map();
    const permittedPosts = (posts || []).filter((post) => post?.verse_type == null || readableVerse.has(String(post.id)));

    const prioritizeFriends =
      settingsRow?.settings?.social?.prioritizeFriendsInFeed !== false;
    const rankedPayload = prioritizeFriends
      ? prioritizeFriendsFirst(permittedPosts, friendIds)
      : sortByRecencyDesc(permittedPosts);
    const visiblePayload = await filterPosts(rankedPayload, userId);
    const friendPostCount = countFriendPosts(visiblePayload, friendIds);

    return res.status(200).json({
      message: "Post has been fetched",
      payload: visiblePayload,
      nextCursor,
      meta: {
        rankingMode: prioritizeFriends ? "friends_first" : "recent",
        friendPostCount,
        totalPosts: visiblePayload.length,
      },
    });
  } catch (err) {
    logger.error({ err, context: 'fetchPosts' }, 'Failed to fetch posts');
    return res.status(500).json({
      message: "Something went wrong while fetching posts",
      error: "Something went wrong. Please try again.",
    });
  }
}

export async function getPostInteractions(req, res) {
  try {
    const { postId } = req.params;
    if (!postId) return res.status(400).json({ message: "Missing postId" });

    const comments = await feedModel.getInteractionsForPost(postId);

    if (comments) {
      return res.status(200).json({ message: "Comments fetched", payload: comments });
    } else {
      return res.status(500).json({ message: "feedModel did not fetch posts" });
    }
  } catch (err) {
    logger.error({ err, context: 'getPostInteractions' }, 'Failed to fetch comments');
    res.status(500).json({ message: "Failed to fetch comments" });
  }
}

export async function createPostInteraction(req, res) {
  try {
    const { postId } = req.params;
    const { text, parent_comment_id = null } = req.body;
    const userId = req.user.id;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ message: "Comment text required" });
    }

    const comment = await feedModel.createInteraction({
      postId,
      userId,
      text,
      parent_comment_id,
    });

    if (comment) {
      // Emit inbox event (fire-and-forget)
      try {
        const { data: post } = await supabase
          .from("rora_posts")
          .select("user_id, post_type")
          .eq("id", postId)
          .maybeSingle();

        if (post && post.user_id !== userId) {
          emitCommentCreated({
            commenterId: userId,
            commenterUsername: req.user.username,
            commenterPfp: req.user.pfp,
            postId,
            postType: post.post_type,
            postAuthorId: post.user_id,
            commentId: comment.id,
            commentPreview: text,
            parentCommentId: parent_comment_id,
          }).catch((e) => logger.error({ err: e, context: 'createPostInteraction.inbox' }, 'emitCommentCreated failed'));
        }
      } catch (inboxErr) {
        logger.error({ err: inboxErr, context: 'createPostInteraction.inbox' }, 'Comment event emission failed');
      }

      return res.status(201).json({ message: "Comment created", payload: comment });
    } else {
      return res.status(500).json({ message: "feedModel did not create comment" });
    }
  } catch (err) {
    logger.error({ err, context: 'createPostInteraction' }, 'Failed to create comment');
    res.status(500).json({ message: "Failed to create comment" });
  }
}

export async function togglePostLike(req, res) {
  try {
    const { postId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const result = await feedModel.toggleLike({
      postId,
      userId,
    });

    // Emit inbox event (fire-and-forget, don't block the response)
    try {
      const { data: post } = await supabase
        .from("rora_posts")
        .select("user_id, post_type")
        .eq("id", postId)
        .maybeSingle();

      if (post && post.user_id !== userId) {
        if (result.liked) {
          emitPostLiked({
            likerId: userId,
            likerUsername: req.user.username,
            likerPfp: req.user.pfp,
            postId,
            postType: post.post_type,
            postAuthorId: post.user_id,
          }).catch((e) => logger.error({ err: e, context: 'togglePostLike.inbox' }, 'emitPostLiked failed'));
        } else {
          emitPostUnliked({ likerId: userId, postId }).catch((e) =>
            logger.error({ err: e, context: 'togglePostLike.inbox' }, 'emitPostUnliked failed')
          );
        }
      }
    } catch (inboxErr) {
      logger.error({ err: inboxErr, context: 'togglePostLike.inbox' }, 'Like event emission failed');
    }

    return res.status(200).json({
      message: result.liked ? "Post liked" : "Post unliked",
      payload: result,
    });
  } catch (err) {
    logger.error({ err, context: 'togglePostLike' }, 'Failed to toggle like');
    res.status(500).json({ message: "Failed to toggle like" });
  }
}

export async function getPostLikeActors(req, res) {
  try {
    const { postId } = req.params;
    if (!postId) return res.status(400).json({ message: "Missing postId" });

    const actors = await feedModel.getLikeActorsForPost(postId);
    return res.status(200).json({ message: "Likes fetched", payload: actors || [] });
  } catch (err) {
    logger.error({ err, context: 'getPostLikeActors' }, 'Failed to fetch like actors');
    return res.status(500).json({ message: "Failed to fetch likes" });
  }
}
