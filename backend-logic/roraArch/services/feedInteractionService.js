import { reliableCommentAccess } from '../reliability/reliableCommentAccess.js';
import { sendRecipeCompatibilityFailure } from '../../verseArch/shared/recipeCompatibilityGate.js';
import { requestOperation, readOperationResult, insertOperationRow, operationError } from '../reliability/operationIdentity.js';
import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { accessiblePostReference, versePostParticipation, verseMembershipRequired } from "./mainPostAccess.js";
import * as mainContent from "./mainContentService.js";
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
import { findOrCreateDirectThread, addMessage, getThreadForUser } from "../models/messagingModel.js";
import * as messageSignalModel from "../models/messageSignalModel.js";
import { moderateComment, filterComments } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import {
  getAccessibleVerseForShare,
  recordShare as recordProfileVerseShare,
} from "./profileVerseLibraryService.js";
import {
  projectJoinedVerseRecipeContent,
  resolveJoinedVerseFeedProfile,
} from "../contracts/joinedVerseFeed.js";

// ─── Helpers ─────────────────────────────────────────────────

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

function safeInternalVersePath(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw, "https://rora.invalid");
    if (parsed.origin !== "https://rora.invalid" || !parsed.pathname.startsWith("/verse/")) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

function buildSharedPostRoute(postData, verseData) {
  const postId = Number(postData?.id);
  if (!Number.isInteger(postId) || postId <= 0) return null;
  const manifest = verseData?.compiled_payload?.manifest || {};
  const recipeKey = String(manifest?.recipe?.key || "").trim().toLowerCase() || null;
  const defaultSurface = String(manifest?.runtime?.defaultSurface || "").trim().toLowerCase();
  const slug = String(verseData?.slug || "").trim();
  if (slug) {
    const focusKey = recipeKey === "reader" || recipeKey === "showcase_wall" ? "work" : "focusPostId";
    const surface = /^[a-z0-9_-]+$/.test(defaultSurface) ? `/${encodeURIComponent(defaultSurface)}` : "";
    return `/verse/${encodeURIComponent(slug)}${surface}?${focusKey}=${encodeURIComponent(String(postId))}`;
  }
  const verseType = String(postData?.verse_type || "").trim().toLowerCase();
  if (!verseType) return null;
  return `/verse/${encodeURIComponent(verseType)}?focusPostId=${encodeURIComponent(String(postId))}`;
}

