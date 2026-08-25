/**
 * Feed Interaction Service (V2)
 *
 * Subaccount-aware like, comment, and share endpoints for the
 * joined-verse feed. When a user interacts with verse content from Main,
 * the interaction is recorded under their verse subaccount identity.
 *
 * These endpoints live under /rora/main/feed/ and do NOT replace the
 * legacy /rora/main/posts/ endpoints which remain for Main-native content.
 */

import { supabase } from "../../shared/db.js";
import {
  emitPostLiked,
  emitPostUnliked,
  emitCommentCreated,
  emitContentShared,
  emitVersePostShared,
} from "./inboxService.js";
import { findOrCreateDirectThread, addMessage } from "../models/messagingModel.js";
import { moderateComment, filterComments } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import {
  getAccessibleVerseForShare,
  recordShare as recordProfileVerseShare,
} from "./profileVerseLibraryService.js";

// ─── Helpers ─────────────────────────────────────────────────

/**
 * Resolve the user's active subaccount for a given verse type.
 * Returns null for Main-native posts (no verse_type).
 */
async function resolveSubaccount(userId, verseType) {
  if (!verseType) return null;

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .is("deactivated_at", null)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

/**
 * Load lightweight post metadata for subaccount resolution and inbox events.
 */
async function loadPostMeta(postId) {
  const { data, error } = await supabase
    .from("rora_posts")
    .select("user_id, post_type, verse_type, verse_id")
    .eq("id", postId)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

function parseMaybeJson(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

function firstNonEmptyString(...values) {
  for (const value of values) {
    const text = String(value || "").trim();
    if (text) return text;
  }
  return "";
}

function isVideoShareUrl(url = "") {
  return /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(String(url || "").trim());
}

function collectSharedPostMedia(value, assumedType = "") {
  const parsed = parseMaybeJson(value);
  if (!parsed) return [];
  if (typeof parsed === "string") {
    const url = parsed.trim();
    if (!url) return [];
    return [{ url, type: assumedType || (isVideoShareUrl(url) ? "video" : "image") }];
  }
  if (Array.isArray(parsed)) {
    return parsed.flatMap((item) => collectSharedPostMedia(item, assumedType));
  }
  if (typeof parsed !== "object") return [];

  const directUrl = firstNonEmptyString(
    parsed.url,
    parsed.src,
    parsed.publicUrl,
    parsed.public_url,
    parsed.mediaUrl,
    parsed.media_url,
    parsed.image,
    parsed.image_url,
    parsed.href,
    parsed.fileUrl,
    parsed.file_url,
    parsed.path
  );
  const nested = [
    ...collectSharedPostMedia(parsed.visualMedia, "image"),
    ...collectSharedPostMedia(parsed.mediaUrls, assumedType),
    ...collectSharedPostMedia(parsed.media_urls, assumedType),
    ...collectSharedPostMedia(parsed.previewImages, "image"),
    ...collectSharedPostMedia(parsed.images, "image"),
    ...(parsed.media === parsed ? [] : collectSharedPostMedia(parsed.media, assumedType)),
    ...collectSharedPostMedia(parsed.items, assumedType),
  ];

  const own = directUrl
    ? [{
        ...parsed,
        url: directUrl,
        type: parsed.type || parsed.kind || parsed.mediaType || parsed.media_type || assumedType || (isVideoShareUrl(directUrl) ? "video" : "image"),
      }]
    : [];

  const seen = new Set();
  return [...own, ...nested].filter((item) => {
    const url = String(item?.url || "").trim();
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

function pickSharedPostText(postData, contentPreview) {
  const media = parseMaybeJson(postData?.media);
  const metadata = postData?.metadata && typeof postData.metadata === "object" ? postData.metadata : {};
  return firstNonEmptyString(
    postData?.text_content,
    postData?.caption,
    media?.caption,
    media?.text,
    metadata?.caption,
    metadata?.blocks?.caption,
    contentPreview
  );
}

function inferSharedPostVerseType({ postData, contentType, navTarget }) {
  const explicit = firstNonEmptyString(postData?.verse_type, navTarget?.verseType, navTarget?.verseKey);
  if (explicit) return explicit;
  const type = String(contentType || "").trim().toLowerCase();
  if (type.endsWith("_post")) return type.slice(0, -"_post".length);
  return null;
}

// ─── Like Toggle (V2) ────────────────────────────────────────

/**
 * POST /rora/main/feed/posts/:postId/like
 *
 * Toggles like for the acting user. For verse posts, records the
 * user's verse subaccount ID alongside user_id.
 *
 * Response: { liked: boolean, likeCount: number, subaccountId: number|null }
 */
export async function toggleLikeV2(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const postMeta = await loadPostMeta(postId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });

    const subaccountId = await resolveSubaccount(userId, postMeta.verse_type);

    // Verse membership gate: must have a subaccount to interact with verse posts
    if (postMeta.verse_type && !subaccountId) {
      return res.status(403).json({
        error: "You must join this verse to interact with its content.",
        code: "VERSE_MEMBERSHIP_REQUIRED",
        verseType: postMeta.verse_type,
      });
    }

    // Check if like already exists (PK is post_id + user_id)
    const { data: existing } = await supabase
      .from("rora_post_likes")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();

    let liked;

    if (existing) {
      // Unlike
      const { error: delErr } = await supabase
        .from("rora_post_likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (delErr) throw delErr;

      await supabase.rpc("adjust_post_counter", {
        p_post_id: postId,
        p_column: "like_count",
        p_delta: -1,
      });
      liked = false;
    } else {
      // Like
      const { error: insErr } = await supabase
        .from("rora_post_likes")
        .insert({
          post_id: postId,
          user_id: userId,
          verse_subaccount_id: subaccountId,
        });
      if (insErr) throw insErr;

      await supabase.rpc("adjust_post_counter", {
        p_post_id: postId,
        p_column: "like_count",
        p_delta: 1,
      });
      liked = true;
    }

    // Get updated count
    const { data: updated } = await supabase
      .from("rora_posts")
      .select("like_count")
      .eq("id", postId)
      .maybeSingle();

    const likeCount = updated?.like_count || 0;

    // Inbox event (fire-and-forget)
    if (postMeta.user_id !== userId) {
      const user = req.session.user;
      if (liked) {
        emitPostLiked({
          likerId: userId,
          likerUsername: user.username,
          likerPfp: user.pfp,
          postId,
          postType: postMeta.post_type,
          postAuthorId: postMeta.user_id,
        }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
      } else {
        emitPostUnliked({ likerId: userId, postId }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
      }
    }

    return res.json({ liked, likeCount, subaccountId });
  } catch (err) {
    logger.error({ err, context: 'toggleLikeV2' }, 'Failed to toggle like');
    return res.status(500).json({ error: "Failed to toggle like" });
  }
}

// ─── Comment Creation (V2) ───────────────────────────────────

/**
 * POST /rora/main/feed/posts/:postId/interaction
 *
 * Creates a comment (or reply) as the acting user's subaccount.
 * Body: { text: string, parentCommentId?: number }
 *
 * Response: { comment: { id, postId, text, createdAt, parentCommentId, username, pfp, subaccountId } }
 */
export async function createInteractionV2(req, res) {
  try {
    const userId = req.session.user.id;
    const postId = parseInt(req.params.postId);
    const { text, parentCommentId = null } = req.body;

    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Comment text required" });
    }

    const postMeta = await loadPostMeta(postId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });

    const subaccountId = await resolveSubaccount(userId, postMeta.verse_type);

    // Verse membership gate
    if (postMeta.verse_type && !subaccountId) {
      return res.status(403).json({
        error: "You must join this verse to interact with its content.",
        code: "VERSE_MEMBERSHIP_REQUIRED",
        verseType: postMeta.verse_type,
      });
    }

    // Insert comment
    const { data: comment, error: insErr } = await supabase
      .from("rora_comments")
      .insert({
        post_id: postId,
        user_id: userId,
        verse_subaccount_id: subaccountId,
        text: String(text).trim(),
        parent_comment_id: parentCommentId || null,
      })
      .select()
      .single();

    if (insErr) throw insErr;

    // Increment comment_count for top-level comments
    if (!parentCommentId) {
      await supabase.rpc("adjust_post_counter", {
        p_post_id: postId,
        p_column: "comment_count",
        p_delta: 1,
      });
    }

    // Resolve display identity
    const user = req.session.user;
    let displayUsername = user.username;
    let displayPfp = user.pfp || "";

    if (subaccountId) {
      const { data: sa } = await supabase
        .from("verse_sub_accounts")
        .select("profiledata")
        .eq("id", subaccountId)
        .maybeSingle();
      if (sa?.profiledata) {
        displayUsername = sa.profiledata.username || displayUsername;
        displayPfp = sa.profiledata.pfp || sa.profiledata.profile_picture || displayPfp;
      }
    }

    // ── Write-time moderation for verse comment via Main feed ──
    moderateComment({
      ...comment,
      user_id: userId,
      post_id: postId,
      verse_subaccount_id: subaccountId,
    }, postMeta.verse_type ? "verse" : "main").catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Inbox event (fire-and-forget)
    if (postMeta.user_id !== userId) {
      emitCommentCreated({
        commenterId: userId,
        commenterUsername: user.username,
        commenterPfp: user.pfp,
        postId,
        postType: postMeta.post_type,
        postAuthorId: postMeta.user_id,
        commentId: comment.id,
        commentPreview: String(text).trim(),
        parentCommentId: parentCommentId || null,
      }).catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));
    }

    return res.status(201).json({
      comment: {
        id: comment.id,
        postId: comment.post_id,
        text: comment.text,
        createdAt: comment.created_at,
        parentCommentId: comment.parent_comment_id,
        userId,
        subaccountId,
        username: displayUsername,
        pfp: displayPfp,
      },
    });
  } catch (err) {
    logger.error({ err, context: 'createInteractionV2' }, 'Failed to create comment');
    return res.status(500).json({ error: "Failed to create comment" });
  }
}

// ─── Interactions Fetch (V2) ─────────────────────────────────

/**
 * GET /rora/main/feed/posts/:postId/interactions
 *
 * Returns comments with subaccount display identity resolved.
 * Response: { interactions: [{ id, postId, text, createdAt, parentCommentId, userId, subaccountId, username, pfp }] }
 */
export async function getInteractionsV2(req, res) {
  try {
    const postId = parseInt(req.params.postId);
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const { data: comments, error } = await supabase
      .from("rora_comments")
      .select("id, post_id, user_id, verse_subaccount_id, text, parent_comment_id, created_at")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const rows = comments || [];
    if (rows.length === 0) return res.json({ interactions: [] });

    // Batch resolve identities
    const userIds = [...new Set(rows.map((c) => c.user_id))];
    const subaccountIds = [...new Set(rows.map((c) => c.verse_subaccount_id).filter(Boolean))];

    const [{ data: users }, { data: profiles }] = await Promise.all([
      supabase.from("rora").select("id, username").in("id", userIds),
      supabase.from("user_profiles").select("user_id, profile_picture").in("user_id", userIds),
    ]);

    const userMap = {};
    for (const u of users || []) userMap[u.id] = u;
    const pfpMap = {};
    for (const p of profiles || []) pfpMap[p.user_id] = p.profile_picture;

    let saMap = {};
    if (subaccountIds.length > 0) {
      const { data: sas } = await supabase
        .from("verse_sub_accounts")
        .select("id, profiledata")
        .in("id", subaccountIds);
      for (const sa of sas || []) saMap[sa.id] = sa.profiledata;
    }

    const interactions = rows.map((c) => {
      let displayUsername, displayPfp;

      if (c.verse_subaccount_id && saMap[c.verse_subaccount_id]) {
        const pd = saMap[c.verse_subaccount_id];
        displayUsername = pd.username || userMap[c.user_id]?.username || "Unknown";
        displayPfp = pd.pfp || pd.profile_picture || pfpMap[c.user_id] || null;
      } else {
        displayUsername = userMap[c.user_id]?.username || "Unknown";
        displayPfp = pfpMap[c.user_id] || null;
      }

      return {
        id: c.id,
        postId: c.post_id,
        text: c.text,
        createdAt: c.created_at,
        parentCommentId: c.parent_comment_id,
        userId: c.user_id,
        subaccountId: c.verse_subaccount_id || null,
        username: displayUsername,
        pfp: displayPfp,
      };
    });

    const filtered = await filterComments(interactions, req.session.user.id);
    return res.json({ interactions: filtered });
  } catch (err) {
    logger.error({ err, context: 'getInteractionsV2' }, 'Failed to fetch interactions');
    return res.status(500).json({ error: "Failed to fetch interactions" });
  }
}

// ─── Internal Share ──────────────────────────────────────────

/**
 * POST /rora/main/feed/share
 *
 * Share content with a friend inside Rora Main.
 * Delivers via inbox event — no cross-verse profile contamination.
 *
 * Body: { friendId, contentId, contentType, contentPreview?, navTarget? }
 * Response: { shared: true }
 */
export async function shareContent(req, res) {
  try {
    const userId = req.session.user.id;
    const user = req.session.user;
    const { friendId, contentId, contentType, contentPreview, navTarget } = req.body;

    if (!friendId || !contentId || !contentType) {
      return res.status(400).json({ error: "friendId, contentId, and contentType required" });
    }

    // Coerce IDs to numbers for DB queries (schema accepts strings but columns are bigint)
    const numericFriendId = Number(friendId);
    const numericContentId = Number(contentId);

    if (!Number.isFinite(numericFriendId) || numericFriendId <= 0) {
      return res.status(400).json({ error: "Invalid friendId" });
    }

    // Verify friendship
    const { data: friendship, error: friendErr } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .eq("friend_id", numericFriendId)
      .maybeSingle();

    if (friendErr) {
      logger.error({ err: friendErr, context: 'shareContent.friendship' }, 'Friendship check failed');
      return res.status(500).json({ error: "Failed to verify friendship" });
    }

    if (!friendship) {
      return res.status(403).json({ error: "Not friends with recipient" });
    }

    // Load content data for DM embed
    let postData = null;
    let boardData = null;
    let trackerData = null;
    let profileVerseData = null;
    const normalizedContentType = String(contentType || "").trim().toLowerCase();

    if (normalizedContentType === "verse") {
      profileVerseData = await getAccessibleVerseForShare(numericContentId, userId);
      if (!profileVerseData) {
        return res.status(404).json({ error: "Verse not found" });
      }
    } else if (normalizedContentType === "tracker") {
      // Tracker share — the contentId is the verse seat (subaccount) id. Pull
      // the cached snapshot headline so the DM embed can render a real
      // tracker card instead of a bare "shared something" line.
      if (Number.isFinite(numericContentId) && numericContentId > 0) {
        const { data, error: trackerErr } = await supabase
          .from("verse_sub_accounts")
          .select("id, versetype, profiledata, acc_settings")
          .eq("id", numericContentId)
          .maybeSingle();

        if (trackerErr) {
          logger.warn({ err: trackerErr, context: 'shareContent.trackerLookup' }, 'Tracker lookup failed, continuing without embed');
        } else {
          trackerData = data;
        }
      }
    } else if (normalizedContentType === "board") {
      // Board share — load board details from verse_boards
      if (Number.isFinite(numericContentId) && numericContentId > 0) {
        const { data, error: boardErr } = await supabase
          .from("verse_boards")
          .select("id, name, description, display_image_url, cover_image_url, verse_type, is_private, item_count")
          .eq("id", numericContentId)
          .maybeSingle();

        if (boardErr) {
          logger.warn({ err: boardErr, context: 'shareContent.boardLookup' }, 'Board lookup failed, continuing without embed');
        } else {
          boardData = data;
        }
      }
    } else if (Number.isFinite(numericContentId) && numericContentId > 0) {
      // Post share — load post data from rora_posts
      const { data, error: postErr } = await supabase
        .from("rora_posts")
        .select("id, user_id, text_content, media, metadata, post_type, verse_type, verse_id, verse_subaccount_id, like_count, comment_count")
        .eq("id", numericContentId)
        .maybeSingle();

      if (postErr) {
        logger.warn({ err: postErr, context: 'shareContent.postLookup' }, 'Post lookup failed, continuing without embed');
      } else {
        postData = data;
      }
    }

    // Deliver via DM (find or create thread, then send message with shared content meta)
    const thread = await findOrCreateDirectThread(userId, numericFriendId);

    const trackerSnapshot = trackerData
      ? (trackerData.acc_settings?.aesthetic_tracker || trackerData.acc_settings?.aestheticTracker || null)
      : null;
    const trackerCoreIdentity = trackerSnapshot?.layers?.core?.identity || trackerSnapshot?.identity || null;
    const trackerLabel = trackerCoreIdentity?.label
      || trackerCoreIdentity?.primaryAestheticLabel
      || trackerCoreIdentity?.primaryAestheticId
      || null;
    const sharedPostText = pickSharedPostText(postData, contentPreview);
    const sharedPostMedia = collectSharedPostMedia(postData?.media);

    const sharedContentMeta = normalizedContentType === "verse"
      ? {
          contentId: String(contentId),
          contentType: "verse",
          source: "profile_verse_library",
          verseId: Number(profileVerseData?.verse_id),
          verseSlug: profileVerseData?.slug || navTarget?.slug || navTarget?.params?.slug || null,
          verseName: profileVerseData?.compiledName || profileVerseData?.builder_config?.name || profileVerseData?.slug || "Verse",
          heroImageUrl: profileVerseData?.builder_config?.showcase?.heroImageUrl || null,
          text: profileVerseData?.compiledName || profileVerseData?.builder_config?.name || profileVerseData?.slug || "Shared Verse",
          media: profileVerseData?.builder_config?.showcase?.heroImageUrl
            ? [{ url: profileVerseData.builder_config.showcase.heroImageUrl, type: "image" }]
            : null,
          navTarget: navTarget || null,
        }
      : normalizedContentType === "tracker"
      ? {
          contentId: String(contentId),
          contentType: "tracker",
          verseType: trackerData?.versetype || navTarget?.verseType || null,
          trackerLabel: trackerLabel,
          trackerStatus: trackerSnapshot?.layers?.core?.signals?.evolutionStatus
            || trackerSnapshot?.status
            || "forming",
          ownerName: trackerData?.profiledata?.name || trackerData?.profiledata?.displayName || null,
          ownerPfp: trackerData?.profiledata?.pfp || null,
          accent: trackerSnapshot?.theme?.accent || null,
          navTarget: navTarget || null,
        }
      : normalizedContentType === "board"
      ? {
          contentId: String(contentId),
          contentType: "board",
          verseType: boardData?.verse_type || navTarget?.verseType || null,
          boardName: boardData?.name || contentPreview || "Board",
          boardDescription: boardData?.description || null,
          displayImageUrl: boardData?.display_image_url || boardData?.cover_image_url || null,
          isPrivate: boardData?.is_private === true,
          itemCount: boardData?.item_count || 0,
          navTarget: navTarget || null,
        }
      : {
          contentId: String(contentId),
          contentType,
          source: postData?.verse_type ? "verse" : "main",
          postType: postData?.post_type || null,
          verseType: inferSharedPostVerseType({ postData, contentType, navTarget }),
          verseId: postData?.verse_id || navTarget?.verseId || null,
          authorUserId: postData?.user_id || navTarget?.profileUserId || navTarget?.userId || null,
          authorSubaccountId: postData?.verse_subaccount_id || navTarget?.subaccountId || null,
          text: sharedPostText || null,
          media: sharedPostMedia.length > 0 ? sharedPostMedia : null,
          likeCount: postData?.like_count || 0,
          commentCount: postData?.comment_count || 0,
          navTarget: navTarget || null,
        };

    const messageBody = normalizedContentType === "verse"
      ? contentPreview || `Shared ${sharedContentMeta.verseName} with you.`
      : normalizedContentType === "tracker"
      ? contentPreview || (trackerLabel ? `Shared an aesthetic: ${trackerLabel}` : "Shared an aesthetic tracker with you.")
      : normalizedContentType === "board"
      ? contentPreview || boardData?.name || "Shared a board with you."
      : contentPreview || sharedPostText || "Shared a post with you.";

    await addMessage({
      threadId: thread.id,
      senderUserId: userId,
      body: messageBody,
      meta: {
        type: "shared_content",
        sharedContent: sharedContentMeta,
      },
    });

    // Persist share (fire-and-forget — don't block the response)
    if (postData) {
      Promise.all([
        supabase
          .from("rora_post_shares")
          .insert({ post_id: postData.id, user_id: userId }),
        supabase.rpc("increment_share_count", {
          p_post_id: postData.id,
        }),
      ]).catch((err) => logger.error({ err, context: 'shareContent.persist' }, 'Share tracking failed'));
    }
    if (profileVerseData) {
      recordProfileVerseShare({
        verseId: profileVerseData.verse_id,
        userId,
        channel: "internal",
        recipientUserId: numericFriendId,
      }).catch((err) => logger.error({ err, context: "shareContent.profileVersePersist" }, "Profile Verse share tracking failed"));
    }

    // Also deliver via inbox notification (fire-and-forget).
    //
    // Until 2026-08-25 every one of these raised a 23514 — `content_shared`
    // was listed in one of two overlapping event_type CHECKs, and both had to
    // pass — so no share has ever reached an inbox.
    //
    // A shared Verse post carries the Verse deep link so the recipient lands
    // on the owner's profile card, not on a /post/ route that has no post.
    const sharerIdentity = {
      sharerId: userId,
      sharerUsername: user.username,
      sharerPfp: user.pfp,
      sharerDisplayName: user.name || user.username,
      recipientId: numericFriendId,
    };
    const shareEvent = profileVerseData
      ? emitVersePostShared({
          ...sharerIdentity,
          verseId: profileVerseData.verse_id,
          verseSlug: profileVerseData.slug,
          verseName: profileVerseData.compiledName
            || profileVerseData.builder_config?.name
            || profileVerseData.slug,
          ownerUserId: profileVerseData.owner_user_id,
        })
      : emitContentShared({
          ...sharerIdentity,
          contentId: String(contentId),
          contentType,
          contentPreview: contentPreview || null,
          navTarget: navTarget || null,
        });
    shareEvent.catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));

    return res.json({
      shared: true,
      threadId: thread.id,
      deliveredToUserId: numericFriendId,
    });
  } catch (err) {
    logger.error({ err, context: 'shareContent' }, 'Failed to share content');
    if (!res.headersSent) {
      return res.status(500).json({ error: "Failed to share content" });
    }
  }
}

/**
 * POST /rora/main/feed/share/external
 *
 * Increment the persisted share counter when a user performs a real outbound
 * share action (copy link, X, Reddit, email, Discord copy) from the share
 * sheet. This does not run when the sheet merely opens.
 *
 * Body: { contentId, contentType, channel? }
 * Response: { tracked: true }
 */
export async function trackExternalShare(req, res) {
  try {
    const userId = Number(req.session?.user?.id || 0);
    const numericContentId = Number(req.body?.contentId);
    const contentType = String(req.body?.contentType || "").trim().toLowerCase();
    const channel = String(req.body?.channel || "").trim().toLowerCase() || null;

    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!Number.isFinite(numericContentId) || numericContentId <= 0) {
      return res.status(400).json({ error: "Invalid contentId" });
    }
    if (contentType === "verse") {
      const verse = await getAccessibleVerseForShare(numericContentId, userId);
      if (!verse) return res.status(404).json({ error: "Verse not found" });
      await recordProfileVerseShare({
        verseId: numericContentId,
        userId,
        channel: channel || "external",
      });
      return res.json({ tracked: true });
    }

    if (contentType !== "post" && contentType !== "verse-post") {
      return res.status(400).json({ error: "Unsupported contentType" });
    }

    let postQuery = supabase
      .from("rora_posts")
      .select("id")
      .eq("id", numericContentId)
      .limit(1)
      .maybeSingle();

    if (contentType === "post") {
      postQuery = postQuery.is("verse_type", null);
    } else {
      postQuery = postQuery.not("verse_type", "is", null);
    }

    const { data: postRow, error: postErr } = await postQuery;
    if (postErr) {
      logger.error({ err: postErr, context: "trackExternalShare.lookup", contentId: numericContentId, contentType, channel }, "External share lookup failed");
      return res.status(500).json({ error: "Failed to record external share" });
    }
    if (!postRow?.id) {
      return res.status(404).json({ error: "Content not found" });
    }

    await supabase.rpc("increment_share_count", {
      p_post_id: numericContentId,
    });

    return res.json({ tracked: true });
  } catch (err) {
    logger.error({ err, context: "trackExternalShare" }, "Failed to record external share");
    return res.status(500).json({ error: "Failed to record external share" });
  }
}