async function recipientsCanViewSharedVersePost(postData, recipientUserIds = []) {
  const authorSubaccountId = Number(postData?.verse_subaccount_id);
  if (!Number.isInteger(authorSubaccountId) || authorSubaccountId <= 0 || recipientUserIds.length === 0) return true;

  const { data: authorSubaccount, error: authorError } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, acc_settings")
    .eq("id", authorSubaccountId)
    .maybeSingle();
  if (authorError) throw authorError;
  if (!authorSubaccount) return false;

  const { data: privacyRow, error: privacyError } = await supabase
    .from("verse_user_settings")
    .select("settings")
    .eq("user_id", authorSubaccount.user_id)
    .eq("verse_type", authorSubaccount.versetype)
    .maybeSingle();
  if (privacyError) throw privacyError;
  const settings = parseMaybeJson(privacyRow?.settings) || {};
  if (settings?.privacy?.accountPrivate !== true) return true;

  let viewerQuery = supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, acc_settings")
    .in("user_id", recipientUserIds)
    .is("deactivated_at", null);
  const numericVerseId = Number(authorSubaccount.verse_id);
  viewerQuery = Number.isInteger(numericVerseId) && numericVerseId > 0
    ? viewerQuery.eq("verse_id", numericVerseId)
    : viewerQuery.eq("versetype", authorSubaccount.versetype);
  const { data: viewerSubaccounts, error: viewerError } = await viewerQuery;
  if (viewerError) throw viewerError;

  const viewerByUserId = new Map((viewerSubaccounts || []).map((row) => [Number(row.user_id), row]));
  const authorFollowing = new Set(
    (Array.isArray(parseMaybeJson(authorSubaccount.acc_settings)?.following)
      ? parseMaybeJson(authorSubaccount.acc_settings).following
      : []).map(String)
  );
  return recipientUserIds.every((recipientUserId) => {
    if (Number(recipientUserId) === Number(authorSubaccount.user_id)) return true;
    const viewer = viewerByUserId.get(Number(recipientUserId));
    if (!viewer) return false;
    const viewerSettings = parseMaybeJson(viewer.acc_settings) || {};
    const viewerFollowing = new Set(
      (Array.isArray(viewerSettings.following) ? viewerSettings.following : []).map(String)
    );
    return viewerFollowing.has(String(authorSubaccount.id)) && authorFollowing.has(String(viewer.id));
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

    const postMeta = await accessiblePostReference(postId, userId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });

    if (postMeta.verse_type == null) {
      const send = res.json.bind(res);
      res.json = value => send(typeof value?.liked === 'boolean' ? { ...value, subaccountId: null } : value);
      return mainContent.toggleLike(req, res);
    }

    // Verse membership gate: a seat in the Verse the post resolves to. It used
    // to look a persona up by the post's `verse_type`, which never matches a
    // self-Verse member (`self_verse` against `aesthetic_club`).
    const seat = await versePostParticipation(postMeta, userId);
    if (!seat.participant) return res.status(403).json(verseMembershipRequired(postMeta));
    const subaccountId = seat.subaccountId;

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

    const postMeta = await accessiblePostReference(postId, userId);
    if (!postMeta) return res.status(404).json({ error: "Post not found" });

    if (postMeta.verse_type == null) {
      req.body.parent_comment_id = parentCommentId;
      const send = res.json.bind(res);
      res.json = value => {
        if (!value?.interaction) return send(value);
        const item = value.interaction;
        return send({ comment: { id: item.id, postId, text: item.text, createdAt: item.createdAt,
          parentCommentId: item.parentCommentId, userId: item.user.userId, subaccountId: null,
          username: item.user.username, pfp: item.user.pfp } });
      };
      return mainContent.createInteraction(req, res);
    }

    const reliable = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
    const authority = reliable ? await reliableCommentAccess(req, postMeta, userId) : null;

    // Verse membership gate, through the post's own Verse (see toggleLikeV2).
    const seat = await versePostParticipation(postMeta, userId);
    if (!seat.participant) return res.status(403).json(verseMembershipRequired(postMeta));
    const subaccountId = authority?.subaccountId || seat.subaccountId;

    // A cached Main card is not comment authority. Match the persisted Verse
    // policy before creating a row or acknowledging a retry, including Reader's
    // opt-in discussion flag. Recipe clients still use their native adapters.
    const metadata = parseMaybeJson(postMeta.metadata) || {};
    const readerWork = metadata.reader?.kind === "work";
    const boundedDiscussion = readerWork || metadata.showcase?.kind === "work";
    if (metadata.allowComments === false || (readerWork && metadata.reader.discussionEnabled !== true)) {
      return res.status(403).json({ error: "Comments disabled", code: "comments_disabled" });
    }
    if (boundedDiscussion && String(text).trim().length > 2000) {
      return res.status(400).json({ error: "Write a shorter comment.", code: "comment_invalid" });
    }
    if (parentCommentId != null) {
      const { data: parent, error } = await supabase
        .from("rora_comments")
        .select("id, post_id, user_id, verse_subaccount_id, parent_comment_id, text, created_at")
        .eq("id", parentCommentId)
        .eq("post_id", postId)
        .maybeSingle();
      if (error) throw error;
      // Apply the same block/lifecycle/moderation filter as a discussion read.
      // A hidden or foreign parent must not be addressable by guessing its id.
      const visibleParent = parent && (await filterComments([parent], userId))[0];
      if (!visibleParent
        || (visibleParent._moderation?.moderationState && visibleParent._moderation.moderationState !== "visible")
        || (boundedDiscussion && parent.parent_comment_id != null)) {
        return res.status(404).json({ error: "Comment not found", code: "comment_not_found" });
      }
    }

    const operation = await requestOperation(req, userId, 'main_comment');
    const previous = await readOperationResult(operation);
    // Native work writes must reach the native authority/transaction. Main's
    // generic insertion cannot prove recipe activation or archive semantics.
    // Old receipts may still reconcile here; a new create must use the typed
    // Reader/Showcase route (the existing R7 clients already navigate there).
    if (boundedDiscussion && !previous) {
      return res.status(409).json({ error: "Use this work's native discussion endpoint.", code: "native_discussion_required" });
    }
    const comment = previous || await insertOperationRow('rora_comments', {
      post_id: postId, user_id: userId, verse_subaccount_id: subaccountId,
      text: String(text).trim(), parent_comment_id: parentCommentId || null,
    }, operation);
    if (!comment.operationReplayed && !parentCommentId) {
      await supabase.rpc("adjust_post_counter", { p_post_id: postId, p_column: "comment_count", p_delta: 1 });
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

    if (!comment.operationReplayed) {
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
    if (sendRecipeCompatibilityFailure(res, err)) return;
    const known = operationError(err);
    if (known) return res.status(known.status).json(known.body);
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

    const parent = await accessiblePostReference(postId, req.session.user.id);
    if (!parent) return res.status(404).json({ error: 'Post not found' });

    const { data: comments, error } = await supabase
      .from("rora_comments")
      .select("id, post_id, user_id, verse_subaccount_id, text, parent_comment_id, created_at, edited_at")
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
        editedAt: c.edited_at || null,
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
    const { friendId, threadId, contentId, contentType, contentPreview, navTarget, enterVerseUrl } = req.body;

    if ((!friendId && !threadId) || !contentId || !contentType) {
      return res.status(400).json({ error: "A destination, contentId, and contentType are required" });
    }

    // Coerce IDs to numbers for DB queries (schema accepts strings but columns are bigint)
    const numericFriendId = friendId == null ? null : Number(friendId);
    const numericThreadId = threadId == null ? null : Number(threadId);
    const numericContentId = Number(contentId);

    if (friendId != null && (!Number.isFinite(numericFriendId) || numericFriendId <= 0)) {
      return res.status(400).json({ error: "Invalid friendId" });
    }
    if (threadId != null && (!Number.isFinite(numericThreadId) || numericThreadId <= 0)) {
      return res.status(400).json({ error: "Invalid threadId" });
    }

    let thread = null;
    if (numericThreadId) {
      const membership = await getThreadForUser(userId, numericThreadId, { limit: 1 });
      if (!membership) return res.status(404).json({ error: "Conversation not found" });
      if (membership.thread?.kind !== "group") {
        return res.status(400).json({ error: "Use a friend destination for direct messages" });
      }
      thread = membership.thread;
    } else {
      // A direct content send remains friend-only. Group destinations prove
      // authority through active thread membership above.
      const { data: friendship, error: friendErr } = await supabase
        .from("friends")
        .select("friend_id")
        .eq("user_id", userId)
        .eq("friend_id", numericFriendId)
        .maybeSingle();
      if (friendErr) {
        logger.error({ err: friendErr, context: "shareContent.friendship" }, "Friendship check failed");
        return res.status(500).json({ error: "Failed to verify friendship" });
      }
      if (!friendship) return res.status(403).json({ error: "Not friends with recipient" });
      // Delay creation until the source and every recipient have been authorized.
    }

    // Load content data for DM embed
    let postData = null;
    let boardData = null;
    let trackerData = null;
    let profileVerseData = null;
    let sourceVerseData = null;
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
        .select("id, user_id, visibility, text_content, media, metadata, post_type, verse_type, verse_id, verse_subaccount_id, like_count, comment_count")
        .eq("id", numericContentId)
        .maybeSingle();

      if (postErr) {
        logger.warn({ err: postErr, context: 'shareContent.postLookup' }, 'Post lookup failed, continuing without embed');
      } else {
        postData = data;
      }
    }

    if (
      normalizedContentType !== "verse"
      && normalizedContentType !== "tracker"
      && normalizedContentType !== "board"
      && !postData
    ) {
      return res.status(404).json({ error: "Content not found" });
    }
    if (normalizedContentType === "tracker" && !trackerData) {
      return res.status(404).json({ error: "Tracker not found" });
    }
    if (normalizedContentType === "board" && !boardData) {
      return res.status(404).json({ error: "Board not found" });
    }
    // The sender must be able to read a post under Main's rule before anything
    // else is said about it: the Verse checks below answer 403, and a 403 would
    // confirm the post to someone the rule refuses.
    if (postData && !(await accessiblePostReference(postData.id, userId))) {
      return res.status(404).json({ error: "Content not found" });
    }

    if (postData && Number.isInteger(Number(postData.verse_id)) && Number(postData.verse_id) > 0) {
      const { data: verseRow, error: verseError } = await supabase
        .from("verses")
        .select("verse_id, owner_user_id, slug, template_key, status, is_predefined, compiled_payload")
        .eq("verse_id", Number(postData.verse_id))
        .maybeSingle();
      if (verseError) throw verseError;
      if (!verseRow || verseRow.status !== "active") return res.status(404).json({ error: "Content not found" });
      const accessible = await getAccessibleVerseForShare(verseRow.verse_id, userId);
      if (!accessible) return res.status(404).json({ error: "Content not found" });
      sourceVerseData = verseRow;
    }

    const recipientUserIds = thread
      ? await messageSignalModel.directRecipients(thread.id, userId)
      : [numericFriendId];
    const gatedVerseId = Number(profileVerseData?.verse_id || sourceVerseData?.verse_id || 0);
    if (Number.isInteger(gatedVerseId) && gatedVerseId > 0) {
      const recipientAccess = await Promise.all(
        recipientUserIds.map((recipientUserId) => getAccessibleVerseForShare(gatedVerseId, recipientUserId))
      );
      if (recipientAccess.some((access) => !access)) {
        return res.status(403).json({
          error: "One or more recipients do not currently have access to this Verse",
          code: "share_recipient_verse_access_denied",
        });
      }
    }
    if (postData && !(await recipientsCanViewSharedVersePost(postData, [userId, ...recipientUserIds]))) {
      return res.status(403).json({
        error: "One or more recipients cannot currently view this Verse post",
        code: "share_recipient_post_access_denied",
      });
    }

    // And every recipient, Main or Verse post alike: a Verse post a recipient
    // may not read (held, private, blocked, mature for a minor) is not sent.
    if (postData) {
      for (const viewer of recipientUserIds) {
        if (!(await accessiblePostReference(postData.id, viewer))) return res.status(404).json({ error: 'Content not found' });
      }
    }
    if (!thread) thread = await findOrCreateDirectThread(userId, numericFriendId);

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
    const sourceManifest = sourceVerseData?.compiled_payload?.manifest || {};
    const sourceRecipeKey = String(sourceManifest?.recipe?.key || "").trim().toLowerCase() || null;
    const sourceDefaultSurface = String(sourceManifest?.runtime?.defaultSurface || "").trim() || null;
    const sourceFeedProfile = resolveJoinedVerseFeedProfile({
      recipeKey: sourceRecipeKey,
      verseKey: postData?.verse_type || null,
      isPredefined: sourceVerseData?.is_predefined === true,
    });
    const recipeContent = projectJoinedVerseRecipeContent(sourceRecipeKey, postData?.metadata);
    if (recipeContent?.archivedAt) {
      return res.status(409).json({ error: "Archived content cannot be shared" });
    }
    if (
      sourceRecipeKey === "showcase_wall"
      && sourceVerseData?.verse_id
      && recipeContent?.coverResourceId
      && sharedPostMedia.length === 0
    ) {
      sharedPostMedia.push({
        url: `/verses/${sourceVerseData.verse_id}/showcase/works/${postData.id}/image`,
        type: "image",
      });
    }
    const canonicalEnterVerseUrl = buildSharedPostRoute(postData, sourceVerseData)
      || safeInternalVersePath(enterVerseUrl)
      || safeInternalVersePath(navTarget?.enterVerseUrl)
      || null;
    const canonicalNavTarget = postData
      ? {
          ...(navTarget && typeof navTarget === "object" ? navTarget : {}),
          verseKey: sourceVerseData?.slug || navTarget?.verseKey || postData?.verse_type || null,
          enterVerseUrl: canonicalEnterVerseUrl,
          params: {
            ...(navTarget?.params && typeof navTarget.params === "object" ? navTarget.params : {}),
            postId: postData.id,
            verseId: sourceVerseData?.verse_id || postData?.verse_id || null,
            slug: sourceVerseData?.slug || navTarget?.params?.slug || null,
            templateKey: sourceVerseData?.template_key || navTarget?.params?.templateKey || null,
            recipeKey: sourceRecipeKey || navTarget?.params?.recipeKey || null,
            defaultSurface: sourceDefaultSurface || navTarget?.params?.defaultSurface || null,
          },
        }
      : navTarget || null;

    // The owner surface, from whichever copy is authoritative for this Verse.
    const verseSurface = effectiveBuilderSurface(profileVerseData);
    const sharedContentMeta = normalizedContentType === "verse"
      ? {
          contentId: String(contentId),
          contentType: "verse",
          source: "profile_verse_library",
          verseId: Number(profileVerseData?.verse_id),
          verseSlug: profileVerseData?.slug || navTarget?.slug || navTarget?.params?.slug || null,
          verseName: profileVerseData?.compiledName || verseSurface.name || profileVerseData?.slug || "Verse",
          heroImageUrl: verseSurface.showcase?.heroImageUrl || null,
          text: profileVerseData?.compiledName || verseSurface.name || profileVerseData?.slug || "Shared Verse",
          media: verseSurface.showcase?.heroImageUrl
            ? [{ url: verseSurface.showcase.heroImageUrl, type: "image" }]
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
          verseSlug: sourceVerseData?.slug || navTarget?.params?.slug || null,
          recipeKey: sourceRecipeKey || navTarget?.params?.recipeKey || null,
          defaultSurface: sourceDefaultSurface || navTarget?.params?.defaultSurface || null,
          contentKind: sourceFeedProfile?.contentKind || null,
          recipeContent: recipeContent || null,
          enterVerseUrl: canonicalEnterVerseUrl,
          navTarget: canonicalNavTarget,
        };

    const messageBody = postData && postData.verse_type == null
      ? "Shared a post with you."
      : normalizedContentType === "verse"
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
        sharedContent: postData && postData.verse_type == null
          ? { contentId: String(postData.id), contentType: "post", source: "main" }
          : sharedContentMeta,
      },
    });

    messageSignalModel
      .signalUnread({
        recipientUserIds,
        source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
        threadId: thread.id,
      })
      .catch((signalError) => logger.error(
        { err: signalError, context: "shareContent.signal", threadId: thread.id },
        "Shared content unread signal fan-out failed"
      ));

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
        recipientUserId: numericFriendId || null,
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
    const sharerIdentity = numericFriendId ? {
      sharerId: userId,
      sharerUsername: user.username,
      sharerPfp: user.pfp,
      sharerDisplayName: user.name || user.username,
      recipientId: numericFriendId,
    } : null;
    const shareEvent = sharerIdentity && profileVerseData
      ? emitVersePostShared({
          ...sharerIdentity,
          verseId: profileVerseData.verse_id,
          verseSlug: profileVerseData.slug,
          verseName: profileVerseData.compiledName
            || effectiveBuilderSurface(profileVerseData).name
            || profileVerseData.slug,
          ownerUserId: profileVerseData.owner_user_id,
        })
      : sharerIdentity ? emitContentShared({
          ...sharerIdentity,
          contentId: String(contentId),
          contentType,
          contentPreview: contentPreview || null,
          navTarget: canonicalNavTarget || navTarget || null,
        }) : null;
    shareEvent?.catch((err) => logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed'));

    return res.json({
      shared: true,
      threadId: thread.id,
      deliveredToUserId: numericFriendId || null,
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

    if (contentType === 'post' && !(await accessiblePostReference(numericContentId, null))) {
      return res.status(404).json({ error: 'Content not found' });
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
